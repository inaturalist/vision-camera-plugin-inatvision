import type { Location } from './Location';

export interface OptionsForLocation {
  // Required
  /**
   * The path to the taxonomy .csv file. The same file is used on Android and iOS.
   */
  taxonomyPath: string;
  geomodelPath: string;
  location: Location;
}
