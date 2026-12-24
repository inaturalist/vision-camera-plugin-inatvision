import { createInatVisionModel } from '../../createInatVisionModel';
import { factory } from '../../factory';
import type { InatVisionModel, ModelOptions } from '../../index';
import type { NativeModel } from '../../specs/NativeModel.nitro';

export const modelOptions: ModelOptions = {
  version: '2.30',
  modelPath: '/model',
  taxonomyPath: '/taxonomy',
};

/**
 * A model on top of a mocked native model. `predictFrame` is what the native
 * side returns for a frame, `predictImage` and `predictLocation` what it resolves with for an image and a
 * location.
 */
export async function createMockedModel(
  options: Partial<ModelOptions> = {},
): Promise<{
  model: InatVisionModel;
  predictFrame: jest.Mock;
  predictImage: jest.Mock;
  predictLocation: jest.Mock;
  dispose: jest.Mock;
}> {
  const predictFrame = jest.fn();
  const predictImage = jest.fn();
  const predictLocation = jest.fn();
  const dispose = jest.fn();
  jest.mocked(factory.createModel).mockResolvedValueOnce({
    predictFrame,
    predictImage,
    predictLocation,
    dispose,
  } as unknown as NativeModel);
  const model = await createInatVisionModel({ ...modelOptions, ...options });
  return { model, predictFrame, predictImage, predictLocation, dispose };
}
