import type { Options } from './Options';
import type { Prediction } from './Prediction';

export interface Result {
  options: Options;
  predictions: Prediction[];
  timestamp: number;
  /**
   *
   * The time spent on the native side for this prediction.
   * In seconds.
   */
  timeElapsed?: number; //iOS only
  /**
   * The highest combined score (vision x geo, normalized over all leaves) of
   * any leaf, before taxon filtering, cutoffs and re-normalization. Equals the
   * highest vision score when the geomodel is not used. Scaled by 100 like
   * prediction scores.
   */
  topLeafCombinedScore?: number;
}
