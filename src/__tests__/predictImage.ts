import { lookUpLocation } from '../lookUpLocation';
import { MODE } from '../index';
import type { InatVisionModel, OptionsForImage } from '../index';
import { createMockedModel } from './helpers/mockModel';

let model: InatVisionModel;
let predictImage: jest.Mock;

beforeEach(async () => {
  ({ model, predictImage } = await createMockedModel({
    geomodelPath: '/geomodel',
  }));
  predictImage.mockResolvedValue({ predictions: [], timeElapsed: 0 });
});

const correctOptions: OptionsForImage = {
  uri: 'testUri',
  confidenceThreshold: 50,
  cropRatio: 0.8,
};

describe('predictImage', () => {
  it('resolves when options are valid', async () => {
    const options = correctOptions;

    await expect(model.predictImage(options)).resolves.toBeDefined();
  });
});

describe('common ancestor mode', () => {
  it('resolves when options are valid', async () => {
    const options = { ...correctOptions, mode: MODE.COMMON_ANCESTOR };

    await expect(model.predictImage(options)).resolves.toBeDefined();
  });
});

describe('best branch mode', () => {
  it('resolves when options are valid', async () => {
    const options = { ...correctOptions, mode: MODE.BEST_BRANCH };

    await expect(model.predictImage(options)).resolves.toBeDefined();
  });
});

describe('confidenceThreshold', () => {
  it('rejects when confidenceThreshold is not a number', async () => {
    const options = {
      ...correctOptions,
      confidenceThreshold: 'invalid',
    };

    await expect(
      // @ts-expect-error confidenceThreshold must be a number
      model.predictImage(options),
    ).rejects.toThrow(
      'confidenceThreshold must be a number between 0 and 100.',
    );
  });

  it('rejects when confidenceThreshold is less than 0', async () => {
    const options = {
      ...correctOptions,
      confidenceThreshold: -50,
    };

    await expect(model.predictImage(options)).rejects.toThrow(
      'confidenceThreshold must be a number between 0 and 100.',
    );
  });

  it('rejects when confidenceThreshold is greater than 100', async () => {
    const options = {
      ...correctOptions,
      confidenceThreshold: 150,
    };

    await expect(model.predictImage(options)).rejects.toThrow(
      'confidenceThreshold must be a number between 0 and 100.',
    );
  });
});

describe('cropRatio', () => {
  it('rejects when cropRatio is not a number', async () => {
    const options = {
      ...correctOptions,
      cropRatio: 'invalid',
    };

    await expect(
      // @ts-expect-error cropRatio must be a number
      model.predictImage(options),
    ).rejects.toThrow(
      'cropRatio must be a number greater than 0 and at most 1.',
    );
  });

  it('rejects when cropRatio is 0', async () => {
    await expect(
      model.predictImage({ ...correctOptions, cropRatio: 0 }),
    ).rejects.toThrow(
      'cropRatio must be a number greater than 0 and at most 1.',
    );
  });

  it('rejects when cropRatio is less than 0', async () => {
    const options = {
      ...correctOptions,
      cropRatio: -0.5,
    };

    await expect(model.predictImage(options)).rejects.toThrow(
      'cropRatio must be a number greater than 0 and at most 1.',
    );
  });

  it('rejects when cropRatio is greater than 1', async () => {
    const options = {
      ...correctOptions,
      cropRatio: 1.5,
    };

    await expect(model.predictImage(options)).rejects.toThrow(
      'cropRatio must be a number greater than 0 and at most 1.',
    );
  });
});

describe('predictImage result handling', () => {
  const baseOptions: OptionsForImage = {
    uri: 'testUri',
    confidenceThreshold: 0,
  };

  it('propagates native promise rejections', async () => {
    const nativeError = new Error('native failure');
    predictImage.mockRejectedValue(nativeError);

    await expect(model.predictImage(baseOptions)).rejects.toThrow(
      'native failure',
    );
  });

  it('returns scaled best-branch predictions', async () => {
    predictImage.mockResolvedValue({
      predictions: [
        {
          rank_level: 10,
          score: 0.8,
          vision_score: 0.8,
          taxon_id: '1',
        },
      ],
    });

    const result = await model.predictImage(baseOptions);

    expect(result.predictions).toHaveLength(1);
    expect(result.predictions[0]?.score).toBe(80);
  });

  it('returns common-ancestor results in common ancestor mode', async () => {
    predictImage.mockResolvedValue({
      predictions: [
        {
          leaf_id: 1,
          rank_level: 10,
          score: 0.8,
          vision_score: 0.8,
          taxon_id: 101,
          ancestor_ids: [20],
        },
        {
          rank_level: 20,
          score: 0,
          vision_score: 0,
          taxon_id: 20,
          ancestor_ids: [],
        },
      ],
    });

    const result = await model.predictImage({
      ...baseOptions,
      mode: MODE.COMMON_ANCESTOR,
    });

    expect(result.predictions[0]?.score).toBe(80);
    expect(result.commonAncestor?.taxon_id).toBe(20);
  });

  it.each([MODE.BEST_BRANCH, MODE.COMMON_ANCESTOR])(
    'scales topLeafCombinedScore to 0–100 in %s mode',
    async (mode) => {
      predictImage.mockResolvedValue({
        predictions: [],
        topLeafCombinedScore: 0.5,
      });

      const result = await model.predictImage({ ...baseOptions, mode });

      expect(result.topLeafCombinedScore).toBe(50);
    },
  );

  it.each([MODE.BEST_BRANCH, MODE.COMMON_ANCESTOR])(
    'leaves topLeafCombinedScore undefined in %s mode when native returns none',
    async (mode) => {
      predictImage.mockResolvedValue({ predictions: [] });

      const result = await model.predictImage({ ...baseOptions, mode });

      expect(result.topLeafCombinedScore).toBeUndefined();
    },
  );

  it('does not use the confidenceThreshold on topLeafCombinedScore', async () => {
    predictImage.mockResolvedValue({
      predictions: [
        { rank_level: 10, score: 0.2, vision_score: 0.2, taxon_id: 1 },
      ],
      topLeafCombinedScore: 0.2,
    });

    const result = await model.predictImage({
      ...baseOptions,
      confidenceThreshold: 70,
    });

    expect(result.predictions).toHaveLength(0);
    expect(result.topLeafCombinedScore).toBe(20);
  });

  it('passes only what the native side reads', async () => {
    await model.predictImage({
      ...baseOptions,
      cropRatio: 0.8,
      mode: MODE.COMMON_ANCESTOR,
    });

    expect(predictImage).toHaveBeenCalledWith({
      uri: 'testUri',
      location: undefined,
      cropRatio: 0.8,
      commonAncestor: true,
    });
  });

  it.each([undefined, MODE.BEST_BRANCH])(
    'asks for the best branch in mode %s',
    async (mode) => {
      await model.predictImage({ ...baseOptions, mode });

      expect(predictImage).toHaveBeenCalledWith(
        expect.objectContaining({ commonAncestor: false }),
      );
    },
  );

  it('fills in the rank and a null geo score', async () => {
    predictImage.mockResolvedValue({
      predictions: [
        { rank_level: 10, score: 0.8, vision_score: 0.8, taxon_id: 1 },
      ],
      timeElapsed: 0,
    });

    const result = await model.predictImage(baseOptions);

    expect(result.predictions[0]).toMatchObject({
      rank: 'species',
      geo_score: null,
    });
  });

  it('returns the time the native side took', async () => {
    predictImage.mockResolvedValue({ predictions: [], timeElapsed: 0.5 });

    const result = await model.predictImage(baseOptions);

    expect(result.timeElapsed).toBe(0.5);
  });
});

describe('predictImage with the geomodel', () => {
  const location = { latitude: 54, longitude: -18 };
  const options: OptionsForImage = {
    uri: 'testUri',
    useGeomodel: true,
    location,
  };

  it('passes the cell centroid and its elevation to the native side', async () => {
    await model.predictImage(options);

    expect(predictImage).toHaveBeenCalledWith(
      expect.objectContaining({ location: lookUpLocation(location) }),
    );
  });

  it('returns the options with the location it predicted for', async () => {
    const result = await model.predictImage(options);

    expect(result.options).toEqual({
      ...options,
      location: lookUpLocation(location),
    });
  });

  it('passes no location without useGeomodel', async () => {
    await model.predictImage({
      uri: 'testUri',
      location: { ...location, elevation: 12 },
    });

    expect(predictImage).toHaveBeenCalledWith(
      expect.objectContaining({ location: undefined }),
    );
  });

  it('rejects for a model without a geomodel', async () => {
    const created = await createMockedModel();

    await expect(created.model.predictImage(options)).rejects.toThrow(
      'useGeomodel needs a model that was created with a geomodelPath.',
    );
    expect(created.predictImage).not.toHaveBeenCalled();
  });

  it('rejects for useGeomodel without a location', async () => {
    await expect(
      // @ts-expect-error useGeomodel: true requires a location
      model.predictImage({ uri: 'testUri', useGeomodel: true }),
    ).rejects.toThrow('location must be set when useGeomodel is true.');
  });
});
