import type { NativeLocation } from './NativeLocation';

/**
 * The options the native side reads for a prediction on an image file.
 */
export interface NativeImageOptions {
  /**
   * A file path or `file://` URL. On iOS also a `ph://` photo library asset.
   */
  uri: string;
  /**
   * Set to combine the vision scores with the geomodel scores of this location.
   */
  location?: NativeLocation;
  /**
   * Android only.
   */
  cropRatio?: number;
  /**
   * Whether to return every taxon above the cutoff instead of the taxa of the
   * best branch with a score above 0.7.
   */
  commonAncestor: boolean;
}
