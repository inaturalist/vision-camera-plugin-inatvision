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
 * side returns for a frame.
 */
export async function createMockedModel(
  options: Partial<ModelOptions> = {},
): Promise<{
  model: InatVisionModel;
  predictFrame: jest.Mock;
  dispose: jest.Mock;
}> {
  const predictFrame = jest.fn();
  const dispose = jest.fn();
  jest
    .mocked(factory.createModel)
    .mockResolvedValueOnce({ predictFrame, dispose } as unknown as NativeModel);
  const model = await createInatVisionModel({ ...modelOptions, ...options });
  return { model, predictFrame, dispose };
}
