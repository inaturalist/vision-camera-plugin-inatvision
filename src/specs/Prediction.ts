import type { NativePrediction } from './NativePrediction';

/**
 * A prediction as this package returns it. Scores are scaled by 100.
 */
export interface Prediction extends NativePrediction {
  /**
   * The same value as `score`, under the key the iNaturalist vision API uses.
   */
  combined_score: number;
}
