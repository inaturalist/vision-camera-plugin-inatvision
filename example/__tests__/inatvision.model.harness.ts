import {
  CachesDirectoryPath,
  unlink,
  writeFile,
} from '@dr.pogodin/react-native-fs';
import { beforeAll, describe, expect, it } from 'react-native-harness';
import * as InatVision from 'vision-camera-plugin-inatvision';
import {
  ensureModelFiles,
  geomodelPath,
  modelPath,
  modelVersion,
  taxonomyPath,
} from '../src/modelFiles';

describe('createInatVisionModel', () => {
  beforeAll(async () => {
    await ensureModelFiles();
  });

  it('loads the vision model and the taxonomy', async () => {
    const options: InatVision.ModelOptions = {
      version: modelVersion,
      modelPath,
      taxonomyPath,
    };

    const model = await InatVision.createInatVisionModel(options);

    expect(model.options).toEqual(options);
    model.dispose();
  });

  it('loads the geomodel too', async () => {
    const model = await InatVision.createInatVisionModel({
      version: modelVersion,
      modelPath,
      taxonomyPath,
      geomodelPath,
    });

    expect(model.options.geomodelPath).toBe(geomodelPath);
    model.dispose();
  });

  // The same messages on Android and iOS
  const unloadable: {
    name: string;
    options: Partial<InatVision.ModelOptions>;
    message: string;
  }[] = [
    {
      name: 'a missing vision model',
      options: { modelPath: `${modelPath}.missing` },
      message: `Failed to load the vision model at ${modelPath}.missing`,
    },
    {
      name: 'a missing taxonomy',
      options: { taxonomyPath: `${taxonomyPath}.missing` },
      message: `Failed to load the taxonomy at ${taxonomyPath}.missing`,
    },
    {
      name: 'a missing geomodel',
      options: { geomodelPath: `${geomodelPath}.missing` },
      message: `Failed to load the geomodel at ${geomodelPath}.missing`,
    },
    {
      name: 'a missing vision model and taxonomy',
      options: {
        modelPath: `${modelPath}.missing`,
        taxonomyPath: `${taxonomyPath}.missing`,
      },
      message: `Failed to load the vision model at ${modelPath}.missing`,
    },
    {
      name: 'a vision model that is not a model',
      options: { modelPath: taxonomyPath },
      message: `Failed to load the vision model at ${taxonomyPath}`,
    },
    {
      name: 'a taxonomy that is not a taxonomy',
      options: { taxonomyPath: modelPath },
      message: `Failed to load the taxonomy at ${modelPath}`,
    },
    {
      name: 'a geomodel that is not a model',
      options: { geomodelPath: taxonomyPath },
      message: `Failed to load the geomodel at ${taxonomyPath}`,
    },
  ];
  for (const { name, options, message } of unloadable) {
    it(`rejects for ${name}`, async () => {
      await expect(
        InatVision.createInatVisionModel({
          version: modelVersion,
          modelPath,
          taxonomyPath,
          ...options,
        }),
      ).rejects.toThrow(message);
    });
  }

  // src/__tests__/taxonomy.js has more of these
  for (const { name, leaf } of [
    { name: 'without a taxon id', leaf: '1,,10,0,Species' },
    { name: 'with a negative leaf id', leaf: '1,2,10,-1,Species' },
  ]) {
    it(`rejects for a taxonomy with a leaf ${name}`, async () => {
      const path = `${CachesDirectoryPath}/harness-malformed-taxonomy.csv`;
      await writeFile(
        path,
        `parent_taxon_id,taxon_id,rank_level,leaf_class_id,name\n,1,70,,Animalia\n${leaf}\n`,
        'utf8',
      );
      try {
        await expect(
          InatVision.createInatVisionModel({
            version: modelVersion,
            modelPath,
            taxonomyPath: path,
          }),
        ).rejects.toThrow(`Failed to load the taxonomy at ${path}`);
      } finally {
        await unlink(path);
      }
    });
  }

  it('rejects predictions after it is disposed', async () => {
    const model = await InatVision.createInatVisionModel({
      version: modelVersion,
      modelPath,
      taxonomyPath,
      geomodelPath,
    });
    model.dispose();
    const message = 'This model has been disposed.';

    await expect(
      model.predictImage({ uri: 'file:///does/not/exist.jpg' }),
    ).rejects.toThrow(message);
    await expect(
      model.predictLocation({ location: { latitude: 0, longitude: 0 } }),
    ).rejects.toThrow(message);
  });

  it('can be disposed twice', async () => {
    const model = await InatVision.createInatVisionModel({
      version: modelVersion,
      modelPath,
      taxonomyPath,
    });

    model.dispose();
    expect(() => model.dispose()).not.toThrow();
  });
});
