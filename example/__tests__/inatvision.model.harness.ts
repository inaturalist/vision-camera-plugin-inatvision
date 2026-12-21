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
