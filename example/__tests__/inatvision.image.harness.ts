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

describe('predictImage', () => {
  let fixtureUri: string;
  let model: InatVision.InatVisionModel;

  beforeAll(async () => {
    await ensureModelFiles();
    fixtureUri = await stageFixture();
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

  // On Android this rounds to a crop of 0 pixels
  it('predicts with a cropRatio smaller than a pixel', async () => {
    const result = await model.predictImage({
      uri: fixtureUri,
      cropRatio: 0.0001,
    });

    expect(result.predictions.length).toBeGreaterThan(0);
  });

  for (const { mode, useGeomodel } of modeCases) {
    const label = `${mode} ${useGeomodel ? 'with' : 'without'} geomodel`;
    const geomodelOptions = useGeomodel
      ? { useGeomodel, location: testLocationEurope }
      : {};

    if (mode === InatVision.MODE.BEST_BRANCH) {
      it(`${label}: returns top KPCOFGS predictions above the threshold`, async () => {
        const result = await model.predictImage({
          uri: fixtureUri,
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
        const result = await model.predictImage({
          uri: fixtureUri,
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
        const result = await model.predictImage({
          uri: fixtureUri,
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
        const result = await model.predictImage({
          uri: fixtureUri,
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
        const result = await model.predictImage({
          uri: fixtureUri,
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
      const result = await model.predictImage({
        uri: fixtureUri,
        mode,
        ...geomodelOptions,
      });

      expect(result.predictions.length).toBeGreaterThan(0);
      for (const prediction of result.predictions) {
        if (useGeomodel) {
          expect(Number.isFinite(prediction.geo_score)).toBe(true);
        } else {
          expect(prediction.geo_score).toBeNull();
        }
      }
    });
  }

  // The same shape on Android and iOS
  it('names the rank and lists the ancestors of every prediction', async () => {
    const result = await model.predictImage({
      uri: fixtureUri,
      mode: InatVision.MODE.BEST_BRANCH,
      confidenceThreshold: 0,
    });

    const species = result.predictions.find(
      (prediction) => prediction.rank_level === 10,
    );
    expect(species?.rank).toBe('species');
    for (const prediction of result.predictions) {
      expect(typeof prediction.rank).toBe('string');
      expect(Array.isArray(prediction.ancestor_ids)).toBe(true);
    }
    // Life is the first ancestor of every other taxon
    expect(species?.ancestor_ids[0]).toBe(48460);
  });

  // The top leaf combined score is read before the taxonomy step, so the
  // result mode must not change it. The geomodel does.
  for (const useGeomodel of [false, true]) {
    it(`returns the same top leaf combined score for every mode ${useGeomodel ? 'with' : 'without'} geomodel`, async () => {
      const scores: (number | undefined)[] = [];
      const geomodelOptions: InatVision.GeomodelOptions = useGeomodel
        ? { useGeomodel, location: testLocationEurope }
        : {};
      for (const mode of [
        InatVision.MODE.BEST_BRANCH,
        InatVision.MODE.COMMON_ANCESTOR,
      ]) {
        const result = await model.predictImage({
          uri: fixtureUri,
          mode,
          ...geomodelOptions,
        });
        scores.push(result.topLeafCombinedScore);
      }

      const [first, second] = scores;
      expect(first).toBeGreaterThan(0);
      expect(first).toBeLessThanOrEqual(100);
      expect(second).toBe(first);
    });
  }

  // `uri` accepts a `file://` URL or a bare filesystem path. iOS used to
  // reject bare paths with "invalid_image" (#101).
  const uriCases = [
    { label: 'a file:// URL', toUri: (fileUri: string) => fileUri },
    {
      label: 'a bare filesystem path',
      toUri: (fileUri: string) => fileUri.replace(/^file:\/\//, ''),
    },
  ];

  for (const { label, toUri } of uriCases) {
    it(`accepts ${label} as uri`, async () => {
      const result = await model.predictImage({
        uri: toUri(fixtureUri),
        mode: InatVision.MODE.COMMON_ANCESTOR,
      });

      expect(result.predictions[0]?.taxon_id).toBe(EXPECTED_TAXON_ID);
    });
  }

  // The same message on Android and iOS
  it('rejects when the image does not exist', async () => {
    const uri = 'file:///does/not/exist.jpg';

    await expect(model.predictImage({ uri })).rejects.toThrow(
      `Could not read the image at ${uri}`,
    );
  });

  it('rejects when the file is not an image', async () => {
    await expect(model.predictImage({ uri: taxonomyPath })).rejects.toThrow(
      `Could not read the image at ${taxonomyPath}`,
    );
  });

  it('rejects useGeomodel for a model without a geomodel', async () => {
    const withoutGeomodel = await InatVision.createInatVisionModel({
      version: modelVersion,
      modelPath,
      taxonomyPath,
    });

    await expect(
      withoutGeomodel.predictImage({
        uri: fixtureUri,
        useGeomodel: true,
        location: testLocationEurope,
      }),
    ).rejects.toThrow(
      'useGeomodel needs a model that was created with a geomodelPath.',
    );
    withoutGeomodel.dispose();
  });
});
