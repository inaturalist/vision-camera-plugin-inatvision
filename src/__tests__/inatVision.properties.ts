import * as fc from 'fast-check';
import { NitroModules } from 'react-native-nitro-modules';
import type { Frame } from 'react-native-vision-camera';

import { inatVision, resetStoredResults, scalePrediction } from '../index';
import type { NativePrediction, Options, Result } from '../index';
import { mapLevelToRank } from '../specs/Rank';
import { nativePrediction, score, uniform } from './helpers/arbitraries';

// fc.assert returns a promise: return it from the test, or failures are lost.

// The mocked plugin never reads the frame
const mockFrame = {} as unknown as Frame;

const pluginCall = (): jest.Mock =>
  jest.mocked(NitroModules.createHybridObject).mock.results[0]?.value.call;

type NativeFramePrediction = Omit<NativePrediction, 'ancestor_ids'> & {
  ancestor_ids?: number[];
};

interface NativeFrame {
  predictions: NativeFramePrediction[];
  topLeafCombinedScore?: number;
  // Holds the index of the frame, to tell which frame a result came from
  timeElapsed: number;
}

// Frames as native returns them. In half of the runs the predictions come
// without ancestor_ids, which the frame processor then derives.
const nativeFrames = () =>
  fc
    .tuple(
      fc.array(
        fc.record(
          {
            predictions: fc.array(nativePrediction(), { maxLength: 6 }),
            topLeafCombinedScore: score(),
          },
          { requiredKeys: ['predictions'] },
        ),
        { minLength: 1, maxLength: 10 },
      ),
      fc.boolean(),
    )
    .map(([frames, withAncestorIds]) =>
      frames.map((frame, index): NativeFrame => ({
        ...frame,
        predictions: frame.predictions.map(({ ancestor_ids, ...prediction }) =>
          withAncestorIds ? { ...prediction, ancestor_ids } : prediction,
        ),
        timeElapsed: index,
      })),
    );

const frameOptions = () =>
  fc.record(
    {
      numStoredResults: fc.integer({ min: 0, max: 6 }),
      confidenceThreshold: fc.integer({ min: 0, max: 100 }),
    },
    { requiredKeys: [] },
  );

function runFrames(frames: NativeFrame[], options: Options): Result[] {
  resetStoredResults();
  return frames.map((frame) => {
    pluginCall().mockReturnValueOnce(structuredCopy(frame));
    return inatVision(mockFrame, options);
  });
}

const structuredCopy = <T>(value: T): T => JSON.parse(JSON.stringify(value));

const lastScore = (frame: NativeFrame) =>
  frame.predictions[frame.predictions.length - 1]?.score || 0;

// What the frame processor returns for a frame when that frame is chosen
function expectedPredictions(frame: NativeFrame, options: Options) {
  return frame.predictions
    .map((prediction) => ({
      ...prediction,
      rank: prediction.rank ?? mapLevelToRank[prediction.rank_level],
      ancestor_ids:
        prediction.ancestor_ids ??
        frame.predictions
          .filter((p) => p.rank_level > prediction.rank_level)
          .map((p) => p.taxon_id),
    }))
    .filter((prediction) => prediction.rank_level % 10 === 0)
    .map((prediction) => scalePrediction(prediction))
    .filter(
      (prediction) => prediction.score > (options.confidenceThreshold || 0),
    );
}

describe('inatVision over a sequence of frames', () => {
  const baseOptions = {
    version: '2.30',
    modelPath: '/model',
    taxonomyPath: '/taxonomy',
  } as const;

  it('returns one of the last numStoredResults frames', () =>
    fc.assert(
      fc.property(nativeFrames(), frameOptions(), (frames, extra) => {
        const options = { ...baseOptions, ...extra };
        const windowSize = Math.max(options.numStoredResults ?? 5, 1);

        runFrames(frames, options).forEach((result, index) => {
          expect(result.timeElapsed).toBeLessThanOrEqual(index);
          expect(result.timeElapsed).toBeGreaterThan(index - windowSize);
        });
      }),
    ));

  it('returns a frame whose last prediction scores at least as high as the current one', () =>
    fc.assert(
      fc.property(nativeFrames(), frameOptions(), (frames, extra) => {
        const options = { ...baseOptions, ...extra };

        runFrames(frames, options).forEach((result, index) => {
          const chosen = frames[result.timeElapsed ?? -1];
          const current = frames[index];
          expect(chosen).toBeDefined();
          expect(lastScore(chosen!)).toBeGreaterThanOrEqual(
            lastScore(current!),
          );
        });
      }),
    ));

  it('returns an older frame only if it beats the current one after its age penalty', () =>
    fc.assert(
      fc.property(nativeFrames(), frameOptions(), (frames, extra) => {
        const options = { ...baseOptions, ...extra };
        const numStoredResults = options.numStoredResults ?? 5;

        runFrames(frames, options).forEach((result, index) => {
          const age = index - (result.timeElapsed ?? -1);
          if (age > 0) {
            // An older frame loses half of its score over the stored window
            const penalty = 1 - (0.5 / (numStoredResults - 1)) * age;
            expect(lastScore(frames[index - age]!) * penalty).toBeGreaterThan(
              lastScore(frames[index]!),
            );
          }
        });
      }),
    ));

  it('returns the previous frame exactly when it beats the current one after its penalty', () =>
    fc.assert(
      fc.property(
        nativePrediction({
          score: uniform(0.01, 1),
        }),
        // The current score as a factor of the previous one
        uniform(0, 1.5),
        fc.integer({ min: 2, max: 6 }),
        (prediction, factor, numStoredResults) => {
          const previous = { predictions: [prediction], timeElapsed: 0 };
          const current = {
            predictions: [{ ...prediction, score: prediction.score * factor }],
            timeElapsed: 1,
          };
          const penalty = 1 - 0.5 / (numStoredResults - 1);

          const [, result] = runFrames([previous, current], {
            ...baseOptions,
            numStoredResults,
          });

          expect(result?.timeElapsed).toBe(
            lastScore(previous) * penalty > lastScore(current) ? 0 : 1,
          );
        },
      ),
    ));

  it('stores five frames by default', () =>
    fc.assert(
      fc.property(
        nativePrediction({
          score: uniform(0.01, 1),
        }),
        (prediction) => {
          const strong = { predictions: [prediction] };
          const empty = { predictions: [] };
          const frames = [strong, empty, empty, empty, empty, empty].map(
            (frame, index) => ({ ...frame, timeElapsed: index }),
          );

          const results = runFrames(frames, baseOptions);

          // The strong frame is returned while it is among the last five
          expect(results.map((result) => result.timeElapsed)).toEqual([
            0, 0, 0, 0, 0, 5,
          ]);
        },
      ),
    ));

  it('returns the major ranks of the chosen frame above the confidence threshold, scaled once', () =>
    fc.assert(
      fc.property(nativeFrames(), frameOptions(), (frames, extra) => {
        const options = { ...baseOptions, ...extra };

        runFrames(frames, options).forEach((result) => {
          const chosen = frames[result.timeElapsed ?? -1]!;
          expect(result.predictions).toEqual(
            expectedPredictions(chosen, options),
          );
          expect(result.topLeafCombinedScore).toBe(
            chosen.topLeafCombinedScore === undefined
              ? undefined
              : chosen.topLeafCombinedScore * 100,
          );
          expect(result.options).toBe(options);
        });
      }),
    ));

  it('does not change what the native side returned', () =>
    fc.assert(
      fc.property(nativeFrames(), frameOptions(), (frames, extra) => {
        resetStoredResults();
        frames.forEach((frame) => {
          const nativeResult = structuredCopy(frame);
          pluginCall().mockReturnValueOnce(nativeResult);
          inatVision(mockFrame, { ...baseOptions, ...extra });
          expect(nativeResult).toEqual(structuredCopy(frame));
        });
      }),
    ));

  it('returns the current frame after resetStoredResults', () =>
    fc.assert(
      fc.property(
        nativeFrames(),
        nativeFrames(),
        frameOptions(),
        (before, after, extra) => {
          const options = { ...baseOptions, ...extra };
          runFrames(before, options);

          const [first] = runFrames(after, options);

          expect(first?.timeElapsed).toBe(0);
          expect(first?.predictions).toEqual(
            expectedPredictions(after[0]!, options),
          );
        },
      ),
    ));
});
