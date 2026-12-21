import type { Location } from './specs/Location';
import type { ModelVersion } from './specs/ModelVersion';
import type { Options } from './specs/Options';
import type { OptionsForImage } from './specs/OptionsForImage';

const supportedVersions: ModelVersion[] = ['2.30', 'small_2'];

export function locationIsValid(location: Location): boolean {
  'worklet';
  if (!location) {
    throw new Error('location must have latitude and longitude set.');
  }
  if (
    typeof location.latitude !== 'number' ||
    Number.isNaN(location.latitude)
  ) {
    throw new Error('location must have latitude and longitude set.');
  }
  if (
    typeof location.longitude !== 'number' ||
    Number.isNaN(location.longitude)
  ) {
    throw new Error('location must have latitude and longitude set.');
  }
  return true;
}

function optionsAreValid(options: Options | OptionsForImage): boolean {
  'worklet';
  if (!supportedVersions.includes(options.version)) {
    throw new Error('This model version is not supported.');
  }
  if (options.confidenceThreshold) {
    if (
      isNaN(options.confidenceThreshold) ||
      options.confidenceThreshold < 0 ||
      options.confidenceThreshold > 100
    ) {
      throw new Error(
        'confidenceThreshold must be a number between 0 and 100.',
      );
    }
  }
  if (options.cropRatio) {
    if (
      isNaN(options.cropRatio) ||
      options.cropRatio < 0 ||
      options.cropRatio > 1
    ) {
      throw new Error('cropRatio must be a number between 0 and 1.');
    }
  }
  if (options.useGeomodel) {
    if (!options.location) {
      throw new Error('location must be set when useGeomodel is true.');
    }
    locationIsValid(options.location);
  }
  return true;
}

export function optionsAreValidForImage(options: OptionsForImage): boolean {
  'worklet';
  return optionsAreValid(options);
}

export function optionsAreValidForFrame(options: Options): boolean {
  'worklet';
  if (
    options.numStoredResults !== undefined &&
    options.numStoredResults !== null
  ) {
    // The frame processor trims its stored results down to this number
    if (
      !Number.isInteger(options.numStoredResults) ||
      options.numStoredResults < 0
    ) {
      throw new Error('numStoredResults must be a non-negative integer.');
    }
  }
  if (options.taxonomyRollupCutoff) {
    if (
      isNaN(options.taxonomyRollupCutoff) ||
      options.taxonomyRollupCutoff < 0 ||
      options.taxonomyRollupCutoff > 1
    ) {
      throw new Error('taxonomyRollupCutoff must be a number between 0 and 1.');
    }
  }
  return optionsAreValid(options);
}
