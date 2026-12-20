import type { NativePrediction } from './NativePrediction';
import type { OptionsForLocation } from './OptionsForLocation';

export interface ResultForLocation {
  /**
   * The options of the call, with the location snapped to its H3 cell centroid
   * and the elevation looked up.
   */
  options: OptionsForLocation;
  /**
   * The leaf taxa expected nearby. Only `geo_score` is set, as a fraction of 1
   * and not scaled by 100 like the scores of image and frame predictions.
   * `score` and `vision_score` are 0.
   */
  predictions: NativePrediction[];
  /**
   * The time spent on the native side for this prediction.
   * In seconds.
   */
  timeElapsed?: number;
}
