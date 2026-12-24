import type { Location } from './Location';

/**
 * `useGeomodel: true` requires a `location` with `elevation` (typically from
 * `getCellLocation`), and a model created with a `geomodelPath`.
 */
type FrameGeomodelOptions =
  | {
      /**
       * Whether to use the geomodel.
       */
      useGeomodel: true;
      /**
       * The location used for geomodel prediction. The frame worklet cannot
       * look up the elevation, so pass the result of `getCellLocation`.
       */
      location: Location;
    }
  | {
      /**
       * Whether to use the geomodel.
       */
      useGeomodel?: false;
      /**
       * Ignored without `useGeomodel`.
       */
      location?: Location;
    };

/**
 * Represents the options for a call to predict on a frame.
 */
export type Options = FrameGeomodelOptions & {
  /**
   * The confidence threshold for the predictions.
   *
   * From 0 - 100.
   */
  confidenceThreshold?: number;
  /**
   * *Android only.*
   *
   * Ratio to crop the center square.
   *
   * As a fraction of 1, greater than 0. E.g. 0.8 will crop the center 80% of the frame before sending it to the cv model.
   */
  cropRatio?: number;
  /**
   * The number of results to keep stored internally.
   *
   * Specifies the integer number of results to store internally that the model serves the best out of.
   * E.g. if the model is called with this number set to 5, it will serve the best result out of the 5 stored previous results.
   * Setting this number to 0 or 1 will always return the current result (i.e. none or only one frame result will be stored at a time).
   * A change of `filterByTaxonId`, `negativeFilter` or `taxonomyRollupCutoff` forgets the stored results.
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
