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

  it('rejects when the vision model file does not exist', async () => {
    await expect(
      InatVision.createInatVisionModel({
        version: modelVersion,
        modelPath: `${modelPath}.missing`,
        taxonomyPath,
      }),
    ).rejects.toThrow();
  });

  it('rejects when the geomodel file does not exist', async () => {
    await expect(
      InatVision.createInatVisionModel({
        version: modelVersion,
        modelPath,
        taxonomyPath,
        geomodelPath: `${geomodelPath}.missing`,
      }),
    ).rejects.toThrow();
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
