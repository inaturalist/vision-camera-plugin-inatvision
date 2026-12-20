import type { BaseOptions } from './BaseOptions';
import type { COMMON_ANCESTOR_RANK_TYPE } from './CommonAncestorRankType';
import type { MODE } from './Mode';

export interface OptionsForImage extends BaseOptions {
  /**
   * The uri of the image to predict on.
   */
  uri: string;
  /**
   * Mode of compiling the results.
   */
  mode?: MODE;
  /**
   * Experimental: The type of common ancestor rank to return.
   * Only used when mode is set to COMMON_ANCESTOR.
   */
  commonAncestorRankType?: COMMON_ANCESTOR_RANK_TYPE;
}
