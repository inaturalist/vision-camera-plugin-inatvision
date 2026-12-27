/**
 * The files a model is created from.
 */
export interface ModelOptions {
  /**
   * The path to the computer vision model file.
   */
  modelPath: string;
  /**
   * The path to the taxonomy .csv file. The same file is used on Android and iOS.
   */
  taxonomyPath: string;
  /**
   * The path to the geomodel file. Needed to predict with `useGeomodel`.
   */
  geomodelPath?: string;
}
