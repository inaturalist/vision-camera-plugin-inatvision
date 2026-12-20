import { lookUpLocation } from './lookUpLocation';
import { VisionCameraPluginInatVision } from './nativeModule';
import type { OptionsForLocation } from './specs/OptionsForLocation';
import type { Result } from './specs/Result';
import { locationIsValid } from './validation';

/**
 * Function to call the geomodel with a given location
 */
export function getPredictionsForLocation(
  options: OptionsForLocation,
): Promise<Result> {
  locationIsValid(options.location);
  const locationLookup = lookUpLocation(options.location);
  const newOptions = {
    ...options,
    location: locationLookup,
  };
  return VisionCameraPluginInatVision.getPredictionsForLocation(newOptions);
}
