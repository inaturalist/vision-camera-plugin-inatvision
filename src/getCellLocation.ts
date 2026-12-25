import { lookUpLocation } from './lookUpLocation';
import type { LocationLookup } from './lookUpLocation';
import type { Location } from './specs/Location';
import { locationIsValid } from './validation';

/**
 * Snap a coordinate to its H3 cell centroid and look up elevation. Call on the
 * JS thread and pass the result as `options.location` when using the frame
 * processor with `useGeomodel`. Throws for a location that is not on the globe.
 */
export function getCellLocation(location: Location): LocationLookup {
  // The lookup wraps the location around the globe, after which predict can no
  // longer tell that it was invalid
  locationIsValid(location);
  return lookUpLocation(location);
}
