import type { Frame } from 'react-native-vision-camera';

import type { ModelOptions } from './ModelOptions';
import type { Options } from './Options';
import type { Result } from './Result';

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
   * Forgets the results `predict` has stored.
   */
  resetStoredResults(): void;
  /**
   * Releases the native model files. The model cannot be used afterwards.
   */
  dispose(): void;
}
