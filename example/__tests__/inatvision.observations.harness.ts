import { Platform } from 'react-native';
import { exists, unlink } from '@dr.pogodin/react-native-fs';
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
} from '../src/modelFiles';
import { stageFixture } from './fixture';
import observations from './observations.json';
import places from './places.json';

// Only runs through example/scripts/test-observations.js, which downloads the
// photos, and copies the files of a full model to this folder when it is given
// one.
// observations.json has the photos that the 2.30 model identifies to species
// on both platforms. `exampleModel` marks those the example model does too.
const fullModelDir = Platform.select({
  ios: '/tmp/inatvision-observations-model',
  default: '/data/local/tmp/inatvision-observations-model',
});
const modelExtension = Platform.select({ ios: 'mlmodelc', default: 'tflite' });
const fullModelPath = `${fullModelDir}/model.${modelExtension}`;
const fullGeomodelPath = `${fullModelDir}/geomodel.${modelExtension}`;

describe('the example model or a full model', () => {
  let model: InatVision.InatVisionModel;
  let hasFullModel: boolean;
  let hasGeomodel: boolean;

  beforeAll(async () => {
    hasFullModel = await exists(fullModelPath);
    if (hasFullModel) {
      hasGeomodel = await exists(fullGeomodelPath);
      model = await InatVision.createInatVisionModel({
        // Also for a newer model that the library does not support yet: the
        // version is only checked in JS
        version: '2.30',
        modelPath: fullModelPath,
        taxonomyPath: `${fullModelDir}/taxonomy.csv`,
        geomodelPath: hasGeomodel ? fullGeomodelPath : undefined,
      });
    } else {
      hasGeomodel = true;
      await ensureModelFiles();
      model = await InatVision.createInatVisionModel({
        version: modelVersion,
        modelPath,
        taxonomyPath,
        geomodelPath,
      });
    }
  });

  afterAll(() => {
    model.dispose();
  });

  for (const observation of observations) {
    const { id, group, taxonId, name, exampleModel, location } = observation;

    for (const useGeomodel of [false, true]) {
      const label = `${useGeomodel ? 'with' : 'without'} geomodel`;

      it(`${group}: identifies ${name} in observation ${id} ${label}`, async (context) => {
        if (!hasFullModel && !exampleModel) {
          return context.skip(
            'the example model does not identify this species',
          );
        }
        if (useGeomodel && !hasGeomodel) {
          return context.skip('there is no geomodel');
        }

        const geomodelOptions: InatVision.GeomodelOptions = useGeomodel
          ? { useGeomodel, location }
          : {};
        const uri = await stageFixture(`observations-${Platform.OS}/${id}.jpg`);
        const { predictions } = await model
          .predictImage({
            uri,
            mode: InatVision.MODE.BEST_BRANCH,
            ...geomodelOptions,
          })
          .finally(() => unlink(uri.replace('file://', '')));
        const finest = [...predictions].sort(
          (a, b) => a.rank_level - b.rank_level,
        )[0];
        console.log(
          `Observation ${id} (${name}) ${label}: ${finest?.rank} ${finest?.name} ${finest?.score.toFixed(1)}`,
        );

        expect(finest?.rank).toBe('species');
        expect(finest?.taxon_id).toBe(taxonId);
      });
    }
  }

  // Every place has species that live there, and at none of the other places
  for (const { place, location, species } of places) {
    it(`expects the species of ${place} there, and not those of other places`, async (context) => {
      if (!hasFullModel) {
        return context.skip('the example model does not know these species');
      }
      if (!hasGeomodel) {
        return context.skip('there is no geomodel');
      }

      const { predictions } = await model.predictLocation({ location });
      const expectedIds = new Set(predictions.map((p) => p.taxon_id));
      const found = places
        .flatMap((other) => other.species)
        .filter(({ taxonId }) => expectedIds.has(taxonId))
        .map(({ name }) => name);
      console.log(
        `Place ${place}: ${expectedIds.size} species expected, ${found.join(', ')}`,
      );

      expect(found).toEqual(species.map(({ name }) => name));
    });
  }
});
