import type { BaseOptions } from './BaseOptions';
import type { COMMON_ANCESTOR_RANK_TYPE } from './CommonAncestorRankType';
import type { GeomodelOptions } from './GeomodelOptions';
import type { MODE } from './Mode';

export type OptionsForImage = BaseOptions &
  GeomodelOptions & {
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
  };
