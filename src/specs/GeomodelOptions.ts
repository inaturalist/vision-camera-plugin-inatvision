import type { Location } from './Location';

/**
 * Options of a prediction that uses the geomodel. Needs a model that was
 * created with a `geomodelPath`.
 */
export interface WithGeomodel {
  /**
   * Whether to use the geomodel.
   */
  useGeomodel: true;
  /**
   * The location used for geomodel prediction. It is snapped to its H3 cell
   * and the elevation is looked up.
   */
  location: Location;
}

/**
 * Options of a prediction that does not use the geomodel. `location` is
 * ignored.
 */
export interface WithoutGeomodel {
  /**
   * Whether to use the geomodel.
   */
  useGeomodel?: false;
  location?: Location;
}

/**
 * `useGeomodel: true` requires `location`.
 */
export type GeomodelOptions = WithGeomodel | WithoutGeomodel;
