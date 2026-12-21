import { lookUpLocation } from '../lookUpLocation';
import type { InatVisionModel } from '../index';
import { createMockedModel } from './helpers/mockModel';

const location = { latitude: 54, longitude: -18 };

const nativePrediction = {
  name: 'Test species',
  rank_level: 10,
  score: 0,
  vision_score: 0,
  geo_score: 0.25,
  taxon_id: 1,
  leaf_id: 0,
  ancestor_ids: [48460],
};

let model: InatVisionModel;
let predictLocation: jest.Mock;

beforeEach(async () => {
  ({ model, predictLocation } = await createMockedModel({
    geomodelPath: '/geomodel',
  }));
  predictLocation.mockResolvedValue({
    predictions: [nativePrediction],
    timeElapsed: 0.5,
  });
});

describe('predictLocation', () => {
  it('passes the cell centroid and its elevation to the native side', async () => {
    await model.predictLocation({ location });

    expect(predictLocation).toHaveBeenCalledWith(lookUpLocation(location));
  });

  it('returns the location it predicted for', async () => {
    const result = await model.predictLocation({ location });

    expect(result.options).toEqual({ location: lookUpLocation(location) });
  });

  it('returns unscaled predictions with their rank and the time', async () => {
    const result = await model.predictLocation({ location });

    expect(result.predictions).toEqual([
      { ...nativePrediction, rank: 'species' },
    ]);
    expect(result.timeElapsed).toBe(0.5);
  });

  it('returns null for a geo score the native side left out', async () => {
    predictLocation.mockResolvedValue({
      predictions: [{ ...nativePrediction, geo_score: undefined }],
      timeElapsed: 0,
    });

    const result = await model.predictLocation({ location });

    expect(result.predictions[0]?.geo_score).toBeNull();
  });

  it('ignores an elevation that is given', async () => {
    await model.predictLocation({ location: { ...location, elevation: 12 } });

    expect(predictLocation).toHaveBeenCalledWith(lookUpLocation(location));
  });

  it('rejects for a model without a geomodel', async () => {
    const created = await createMockedModel();

    await expect(created.model.predictLocation({ location })).rejects.toThrow(
      'predictLocation needs a model that was created with a geomodelPath.',
    );
    expect(created.predictLocation).not.toHaveBeenCalled();
  });

  it('rejects with what the native side rejects with', async () => {
    predictLocation.mockRejectedValue(new Error('native'));

    await expect(model.predictLocation({ location })).rejects.toThrow('native');
  });
});

describe('location', () => {
  it('rejects when location is not given', async () => {
    await expect(
      // @ts-expect-error location is required
      model.predictLocation({}),
    ).rejects.toThrow('location must have latitude and longitude set.');
  });

  it('rejects when location is missing latitude', async () => {
    await expect(
      // @ts-expect-error latitude is required
      model.predictLocation({ location: { longitude: -18 } }),
    ).rejects.toThrow('location must have latitude and longitude set.');
  });

  it('rejects when location is missing longitude', async () => {
    await expect(
      // @ts-expect-error longitude is required
      model.predictLocation({ location: { latitude: 54 } }),
    ).rejects.toThrow('location must have latitude and longitude set.');
  });

  it.each([
    { latitude: 0, longitude: -18 },
    { latitude: 54, longitude: 0 },
    { latitude: 0, longitude: 0 },
  ])('accepts %j', async (zero) => {
    await expect(
      model.predictLocation({ location: zero }),
    ).resolves.toBeDefined();
  });
});
