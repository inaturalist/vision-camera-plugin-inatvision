import { NitroModules } from 'react-native-nitro-modules';
import type { Frame } from 'react-native-vision-camera';

import { inatVision, resetStoredResults } from '../index';
import type { Options } from '../index';

// The mocked plugin never reads the frame
const mockFrame = {
  width: 100,
  height: 100,
  orientation: 'portrait',
  base64: 'base64',
} as unknown as Frame;

const baseOptions: Options = {
  version: '2.30',
  modelPath: '/model',
  taxonomyPath: '/taxonomy',
  confidenceThreshold: 0,
};

const pluginCall = (): jest.Mock =>
  jest.mocked(NitroModules.createHybridObject).mock.results[0]?.value.call;

const mockNativeResult = (score: number) => ({
  topLeafCombinedScore: score / 2,
  predictions: [
    {
      name: 'Test species',
      rank_level: 10,
      score,
      vision_score: score,
      geo_score: null,
      taxon_id: 1,
      ancestor_ids: [],
    },
  ],
});

function runTwoFrames(numStoredResults: number) {
  pluginCall()
    .mockReturnValueOnce(mockNativeResult(0.9))
    .mockReturnValueOnce(mockNativeResult(0.1));

  inatVision(mockFrame, { ...baseOptions, numStoredResults });
  return inatVision(mockFrame, { ...baseOptions, numStoredResults });
}

describe('inatVision', () => {
  beforeEach(() => {
    resetStoredResults();
  });

  it('should not throw an error when version is supported', () => {
    pluginCall().mockReturnValue(mockNativeResult(0.5));

    expect(() => inatVision(mockFrame, baseOptions)).not.toThrowError(
      'This model version is not supported.',
    );
  });

  it('should throw an error when version is not supported', () => {
    expect(() =>
      // @ts-expect-error an unsupported version is a type error
      inatVision(mockFrame, { ...baseOptions, version: '0.9' }),
    ).toThrowError('This model version is not supported.');
  });

  it.each(['1.0', '2.3', '2.4', '2.13', '2.20'])(
    'should throw an error for the old model version %s',
    (version) => {
      expect(() =>
        // @ts-expect-error an unsupported version is a type error
        inatVision(mockFrame, { ...baseOptions, version }),
      ).toThrowError('This model version is not supported.');
    },
  );
});

describe('handleResult', () => {
  beforeEach(() => {
    resetStoredResults();
    pluginCall().mockReturnValue({
      predictions: [
        {
          name: 'Family',
          rank_level: 30,
          score: 0.2,
          vision_score: 0.2,
          geo_score: null,
          taxon_id: 100,
        },
        {
          name: 'Species',
          rank_level: 10,
          score: 0.8,
          vision_score: 0.8,
          geo_score: null,
          taxon_id: 200,
        },
        {
          name: 'Subspecies',
          rank_level: 5,
          score: 0.9,
          vision_score: 0.9,
          geo_score: null,
          taxon_id: 300,
        },
      ],
    });
  });

  it('maps rank levels, derives ancestor ids, and filters to KPCOFGS ranks', () => {
    const result = inatVision(mockFrame, {
      ...baseOptions,
      numStoredResults: 1,
      confidenceThreshold: 0,
    });

    expect(result.predictions.map((p) => p.rank_level)).toEqual([30, 10]);
    expect(result.predictions[1]?.rank).toBe('species');
    expect(result.predictions[1]?.ancestor_ids).toEqual([100]);
    expect(result.predictions[0]?.score).toBe(20);
    expect(result.predictions[1]?.score).toBe(80);
  });

  it('filters predictions below confidenceThreshold after scaling', () => {
    const result = inatVision(mockFrame, {
      ...baseOptions,
      numStoredResults: 1,
      confidenceThreshold: 50,
    });

    expect(result.predictions.map((p) => p.taxon_id)).toEqual([200]);
  });

  it('scales topLeafCombinedScore to 0–100', () => {
    pluginCall().mockReturnValue({
      predictions: [],
      topLeafCombinedScore: 0.5,
    });
    const result = inatVision(mockFrame, {
      ...baseOptions,
      numStoredResults: 1,
    });

    expect(result.topLeafCombinedScore).toBe(50);
  });

  it('leaves topLeafCombinedScore undefined when native returns none', () => {
    const result = inatVision(mockFrame, {
      ...baseOptions,
      numStoredResults: 1,
    });

    expect(result.topLeafCombinedScore).toBeUndefined();
  });
});

describe('numStoredResults', () => {
  beforeEach(() => {
    resetStoredResults();
  });

  // A negative number made the frame processor loop forever, NaN and
  // Infinity made it store every frame
  it.each([-1, Number.NaN, Infinity, 2.5])(
    'throws when numStoredResults is %d',
    (numStoredResults) => {
      pluginCall().mockReturnValue(mockNativeResult(0.5));

      expect(() =>
        inatVision(mockFrame, { ...baseOptions, numStoredResults }),
      ).toThrow('numStoredResults must be a non-negative integer.');
    },
  );

  it.each([0, 1])(
    'returns the current frame when numStoredResults is %i, even if a prior frame scored higher',
    (numStoredResults) => {
      const result = runTwoFrames(numStoredResults);

      expect(result.predictions[0]?.score).toBe(10);
      expect(result.topLeafCombinedScore).toBe(5);
    },
  );

  it('applies temporal smoothing when numStoredResults is 5', () => {
    const result = runTwoFrames(5);

    // Prior high-confidence frame (0.9) beats the current weak frame (0.1) after penalty
    expect(result.predictions[0]?.score).toBe(90);
    // The score belongs to the frame the predictions come from
    expect(result.topLeafCombinedScore).toBe(45);
  });

  it('does not scale the stored frame again when it is returned twice', () => {
    pluginCall()
      .mockReturnValueOnce(mockNativeResult(0.9))
      .mockReturnValueOnce(mockNativeResult(0.1))
      .mockReturnValueOnce(mockNativeResult(0.1));
    const options = { ...baseOptions, numStoredResults: 5 };

    inatVision(mockFrame, options);
    inatVision(mockFrame, options);
    const result = inatVision(mockFrame, options);

    expect(result.predictions[0]?.score).toBe(90);
    expect(result.topLeafCombinedScore).toBe(45);
  });
});
