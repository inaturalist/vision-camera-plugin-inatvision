/**
 * A location as the geomodel takes it: the centroid of an H3 cell and its
 * elevation.
 */
export interface NativeLocation {
  latitude: number;
  longitude: number;
  elevation: number;
}
