import type { NativeTaxonPrediction } from './NativeTaxonPrediction';

/**
 * What the native side returns for a prediction. Scores are unscaled.
 */
export interface NativeResult {
  /**
   * Of the best branch, only the taxa with a score above 0.7.
   */
  predictions: NativeTaxonPrediction[];
  topLeafCombinedScore?: number;
  /**
   * The score of the leaf the best branch ends at, also when it is too low for
   * the leaf to be in `predictions`. Only for a frame, and left out when no
   * taxon is left to predict.
   */
  bestBranchLeafScore?: number;
  /**
   * The time spent on the native side, in seconds.
   */
  timeElapsed: number;
}
