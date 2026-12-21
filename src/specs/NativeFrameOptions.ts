import type { NativeLocation } from './NativeLocation';

/**
 * The options the native side reads for a prediction on a frame.
 */
export interface NativeFrameOptions {
  /**
   * Set to combine the vision scores with the geomodel scores of this location.
   */
  location?: NativeLocation;
  cropRatio?: number;
  taxonomyRollupCutoff?: number;
  /**
   * Android only.
   */
  filterByTaxonId?: number;
  /**
   * Android only.
   */
  negativeFilter?: boolean;
}
