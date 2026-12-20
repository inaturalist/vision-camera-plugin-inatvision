import type { Location } from './Location';

export interface BaseOptions {
  // Required
  /**
   * The version of the model to use. Supported: `'2.30'` and `'small_2'`
   * (the example model).
   */
  version: string;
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
  /**
   *
   * Whether to use the geomodel.
   */
  useGeomodel?: boolean;
  /**
   *
   * The location used for geomodel prediction. When using the frame processor
   * with `useGeomodel`, pass a location that includes `elevation` (typically
   * from `getCellLocation`). The image API snaps coordinates and fills in
   * elevation automatically via `lookUpLocation`.
   */
  location?: Location;
  /**
   *
   * The path to the geomodel file.
   */
  geomodelPath?: string;
}
