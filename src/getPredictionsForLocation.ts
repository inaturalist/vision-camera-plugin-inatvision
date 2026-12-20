import { lookUpLocation } from './lookUpLocation';
import { VisionCameraPluginInatVision } from './nativeModule';
import type { OptionsForLocation } from './specs/OptionsForLocation';
import type { ResultForLocation } from './specs/ResultForLocation';
import { locationIsValid } from './validation';

/**
 * Function to call the geomodel with a given location
 */
export function getPredictionsForLocation(
  options: OptionsForLocation,
): Promise<ResultForLocation> {
  locationIsValid(options.location);
  const locationLookup = lookUpLocation(options.location);
  const newOptions = {
    ...options,
    location: locationLookup,
  };
  return VisionCameraPluginInatVision.getPredictionsForLocation(newOptions);
}
