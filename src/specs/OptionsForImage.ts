import type { COMMON_ANCESTOR_RANK_TYPE } from './CommonAncestorRankType';
import type { GeomodelOptions } from './GeomodelOptions';
import type { MODE } from './Mode';

export type OptionsForImage = GeomodelOptions & {
  /**
   * The uri of the image to predict on.
   */
  uri: string;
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
   * As a fraction of 1, greater than 0. E.g. 0.8 will crop the center 80% of the image before sending it to the cv model.
   */
  cropRatio?: number;
  /**
   * Mode of compiling the results.
   */
  mode?: MODE;
  /**
   * Experimental: The type of common ancestor rank to return.
   * Only used when mode is set to COMMON_ANCESTOR.
   */
  commonAncestorRankType?: COMMON_ANCESTOR_RANK_TYPE;
};
