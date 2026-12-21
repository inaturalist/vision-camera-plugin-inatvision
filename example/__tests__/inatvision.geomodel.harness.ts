import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
} from 'react-native-harness';
import * as InatVision from 'vision-camera-plugin-inatvision';
import {
  ensureModelFiles,
  geomodelPath,
  modelPath,
  modelVersion,
  taxonomyPath,
  testLocationAmerica,
  testLocationEurope,
} from '../src/modelFiles';

const topTaxonIds = (result: InatVision.ResultForLocation, count: number) =>
  [...result.predictions]
    .sort((a, b) => (b.geo_score ?? 0) - (a.geo_score ?? 0))
    .slice(0, count)
    .map((prediction) => prediction.taxon_id);

describe('predictLocation', () => {
  let model: InatVision.InatVisionModel;

  beforeAll(async () => {
    await ensureModelFiles();
    model = await InatVision.createInatVisionModel({
      version: modelVersion,
      modelPath,
      taxonomyPath,
      geomodelPath,
    });
  });

  afterAll(() => {
    model.dispose();
  });

  it('returns geo scored predictions for a location', async () => {
    const result = await model.predictLocation({
      location: testLocationEurope,
    });

    expect(result.predictions.length).toBeGreaterThan(0);
    for (const prediction of result.predictions) {
      expect(Number.isFinite(prediction.geo_score)).toBe(true);
      expect(prediction.rank).toBe('species');
    }
  });

  it('returns the cell location it predicted for', async () => {
    const result = await model.predictLocation({
      location: testLocationEurope,
    });

    expect(result.options.location).toEqual(
      InatVision.getCellLocation(testLocationEurope),
    );
  });

  it('returns different top taxa for different continents', async () => {
    const europe = await model.predictLocation({
      location: testLocationEurope,
    });
    const america = await model.predictLocation({
      location: testLocationAmerica,
    });

    expect(topTaxonIds(europe, 20)).not.toEqual(topTaxonIds(america, 20));
  });

  it('rejects for an invalid location', async () => {
    await expect(
      model.predictLocation({
        location: { latitude: Number.NaN, longitude: 0 },
      }),
    ).rejects.toThrow('location must have latitude and longitude set.');
  });

  it('rejects for a model without a geomodel', async () => {
    const withoutGeomodel = await InatVision.createInatVisionModel({
      version: modelVersion,
      modelPath,
      taxonomyPath,
    });

    await expect(
      withoutGeomodel.predictLocation({ location: testLocationEurope }),
    ).rejects.toThrow(
      'predictLocation needs a model that was created with a geomodelPath.',
    );
    withoutGeomodel.dispose();
  });
});
