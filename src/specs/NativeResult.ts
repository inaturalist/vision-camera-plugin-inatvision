import type { NativeTaxonPrediction } from './NativeTaxonPrediction';

/**
 * What the native side returns for a prediction. Scores are unscaled.
 */
export interface NativeResult {
  /**
   * The best branch from Life to its leaf, whatever the scores. For an image with
   * `commonAncestor` every taxon above the cutoff, for a location the leaf taxa
   * that are expected there.
   */
  predictions: NativeTaxonPrediction[];
  topLeafCombinedScore?: number;
  /**
   * The time spent on the native side, in seconds.
   */
  timeElapsed: number;
}
