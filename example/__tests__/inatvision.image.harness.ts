import { beforeAll, describe, expect, it } from 'react-native-harness';
import * as InatVision from 'vision-camera-plugin-inatvision';
import {
  ensureModelFiles,
  geomodelPath,
  modelPath,
  modelVersion,
  taxonomyPath,
  testLocationEurope,
} from '../src/modelFiles';
import { EXPECTED_TAXON_ID, stageFixture } from './fixture';

const confidenceThreshold = 70;

// Every combination of result mode and geomodel. Mallards are common at
// testLocationEurope, so the geomodel must not change the expected taxon.
const modeCases = [
  { mode: InatVision.MODE.BEST_BRANCH, useGeomodel: false },
  { mode: InatVision.MODE.BEST_BRANCH, useGeomodel: true },
  { mode: InatVision.MODE.COMMON_ANCESTOR, useGeomodel: false },
  { mode: InatVision.MODE.COMMON_ANCESTOR, useGeomodel: true },
] satisfies { mode: InatVision.MODE; useGeomodel: boolean }[];

describe('getPredictionsForImage', () => {
  let fixtureUri: string;

  beforeAll(async () => {
    await ensureModelFiles();
    fixtureUri = await stageFixture();
  });

  for (const { mode, useGeomodel } of modeCases) {
    const label = `${mode} ${useGeomodel ? 'with' : 'without'} geomodel`;
    const geomodelOptions = useGeomodel
      ? { useGeomodel, geomodelPath, location: testLocationEurope }
      : {};

    if (mode === InatVision.MODE.BEST_BRANCH) {
      it(`${label}: returns top KPCOFGS predictions above the threshold`, async () => {
        const result = await InatVision.getPredictionsForImage({
          uri: fixtureUri,
          version: modelVersion,
          modelPath,
          taxonomyPath,
          mode,
          confidenceThreshold,
          ...geomodelOptions,
        });

        expect(result.predictions.length).toBeGreaterThan(0);
        for (const prediction of result.predictions) {
          expect(prediction.rank_level % 10).toBe(0);
          expect(prediction.score).toBeGreaterThan(confidenceThreshold);
        }
      });

      it(`${label}: ends the branch at the expected taxon`, async () => {
        const result = await InatVision.getPredictionsForImage({
          uri: fixtureUri,
          version: modelVersion,
          modelPath,
          taxonomyPath,
          mode,
          confidenceThreshold,
          ...geomodelOptions,
        });
        const finest = [...result.predictions].sort(
          (a, b) => a.rank_level - b.rank_level,
        )[0];

        expect(finest?.taxon_id).toBe(EXPECTED_TAXON_ID);
      });
    } else {
      it(`${label}: returns at most 10 leaf predictions`, async () => {
        const result = await InatVision.getPredictionsForImage({
          uri: fixtureUri,
          version: modelVersion,
          modelPath,
          taxonomyPath,
          mode,
          ...geomodelOptions,
        });

        expect(result.predictions.length).toBeGreaterThan(0);
        expect(result.predictions.length).toBeLessThanOrEqual(10);
        for (const prediction of result.predictions) {
          expect(prediction.leaf_id).toBeDefined();
        }
      });

      it(`${label}: only returns a common ancestor between genus and superfamily with a score of at least 78`, async (context) => {
        const result = await InatVision.getPredictionsForImage({
          uri: fixtureUri,
          version: modelVersion,
          modelPath,
          taxonomyPath,
          mode,
          ...geomodelOptions,
        });
        const commonAncestor = result.commonAncestor;
        if (commonAncestor === undefined) {
          return context.skip(
            'commonAncestor: none above the threshold for this fixture',
          );
        }

        expect(commonAncestor.rank_level).toBeGreaterThanOrEqual(20);
        expect(commonAncestor.rank_level).toBeLessThanOrEqual(33);
        expect(commonAncestor.score).toBeGreaterThanOrEqual(78);
      });

      it(`${label}: predicts the expected taxon as top leaf`, async () => {
        const result = await InatVision.getPredictionsForImage({
          uri: fixtureUri,
          version: modelVersion,
          modelPath,
          taxonomyPath,
          mode,
          ...geomodelOptions,
        });
        const topLeaf = result.predictions[0];
        console.log(
          `Top leaf prediction for fixture (${label}): ${topLeaf?.taxon_id} (${topLeaf?.name})`,
        );

        expect(topLeaf?.taxon_id).toBe(EXPECTED_TAXON_ID);
      });
    }

    it(`${label}: ${useGeomodel ? 'includes' : 'omits'} geo scores`, async () => {
      const result = await InatVision.getPredictionsForImage({
        uri: fixtureUri,
        version: modelVersion,
        modelPath,
        taxonomyPath,
        mode,
        ...geomodelOptions,
      });

      expect(result.predictions.length).toBeGreaterThan(0);
      for (const prediction of result.predictions) {
        if (useGeomodel) {
          expect(Number.isFinite(prediction.geo_score)).toBe(true);
        } else {
          expect(prediction.geo_score ?? null).toBeNull();
        }
      }
    });
  }

  it('rejects when the image does not exist', async () => {
    await expect(
      InatVision.getPredictionsForImage({
        uri: 'file:///does/not/exist.jpg',
        version: modelVersion,
        modelPath,
        taxonomyPath,
      }),
    ).rejects.toThrow();
  });
});
