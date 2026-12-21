import type { Frame } from 'react-native-vision-camera';

import type { ModelOptions } from './ModelOptions';
import type { Options } from './Options';
import type { OptionsForImage } from './OptionsForImage';
import type { OptionsForLocation } from './OptionsForLocation';
import type { Result } from './Result';
import type { ResultForImage } from './ResultForImage';
import type { ResultForLocation } from './ResultForLocation';

/**
 * A loaded computer vision model with its taxonomy and, when created with a
 * `geomodelPath`, geomodel. Create one with `createInatVisionModel` or
 * `useInatVisionModel`.
 */
export interface InatVisionModel {
  /**
   * The options the model was created with.
   */
  readonly options: ModelOptions;
  /**
   * Predicts on a frame from the camera. A worklet: call it from a frame
   * processor.
   *
   * It keeps the results of the last `numStoredResults` frames and returns the
   * best of them.
   */
  predict(frame: Frame, options?: Options): Result;
  /**
   * Predicts on an image file.
   */
  predictImage(options: OptionsForImage): Promise<ResultForImage>;
  /**
   * The taxa the geomodel expects at a location. Needs a model that was
   * created with a `geomodelPath`.
   */
  predictLocation(options: OptionsForLocation): Promise<ResultForLocation>;
  /**
   * Forgets the results `predict` has stored.
   */
  resetStoredResults(): void;
  /**
   * Releases the native model files. Predicting with the model afterwards
   * throws, or rejects for an image or a location. Disposing it again does
   * nothing.
   */
  dispose(): void;
}
