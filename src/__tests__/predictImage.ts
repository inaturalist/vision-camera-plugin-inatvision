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
  };

  it('returns only the KPCOFGS ranks of the best branch', async () => {
    predictImage.mockResolvedValue({
      predictions: [70, 57, 20, 10, 5].map((rankLevel) => ({
        rank_level: rankLevel,
        score: 0.8,
        vision_score: 0.8,
        taxon_id: rankLevel,
      })),
    });

    const result = await model.predictImage(baseOptions);

    expect(result.predictions.map((p) => p.rank_level)).toEqual([70, 20, 10]);
  });

  it('returns only the taxa of the best branch that score above 70', async () => {
    predictImage.mockResolvedValue({
      predictions: [0.9, 0.7000001, 0.7, 0.1].map((score, index) => ({
        rank_level: 10,
        score,
        vision_score: score,
        taxon_id: index,
      })),
    });

    const result = await model.predictImage(baseOptions);

    expect(result.predictions.map((p) => p.taxon_id)).toEqual([0, 1]);
  });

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

  it('returns only the fields of the public result', async () => {
    predictImage.mockResolvedValue({
      predictions: [],
      timeElapsed: 0,
      topLeafCombinedScore: 0.5,
    });

    const result = await model.predictImage(baseOptions);

    expect(Object.keys(result).sort()).toEqual([
      'options',
      'predictions',
      'timeElapsed',
      'topLeafCombinedScore',
    ]);
  });

  it('returns the time the native side took', async () => {
    predictImage.mockResolvedValue({ predictions: [], timeElapsed: 0.5 });

    const result = await model.predictImage(baseOptions);

    expect(result.timeElapsed).toBe(0.5);
  });
});

describe('predictImage in common ancestor mode', () => {
  const HUMAN_TAXON_ID = 43584;
  const options: OptionsForImage = {
    uri: 'testUri',
    mode: MODE.COMMON_ANCESTOR,
  };

  const ancestor = (taxonId: number, rankLevel: number) => ({
    name: `Ancestor ${taxonId}`,
    rank_level: rankLevel,
    score: 1,
    vision_score: 1,
    taxon_id: taxonId,
    ancestor_ids: [],
  });
  const leaf = (
    taxonId: number,
    score: number,
    ancestorIds: number[] = [],
  ) => ({
    name: `Species ${taxonId}`,
    rank_level: 10,
    score,
    vision_score: score,
    taxon_id: taxonId,
    leaf_id: taxonId,
    ancestor_ids: ancestorIds,
  });
  // Taxon 1 has the highest score
  const leaves = (count: number) =>
    Array.from({ length: count }, (_, index) =>
      leaf(index + 1, (count - index) / 1000),
    );

  it('returns the 10 leaves with the highest scores, the highest first', async () => {
    // In no particular order, as from native
    const [first, second, ...others] = leaves(12);
    predictImage.mockResolvedValue({
      predictions: [...others, second, ancestor(100, 20), first],
    });

    const result = await model.predictImage(options);

    expect(result.predictions.map((p) => p.taxon_id)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
    ]);
  });

  it('finds the common ancestor of the 15 leaves with the highest scores', async () => {
    const [family, genus, otherGenus] = [30, 20, 21];
    predictImage.mockResolvedValue({
      predictions: [
        ancestor(family, 30),
        ancestor(genus, 20),
        ancestor(otherGenus, 20),
        ...Array.from({ length: 15 }, (_, index) =>
          leaf(100 + index, 0.05, [family, genus]),
        ),
        // Enough to make it the family if they counted
        ...Array.from({ length: 6 }, (_, index) =>
          leaf(200 + index, 0.04, [family, otherGenus]),
        ),
      ],
    });

    const result = await model.predictImage(options);

    expect(result.commonAncestor?.taxon_id).toBe(genus);
  });

  it.each([
    { place: 100, count: 0 },
    { place: 101, count: 10 },
  ])(
    'returns $count leaves with humans in place $place',
    async ({ place, count }) => {
      predictImage.mockResolvedValue({
        predictions: leaves(101).map((prediction) =>
          prediction.taxon_id === place
            ? { ...prediction, taxon_id: HUMAN_TAXON_ID }
            : prediction,
        ),
      });

      const result = await model.predictImage(options);

      expect(result.predictions).toHaveLength(count);
    },
  );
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

  it('returns the location as it was given without useGeomodel', async () => {
    const withoutGeomodel: OptionsForImage = { uri: 'testUri', location };

    const result = await model.predictImage(withoutGeomodel);

    expect(result.options).toEqual(withoutGeomodel);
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
