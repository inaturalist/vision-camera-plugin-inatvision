import type { OptionsForImage } from './OptionsForImage';
import type { Prediction } from './Prediction';

export interface ResultForImage {
  options: OptionsForImage;
  predictions: Prediction[];
  timeElapsed?: number; //iOS only
  /**
   * The highest combined score (vision x geo, normalized over all leaves) of
   * any leaf, before taxon filtering, cutoffs and re-normalization. Equals the
   * highest vision score when the geomodel is not used. Scaled by 100 like
   * prediction scores.
   */
  topLeafCombinedScore?: number;
  commonAncestor?: Prediction;
}
