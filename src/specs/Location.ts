export interface Location {
  /**
   *
   * The latitude of the location.
   */
  latitude: number;
  /**
   *
   * The longitude of the location.
   */
  longitude: number;
  /**
   *
   * The elevation of the location in meters.
   *
   * Optional for `getPredictionsForImage` and `getPredictionsForLocation`
   * (elevation is looked up automatically). Required on the frame processor
   * path when `useGeomodel` is true — call `getCellLocation` on the JS thread
   * before passing `location` into `model.predict`.
   */
  elevation?: number;
}
