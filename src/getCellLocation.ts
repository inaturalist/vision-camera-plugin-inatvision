import { lookUpLocation } from './lookUpLocation';
import type { LocationLookup } from './lookUpLocation';
import type { Location } from './specs/Location';

/**
 * Snap a coordinate to its H3 cell centroid and look up elevation. Call on the
 * JS thread and pass the result as `options.location` when using the frame
 * processor with `useGeomodel`.
 */
export function getCellLocation(location: Location): LocationLookup {
  return lookUpLocation(location);
}
