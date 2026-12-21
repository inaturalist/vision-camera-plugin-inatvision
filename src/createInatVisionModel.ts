import type { Frame } from 'react-native-vision-camera';
import { createSynchronizable } from 'react-native-worklets';

import { factory } from './factory';
import { handleResult, nativeFrameOptions } from './predictFrame';
import type { StoredResult } from './predictFrame';
import type { InatVisionModel } from './specs/InatVisionModel';
import type { ModelOptions } from './specs/ModelOptions';
import type { Options } from './specs/Options';
import type { Result } from './specs/Result';
import { modelOptionsAreValid, optionsAreValidForFrame } from './validation';

/**
 * Loads the computer vision model, the taxonomy and, with a `geomodelPath`, the
 * geomodel. Call `dispose()` on the model when it is no longer needed.
 */
export async function createInatVisionModel(
  options: ModelOptions,
): Promise<InatVisionModel> {
  modelOptionsAreValid(options);
  const hasGeomodel = options.geomodelPath !== undefined;
  const native = await factory.createModel({
    modelPath: options.modelPath,
    taxonomyPath: options.taxonomyPath,
    geomodelPath: options.geomodelPath,
  });
  const storedResults = createSynchronizable<StoredResult[]>([]);

  const predict = (frame: Frame, frameOptions: Options = {}): Result => {
    'worklet';
    optionsAreValidForFrame(frameOptions);
    if (frameOptions.useGeomodel && !hasGeomodel) {
      throw new Error(
        'useGeomodel needs a model that was created with a geomodelPath.',
      );
    }
    const result = native.predictFrame(frame, nativeFrameOptions(frameOptions));
    return handleResult(result, frameOptions, storedResults);
  };
  const resetStoredResults = (): void => {
    'worklet';
    storedResults.setBlocking([]);
  };
  // A disposed hybrid object throws on every call, also on a second dispose().
  let isDisposed = false;
  const dispose = (): void => {
    if (isDisposed) {
      return;
    }
    isDisposed = true;
    native.dispose();
  };

  return { options, predict, resetStoredResults, dispose };
}
