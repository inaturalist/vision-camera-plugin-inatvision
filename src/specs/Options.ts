import type { BaseOptions } from './BaseOptions';
import type { GeomodelOptions } from './GeomodelOptions';

/**
 * Represents the options for a call to use the plugin to predict on a frame.
 */
export type Options = BaseOptions &
  GeomodelOptions & {
    // Optional
    /**
     * The number of results to keep stored internally.
     *
     * Specifies the integer number of results to store internally that the plugin serves the best out of.
     * E.g. if the plugin is called with this number set to 5, the plugin will serve the best result out of the 5 stored previous results.
     * Setting this number to 0 or 1 will always return the current result (i.e. none or only one frame result will be stored at a time).
     */
    numStoredResults?: number;
    /**
     * A taxonomy rollup cutoff threshold.
     * This is supposed to be used mainly for testing purposes. The frame processor pipeline has an inbuilt
     * cutoff of combined top score * 0.001. Setting a value here will override the inbuilt cutoff.
     * As a fraction of 1. After computer vision predictions are returned, this value filters out all nodes with
     * a lower score for the calculation of the best branch or top predictions.
     */
    taxonomyRollupCutoff?: number;
    /**
     * *Android only.*
     *
     * The iconic taxon id to filter by.
     */
    filterByTaxonId?: null | string;
    /**
     * *Android only.*
     *
     * Wether to exclude the taxon set by filterByTaxonId or to only include it (and exclude all other).
     */
    negativeFilter?: null | boolean;
  };
