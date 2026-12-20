import type { ModelVersion } from './ModelVersion';

/**
 * The options every prediction on an image or a frame takes.
 */
export interface BaseOptions {
  // Required
  /**
   * The version of the model to use. Supported: `'2.30'` and `'small_2'`
   * (the example model).
   */
  version: ModelVersion;
  /**
   * The path to the computer vision model file.
   */
  modelPath: string;
  /**
   * The path to the taxonomy .csv file. The same file is used on Android and iOS.
   */
  taxonomyPath: string;
  // Optional
  /**
   * The confidence threshold for the predictions.
   *
   * From 0 - 100.
   */
  confidenceThreshold?: number;
  /**
   * *Android only.*
   *
   * Ratio to crop the center square.
   *
   * As a fraction of 1. E.g. 0.8 will crop the center 80% of the frame before sending it to the cv model.
   */
  cropRatio?: number;
}
