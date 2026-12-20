import type { Location } from './Location';

/**
 * Options of a prediction that uses the geomodel.
 */
export interface WithGeomodel {
  /**
   *
   * Whether to use the geomodel.
   */
  useGeomodel: true;
  /**
   *
   * The location used for geomodel prediction. When using the frame processor
   * with `useGeomodel`, pass a location that includes `elevation` (typically
   * from `getCellLocation`). The image API snaps coordinates and fills in
   * elevation automatically via `lookUpLocation`.
   */
  location: Location;
  /**
   *
   * The path to the geomodel file.
   */
  geomodelPath: string;
}

/**
 * Options of a prediction that does not use the geomodel. `location` and
 * `geomodelPath` are ignored.
 */
export interface WithoutGeomodel {
  /**
   *
   * Whether to use the geomodel.
   */
  useGeomodel?: false;
  location?: Location;
  geomodelPath?: string;
}

/**
 * `useGeomodel: true` requires `location` and `geomodelPath`.
 */
export type GeomodelOptions = WithGeomodel | WithoutGeomodel;
