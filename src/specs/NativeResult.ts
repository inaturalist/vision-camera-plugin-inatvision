import type { NativeTaxonPrediction } from './NativeTaxonPrediction';

/**
 * What the native side returns for a prediction. Scores are unscaled.
 */
export interface NativeResult {
  predictions: NativeTaxonPrediction[];
  topLeafCombinedScore?: number;
  /**
   * The time spent on the native side, in seconds.
   */
  timeElapsed: number;
}
