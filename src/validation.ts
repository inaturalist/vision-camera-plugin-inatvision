import type { Location } from './specs/Location';
import type { ModelOptions } from './specs/ModelOptions';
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
  // Anything else is wrapped around the globe by the H3 cell lookup
  if (
    location.latitude < -90 ||
    location.latitude > 90 ||
    location.longitude < -180 ||
    location.longitude > 180
  ) {
    throw new Error(
      'location must have a latitude between -90 and 90 and a longitude between -180 and 180.',
    );
  }
  return true;
}

/**
 * Whether an optional numeric option is left out or a number from min to max.
 * NaN and numbers in strings are not numbers.
 */
function isUnsetOrWithin(value: unknown, min: number, max: number): boolean {
  'worklet';
  if (value === undefined || value === null) {
    return true;
  }
  // NaN fails both comparisons
  return typeof value === 'number' && value >= min && value <= max;
}

function versionIsValid(version: ModelVersion): boolean {
  if (!supportedVersions.includes(version)) {
    throw new Error('This model version is not supported.');
  }
  return true;
}

function optionsAreValid(options: Options | OptionsForImage): boolean {
  'worklet';
  if (!isUnsetOrWithin(options.confidenceThreshold, 0, 100)) {
    throw new Error('confidenceThreshold must be a number between 0 and 100.');
  }
  // A crop to 0 leaves nothing to predict on
  if (!isUnsetOrWithin(options.cropRatio, 0, 1) || options.cropRatio === 0) {
    throw new Error('cropRatio must be a number greater than 0 and at most 1.');
  }
  if (options.useGeomodel) {
    if (!options.location) {
      throw new Error('location must be set when useGeomodel is true.');
    }
    locationIsValid(options.location);
  }
  return true;
}

export function modelOptionsAreValid(options: ModelOptions): boolean {
  return versionIsValid(options.version);
}

export function optionsAreValidForImage(options: OptionsForImage): boolean {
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
  if (!isUnsetOrWithin(options.taxonomyRollupCutoff, 0, 1)) {
    throw new Error('taxonomyRollupCutoff must be a number between 0 and 1.');
  }
  if (
    options.filterByTaxonId !== undefined &&
    options.filterByTaxonId !== null
  ) {
    // Android would filter by taxon 0 for a string that is not a number
    const taxonId = Number(options.filterByTaxonId);
    if (!Number.isInteger(taxonId) || taxonId <= 0) {
      throw new Error('filterByTaxonId must be the id of a taxon.');
    }
  }
  return optionsAreValid(options);
}
