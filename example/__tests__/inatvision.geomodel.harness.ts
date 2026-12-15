import { beforeAll, describe, expect, it } from 'react-native-harness';
import * as InatVision from 'vision-camera-plugin-inatvision';
import {
  ensureModelFiles,
  geomodelPath,
  taxonomyPath,
  testLocationAmerica,
  testLocationEurope,
} from '../src/modelFiles';

const topTaxonIds = (result: InatVision.Result, count: number) =>
  [...result.predictions]
    .sort((a, b) => (b.geo_score ?? 0) - (a.geo_score ?? 0))
    .slice(0, count)
    .map((prediction) => prediction.taxon_id);

describe('getPredictionsForLocation', () => {
  beforeAll(async () => {
    await ensureModelFiles();
  });

  it('returns geo scored predictions for a location', async () => {
    const result = await InatVision.getPredictionsForLocation({
      taxonomyPath,
      geomodelPath,
      location: testLocationEurope,
    });

    expect(result.predictions.length).toBeGreaterThan(0);
    for (const prediction of result.predictions) {
      expect(Number.isFinite(prediction.geo_score)).toBe(true);
    }
  });

  it('returns different top taxa for different continents', async () => {
    const europe = await InatVision.getPredictionsForLocation({
      taxonomyPath,
      geomodelPath,
      location: testLocationEurope,
    });
    const america = await InatVision.getPredictionsForLocation({
      taxonomyPath,
      geomodelPath,
      location: testLocationAmerica,
    });

    expect(topTaxonIds(europe, 20)).not.toEqual(topTaxonIds(america, 20));
  });

  it('throws for an invalid location', () => {
    expect(() =>
      InatVision.getPredictionsForLocation({
        taxonomyPath,
        geomodelPath,
        location: { latitude: Number.NaN, longitude: 0 },
      }),
    ).toThrow('location must have latitude and longitude set.');
  });

  it('rejects when the geomodel cannot be loaded', async () => {
    await expect(
      InatVision.getPredictionsForLocation({
        taxonomyPath,
        geomodelPath: `${geomodelPath}.missing`,
        location: testLocationEurope,
      }),
    ).rejects.toThrow(
      /Failed to load geomodel|Failed to initialize a geomodel mClassifier/,
    );
  });

  it('rejects when the taxonomy cannot be loaded', async () => {
    await expect(
      InatVision.getPredictionsForLocation({
        taxonomyPath: `${taxonomyPath}.missing`,
        geomodelPath,
        location: testLocationEurope,
      }),
    ).rejects.toThrow(
      /Failed to load taxonomy|Failed to initialize a geomodel mClassifier/,
    );
  });
});
