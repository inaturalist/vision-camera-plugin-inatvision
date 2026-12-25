import * as fc from 'fast-check';
import type { Frame } from 'react-native-vision-camera';

import { scalePrediction } from '../index';
import type {
  InatVisionModel,
  NativePrediction,
  Options,
  Result,
} from '../index';
import { mapLevelToRank } from '../specs/Rank';
import { nativePrediction, score, uniform } from './helpers/arbitraries';
import { createMockedModel } from './helpers/mockModel';

// fc.assert returns a promise: return it from the test, or failures are lost.

// The mocked native model never reads the frame
const mockFrame = {} as unknown as Frame;

let model: InatVisionModel;
let predictFrame: jest.Mock;

beforeAll(async () => {
  ({ model, predictFrame } = await createMockedModel());
});

interface NativeFrame {
  predictions: NativePrediction[];
  topLeafCombinedScore?: number;
  bestBranchLeafScore?: number;
  // Holds the index of the frame, to tell which frame a result came from
  timeElapsed: number;
}

// Frames as native returns them. The score of the leaf is independent of the
// predictions: the leaf is left out of them when its score is too low.
const nativeFrames = () =>
  fc
    .array(
      fc.record(
        {
          predictions: fc.array(nativePrediction(), { maxLength: 6 }),
          topLeafCombinedScore: score(),
          bestBranchLeafScore: score(),
        },
        { requiredKeys: ['predictions'] },
      ),
      { minLength: 1, maxLength: 10 },
    )
    .map((frames) =>
      frames.map((frame, index): NativeFrame => ({
        ...frame,
        timeElapsed: index,
      })),
    );

const frameOptions = () =>
  fc.record(
    { numStoredResults: fc.integer({ min: 0, max: 6 }) },
    { requiredKeys: [] },
  );

function runFrames(frames: NativeFrame[], options: Options): Result[] {
  model.resetStoredResults();
  return frames.map((frame) => {
    predictFrame.mockReturnValueOnce(structuredCopy(frame));
    return model.predict(mockFrame, options);
  });
}

const structuredCopy = <T>(value: T): T => JSON.parse(JSON.stringify(value));

const leafScore = (frame: NativeFrame) => frame.bestBranchLeafScore ?? 0;

// What the frame processor returns for a frame when that frame is chosen
function expectedPredictions(frame: NativeFrame) {
  return frame.predictions
    .map((prediction) => ({
      ...prediction,
      // Always the name of the rank level, whatever the native side sent
      rank: mapLevelToRank[prediction.rank_level],
    }))
    .filter((prediction) => prediction.rank_level % 10 === 0)
    .map((prediction) => scalePrediction(prediction));
}

describe('inatVision over a sequence of frames', () => {
  const baseOptions: Options = {};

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

  it('returns a frame whose leaf scores at least as high as the current one', () =>
    fc.assert(
      fc.property(nativeFrames(), frameOptions(), (frames, extra) => {
        const options = { ...baseOptions, ...extra };

        runFrames(frames, options).forEach((result, index) => {
          const chosen = frames[result.timeElapsed ?? -1];
          const current = frames[index];
          expect(chosen).toBeDefined();
          expect(leafScore(chosen!)).toBeGreaterThanOrEqual(
            leafScore(current!),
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
            expect(leafScore(frames[index - age]!) * penalty).toBeGreaterThan(
              leafScore(frames[index]!),
            );
          }
        });
      }),
    ));

  it('returns the best of the stored frames after their age penalties', () =>
    fc.assert(
      fc.property(nativeFrames(), frameOptions(), (frames, extra) => {
        const options = { ...baseOptions, ...extra };
        const numStoredResults = options.numStoredResults ?? 5;
        // 0 and 1 always return the current frame
        fc.pre(numStoredResults > 1);

        runFrames(frames, options).forEach((result, index) => {
          const penalized = (frameIndex: number) =>
            leafScore(frames[frameIndex]!) *
            (1 - (0.5 / (numStoredResults - 1)) * (index - frameIndex));
          const oldest = Math.max(0, index - numStoredResults + 1);
          for (let i = oldest; i <= index; i++) {
            expect(penalized(result.timeElapsed ?? -1)).toBeGreaterThanOrEqual(
              penalized(i),
            );
          }
        });
      }),
    ));

  it('returns the previous frame exactly when it beats the current one after its penalty', () =>
    fc.assert(
      fc.property(
        nativePrediction(),
        uniform(0.01, 1),
        // The current score as a factor of the previous one
        uniform(0, 1.5),
        fc.integer({ min: 2, max: 6 }),
        (prediction, previousScore, factor, numStoredResults) => {
          const previous = {
            predictions: [prediction],
            bestBranchLeafScore: previousScore,
            timeElapsed: 0,
          };
          const current = {
            predictions: [prediction],
            bestBranchLeafScore: previousScore * factor,
            timeElapsed: 1,
          };
          const penalty = 1 - 0.5 / (numStoredResults - 1);

          const [, result] = runFrames([previous, current], {
            ...baseOptions,
            numStoredResults,
          });

          expect(result?.timeElapsed).toBe(
            leafScore(previous) * penalty > leafScore(current) ? 0 : 1,
          );
        },
      ),
    ));

  it('stores five frames by default', () =>
    fc.assert(
      fc.property(
        nativePrediction(),
        uniform(0.01, 1),
        (prediction, bestBranchLeafScore) => {
          const strong = { predictions: [prediction], bestBranchLeafScore };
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

  it('returns the major ranks of the chosen frame, scaled once', () =>
    fc.assert(
      fc.property(nativeFrames(), frameOptions(), (frames, extra) => {
        const options = { ...baseOptions, ...extra };

        runFrames(frames, options).forEach((result) => {
          const chosen = frames[result.timeElapsed ?? -1]!;
          expect(result.predictions).toEqual(expectedPredictions(chosen));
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
        model.resetStoredResults();
        frames.forEach((frame) => {
          const nativeResult = structuredCopy(frame);
          predictFrame.mockReturnValueOnce(nativeResult);
          model.predict(mockFrame, { ...baseOptions, ...extra });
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
          expect(first?.predictions).toEqual(expectedPredictions(after[0]!));
        },
      ),
    ));
});
