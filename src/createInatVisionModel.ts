import type { Frame } from 'react-native-vision-camera';
import { createSynchronizable } from 'react-native-worklets';

import { factory } from './factory';
import { lookUpLocation } from './lookUpLocation';
import {
  handleImageResult,
  nativeImageOptions,
  withCellLocation,
} from './predictImage';
import {
  handleResult,
  nativeFrameOptions,
  toNativePrediction,
} from './predictFrame';
import type { StoredResult } from './predictFrame';
import type { InatVisionModel } from './specs/InatVisionModel';
import type { ModelOptions } from './specs/ModelOptions';
import type { Options } from './specs/Options';
import type { OptionsForImage } from './specs/OptionsForImage';
import type { OptionsForLocation } from './specs/OptionsForLocation';
import type { Result } from './specs/Result';
import type { ResultForImage } from './specs/ResultForImage';
import type { ResultForLocation } from './specs/ResultForLocation';
import {
  locationIsValid,
  modelOptionsAreValid,
  optionsAreValidForFrame,
  optionsAreValidForImage,
} from './validation';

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
  const predictImage = async (
    imageOptions: OptionsForImage,
  ): Promise<ResultForImage> => {
    optionsAreValidForImage(imageOptions);
    if (imageOptions.useGeomodel && !hasGeomodel) {
      throw new Error(
        'useGeomodel needs a model that was created with a geomodelPath.',
      );
    }
    const newOptions = withCellLocation(imageOptions);
    const result = await native.predictImage(nativeImageOptions(newOptions));
    return handleImageResult(
      {
        ...result,
        predictions: result.predictions.map((prediction) =>
          toNativePrediction(prediction),
        ),
      },
      newOptions,
    );
  };
  const predictLocation = async (
    locationOptions: OptionsForLocation,
  ): Promise<ResultForLocation> => {
    locationIsValid(locationOptions.location);
    if (!hasGeomodel) {
      throw new Error(
        'predictLocation needs a model that was created with a geomodelPath.',
      );
    }
    // The cell centroid and elevation the geomodel was trained on
    const location = lookUpLocation(locationOptions.location);
    const result = await native.predictLocation(location);
    return {
      options: { location },
      predictions: result.predictions.map((prediction) =>
        toNativePrediction(prediction),
      ),
      timeElapsed: result.timeElapsed,
    };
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

  return {
    options,
    predict,
    predictImage,
    predictLocation,
    resetStoredResults,
    dispose,
  };
}
