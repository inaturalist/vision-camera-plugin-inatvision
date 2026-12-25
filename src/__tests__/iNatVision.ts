import type { Frame } from 'react-native-vision-camera';
import type { Synchronizable } from 'react-native-worklets';

import { factory } from '../factory';
import { createInatVisionModel } from '../index';
import type { InatVisionModel, Location, Options } from '../index';
import { handleResult } from '../predictFrame';
import type { StoredResult } from '../predictFrame';
import { createMockedModel, modelOptions } from './helpers/mockModel';

// The mocked native model never reads the frame
const mockFrame = {
  width: 100,
  height: 100,
  orientation: 'portrait',
  base64: 'base64',
} as unknown as Frame;

let model: InatVisionModel;
let predictFrame: jest.Mock;
let dispose: jest.Mock;

beforeEach(async () => {
  ({ model, predictFrame, dispose } = await createMockedModel());
});

const mockNativeResult = (score: number) => ({
  timeElapsed: 0,
  topLeafCombinedScore: score / 2,
  bestBranchLeafScore: score,
  predictions: [
    {
      name: 'Test species',
      rank_level: 10,
      score,
      vision_score: score,
      taxon_id: 1,
      ancestor_ids: [],
    },
  ],
});

function runTwoFrames(numStoredResults: number) {
  predictFrame
    .mockReturnValueOnce(mockNativeResult(0.9))
    .mockReturnValueOnce(mockNativeResult(0.1));

  model.predict(mockFrame, { numStoredResults });
  return model.predict(mockFrame, { numStoredResults });
}

describe('createInatVisionModel', () => {
  it('creates a model for a supported version', async () => {
    await expect(createMockedModel({ version: 'small_2' })).resolves.toEqual(
      expect.objectContaining({ model: expect.anything() }),
    );
  });

  it('rejects when the version is not supported', async () => {
    await expect(
      // @ts-expect-error an unsupported version is a type error
      createInatVisionModel({ ...modelOptions, version: '0.9' }),
    ).rejects.toThrow('This model version is not supported.');
  });

  it.each(['1.0', '2.3', '2.4', '2.13', '2.20'])(
    'rejects for the old model version %s',
    async (version) => {
      await expect(
        // @ts-expect-error an unsupported version is a type error
        createInatVisionModel({ ...modelOptions, version }),
      ).rejects.toThrow('This model version is not supported.');
    },
  );

  it('passes the paths, but not the version, to the native side', async () => {
    await createMockedModel({ geomodelPath: '/geomodel' });

    expect(factory.createModel).toHaveBeenLastCalledWith({
      modelPath: '/model',
      taxonomyPath: '/taxonomy',
      geomodelPath: '/geomodel',
    });
  });

  it('keeps the options it was created with', () => {
    expect(model.options).toEqual(modelOptions);
  });

  it('disposes the native model', () => {
    model.dispose();

    expect(dispose).toHaveBeenCalledTimes(1);
  });

  it('throws or rejects when used after it is disposed', async () => {
    model.dispose();
    const message = 'This model has been disposed.';

    expect(() => model.predict(mockFrame)).toThrow(message);
    await expect(model.predictImage({ uri: '/image' })).rejects.toThrow(
      message,
    );
    await expect(
      model.predictLocation({ location: { latitude: 0, longitude: 0 } }),
    ).rejects.toThrow(message);
    expect(predictFrame).not.toHaveBeenCalled();
  });

  it('disposes the native model only once', () => {
    model.dispose();
    model.dispose();

    expect(dispose).toHaveBeenCalledTimes(1);
  });
});

describe('predict', () => {
  it('passes only what the native side reads', () => {
    predictFrame.mockReturnValue(mockNativeResult(0.5));

    model.predict(mockFrame, {
      numStoredResults: 2,
      cropRatio: 0.8,
      filterByTaxonId: '47126',
      negativeFilter: true,
    });

    expect(predictFrame).toHaveBeenCalledWith(mockFrame, {
      location: undefined,
      cropRatio: 0.8,
      filterByTaxonId: 47126,
      negativeFilter: true,
    });
  });

  it.each([undefined, null])(
    'passes no filter for a filterByTaxonId of %p',
    (filterByTaxonId) => {
      predictFrame.mockReturnValue(mockNativeResult(0.5));

      model.predict(mockFrame, { filterByTaxonId });

      expect(predictFrame.mock.calls[0][1].filterByTaxonId).toBeUndefined();
    },
  );

  it('takes no options', () => {
    predictFrame.mockReturnValue(mockNativeResult(0.5));

    expect(model.predict(mockFrame).predictions).toHaveLength(1);
  });

  it('throws for useGeomodel on a model without a geomodel', () => {
    expect(() =>
      model.predict(mockFrame, {
        useGeomodel: true,
        location: { latitude: 1, longitude: 2, elevation: 3 },
      }),
    ).toThrow(
      'useGeomodel needs a model that was created with a geomodelPath.',
    );
  });

  it('passes the location with useGeomodel', async () => {
    const withGeomodel = await createMockedModel({ geomodelPath: '/geomodel' });
    withGeomodel.predictFrame.mockReturnValue(mockNativeResult(0.5));
    const location = { latitude: 1, longitude: 2, elevation: 3 };

    withGeomodel.model.predict(mockFrame, { useGeomodel: true, location });
    withGeomodel.model.predict(mockFrame, { useGeomodel: false, location });

    expect(withGeomodel.predictFrame.mock.calls[0][1].location).toEqual(
      location,
    );
    expect(withGeomodel.predictFrame.mock.calls[1][1].location).toBeUndefined();
  });

  it('throws for useGeomodel with a location without elevation', async () => {
    const withGeomodel = await createMockedModel({ geomodelPath: '/geomodel' });

    expect(() =>
      withGeomodel.model.predict(mockFrame, {
        useGeomodel: true,
        location: { latitude: 1, longitude: 2 },
      }),
    ).toThrow('location must have elevation set to predict on a frame.');
  });

  it.each([NaN, Infinity, -Infinity, null, '3'])(
    'throws for useGeomodel with an elevation of %p',
    async (elevation) => {
      const withGeomodel = await createMockedModel({
        geomodelPath: '/geomodel',
      });
      const location = { latitude: 1, longitude: 2, elevation } as Location;

      expect(() =>
        withGeomodel.model.predict(mockFrame, { useGeomodel: true, location }),
      ).toThrow('location must have elevation set to predict on a frame.');
      expect(withGeomodel.predictFrame).not.toHaveBeenCalled();
    },
  );

  it('keeps stored results per model', async () => {
    const other = await createMockedModel();
    predictFrame.mockReturnValue(mockNativeResult(0.9));
    other.predictFrame.mockReturnValue(mockNativeResult(0.1));

    model.predict(mockFrame);
    const result = other.model.predict(mockFrame);

    expect(result.predictions[0]?.score).toBe(10);
  });
});

describe('handleResult', () => {
  beforeEach(() => {
    predictFrame.mockReturnValue({
      timeElapsed: 0,
      predictions: [
        {
          name: 'Family',
          rank_level: 30,
          score: 0.2,
          vision_score: 0.2,
          taxon_id: 100,
          ancestor_ids: [],
        },
        {
          name: 'Species',
          rank_level: 10,
          score: 0.8,
          vision_score: 0.8,
          taxon_id: 200,
          ancestor_ids: [100],
        },
        {
          name: 'Subspecies',
          rank_level: 5,
          score: 0.9,
          vision_score: 0.9,
          taxon_id: 300,
          ancestor_ids: [100, 200],
        },
      ],
    });
  });

  it('maps rank levels and filters to KPCOFGS ranks', () => {
    const result = model.predict(mockFrame, { numStoredResults: 1 });

    expect(result.predictions.map((p) => p.rank_level)).toEqual([30, 10]);
    expect(result.predictions[1]?.rank).toBe('species');
    expect(result.predictions[1]?.geo_score).toBeNull();
    expect(result.predictions[0]?.score).toBe(20);
    expect(result.predictions[1]?.score).toBe(80);
  });

  it('scales topLeafCombinedScore to 0–100', () => {
    predictFrame.mockReturnValue({
      timeElapsed: 0,
      predictions: [],
      topLeafCombinedScore: 0.5,
    });
    const result = model.predict(mockFrame, { numStoredResults: 1 });

    expect(result.topLeafCombinedScore).toBe(50);
  });

  it('leaves topLeafCombinedScore undefined when native returns none', () => {
    const result = model.predict(mockFrame, { numStoredResults: 1 });

    expect(result.topLeafCombinedScore).toBeUndefined();
  });
});

// The frame worklet and the JS thread share the stored results
describe('handleResult with another thread', () => {
  // The other thread resets the results right after they are read, or as soon
  // as they are unlocked
  function resetAfterRead(initial: StoredResult[]) {
    let value = initial;
    let isLocked = false;
    let isResetWaiting = false;
    const reset = () => {
      isResetWaiting = isLocked;
      if (!isLocked) {
        value = [];
      }
    };
    const stored = {
      getBlocking: () => {
        const read = value;
        reset();
        return read;
      },
      setBlocking: (next: StoredResult[]) => {
        value = next;
      },
      lock: () => {
        isLocked = true;
      },
      unlock: () => {
        isLocked = false;
        if (isResetWaiting) {
          reset();
        }
      },
    } as unknown as Synchronizable<StoredResult[]>;
    return { stored, current: () => value, isLocked: () => isLocked };
  }

  const older: StoredResult = {
    options: {},
    predictions: [],
    timestamp: 0,
    bestBranchLeafScore: 0.9,
  };

  it('does not bring back results that were reset while it stores one', () => {
    const { stored, current } = resetAfterRead([older]);

    handleResult(mockNativeResult(0.1), {}, stored);

    expect(current()).not.toContain(older);
  });

  it('unlocks the results when storing one throws', () => {
    const { stored, isLocked } = resetAfterRead([older]);
    stored.setBlocking = () => {
      throw new Error('not stored');
    };

    expect(() => handleResult(mockNativeResult(0.1), {}, stored)).toThrow(
      'not stored',
    );
    expect(isLocked()).toBe(false);
  });
});

describe('numStoredResults', () => {
  // A negative number made the frame processor loop forever, NaN and
  // Infinity made it store every frame
  it.each([-1, Number.NaN, Infinity, 2.5])(
    'throws when numStoredResults is %d',
    (numStoredResults) => {
      predictFrame.mockReturnValue(mockNativeResult(0.5));

      expect(() => model.predict(mockFrame, { numStoredResults })).toThrow(
        'numStoredResults must be a non-negative integer.',
      );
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

  // With 5 stored results, a frame counts 12.5 % less for every newer one: the
  // frame with 0.5 counts as 0.4375
  it.each([
    { current: 0.4, expected: 50 },
    { current: 0.45, expected: 45 },
  ])(
    'returns the score $expected when a frame with $current follows one with 0.5',
    ({ current, expected }) => {
      predictFrame
        .mockReturnValueOnce(mockNativeResult(0.1))
        .mockReturnValueOnce(mockNativeResult(0.5))
        .mockReturnValueOnce(mockNativeResult(current));
      const options = { numStoredResults: 5 };

      model.predict(mockFrame, options);
      model.predict(mockFrame, options);
      const result = model.predict(mockFrame, options);

      expect(result.predictions[0]?.score).toBe(expected);
    },
  );

  // The last frame leaves 0.375 of the first and 0.35 of the second
  it('returns the best of several older frames after their penalties', () => {
    predictFrame
      .mockReturnValueOnce(mockNativeResult(0.5))
      .mockReturnValueOnce(mockNativeResult(0.4))
      .mockReturnValueOnce(mockNativeResult(0.1));

    model.predict(mockFrame);
    model.predict(mockFrame);
    const result = model.predict(mockFrame);

    expect(result.predictions[0]?.score).toBe(50);
  });

  // The penalties and scores are exact in binary, so these are exact ties:
  // 0.5 * 0.875 is 0.4375, and 0.875 * 0.75 is 0.75 * 0.875
  it.each([
    { scores: [0.5, 0.4375], newer: 1, expected: 43.75 },
    { scores: [0.875, 0.75, 0.125], newer: 1, expected: 75 },
  ])(
    'returns the newer frame when $scores tie after their penalties',
    ({ scores, newer, expected }) => {
      scores.forEach((score) =>
        predictFrame.mockReturnValueOnce(mockNativeResult(score)),
      );

      const results = scores.map((_, index) =>
        model.predict(mockFrame, {
          numStoredResults: 5,
          cropRatio: (index + 1) / 4,
        }),
      );
      const result = results[results.length - 1]!;

      expect(result.predictions[0]?.score).toBe(expected);
      expect(result.topLeafCombinedScore).toBe(expected / 2);
      expect(result.options.cropRatio).toBe((newer + 1) / 4);
    },
  );

  it('returns the options and times of the frame the predictions come from', () => {
    jest.useFakeTimers();
    try {
      predictFrame
        .mockReturnValueOnce({ ...mockNativeResult(0.9), timeElapsed: 2 })
        .mockReturnValueOnce({ ...mockNativeResult(0.1), timeElapsed: 3 });

      jest.setSystemTime(1000);
      model.predict(mockFrame, { cropRatio: 0.5 });
      jest.setSystemTime(2000);
      const result = model.predict(mockFrame, { cropRatio: 0.75 });

      expect(result).toMatchObject({
        options: { cropRatio: 0.5 },
        timestamp: 1000,
        timeElapsed: 2,
      });
    } finally {
      jest.useRealTimers();
    }
  });

  // The native side leaves out the taxa at or below the threshold
  it('returns a frame with a species before a more certain one without', () => {
    const kingdom = {
      name: 'Kingdom',
      rank_level: 70,
      score: 0.99,
      vision_score: 0.99,
      taxon_id: 1,
      ancestor_ids: [],
    };
    const species = {
      name: 'Species',
      rank_level: 10,
      score: 0.75,
      vision_score: 0.75,
      taxon_id: 2,
      ancestor_ids: [1],
    };
    predictFrame
      .mockReturnValueOnce({
        timeElapsed: 0,
        predictions: [kingdom, species],
        bestBranchLeafScore: 0.75,
      })
      .mockReturnValueOnce({
        timeElapsed: 0,
        predictions: [kingdom],
        bestBranchLeafScore: 0.1,
      });

    model.predict(mockFrame);
    const result = model.predict(mockFrame);

    expect(result.predictions.map((p) => p.taxon_id)).toEqual([1, 2]);
  });

  it('does not return the score the frames are compared by', () => {
    predictFrame.mockReturnValue(mockNativeResult(0.9));

    expect(model.predict(mockFrame)).not.toHaveProperty('bestBranchLeafScore');
  });

  it.each<[string, Options, Options]>([
    ['filterByTaxonId is set', {}, { filterByTaxonId: '999' }],
    [
      'filterByTaxonId changes',
      { filterByTaxonId: '3' },
      { filterByTaxonId: '999' },
    ],
    ['filterByTaxonId is unset', { filterByTaxonId: '3' }, {}],
    [
      'negativeFilter changes',
      { filterByTaxonId: '3' },
      { filterByTaxonId: '3', negativeFilter: true },
    ],
  ])('forgets the stored frames when %s', (_, before, after) => {
    const empty = { timeElapsed: 0, predictions: [] };
    predictFrame
      .mockReturnValueOnce(mockNativeResult(0.9))
      .mockReturnValueOnce(empty)
      .mockReturnValueOnce(empty);

    model.predict(mockFrame, before);

    expect(model.predict(mockFrame, after).predictions).toEqual([]);
    // Also not back when the options change back
    expect(model.predict(mockFrame, before).predictions).toEqual([]);
  });

  it('keeps the stored frames when the filter options mean the same', () => {
    predictFrame
      .mockReturnValueOnce(mockNativeResult(0.9))
      .mockReturnValueOnce(mockNativeResult(0.1));

    model.predict(mockFrame);
    const result = model.predict(mockFrame, {
      filterByTaxonId: null,
      negativeFilter: false,
    });

    expect(result.predictions[0]?.score).toBe(90);
  });

  it('does not scale the stored frame again when it is returned twice', () => {
    predictFrame
      .mockReturnValueOnce(mockNativeResult(0.9))
      .mockReturnValueOnce(mockNativeResult(0.1))
      .mockReturnValueOnce(mockNativeResult(0.1));
    const options = { numStoredResults: 5 };

    model.predict(mockFrame, options);
    model.predict(mockFrame, options);
    const result = model.predict(mockFrame, options);

    expect(result.predictions[0]?.score).toBe(90);
    expect(result.topLeafCombinedScore).toBe(45);
  });
});
