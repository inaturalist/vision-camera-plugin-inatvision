import type { NativePrediction } from './specs/NativePrediction';
import type { Prediction } from './specs/Prediction';

/**
 * Scales certain score fields by 100
 * @param prediction A prediction object
 * @returns A copy of the prediction object with scaled scores
 */
export function scalePrediction(p: NativePrediction): Prediction {
  'worklet';

  const score = p.score * 100;
  const prediction: Prediction = {
    ...p,
    score,
    // Duplicate the score into same key as iNatVisionAPI
    combined_score: score,
    vision_score: p.vision_score * 100,
  };
  if (prediction.geo_score !== null) {
    prediction.geo_score = prediction.geo_score * 100;
  }
  if (
    prediction?.geo_threshold !== null &&
    prediction?.geo_threshold !== undefined
  ) {
    prediction.geo_threshold = prediction.geo_threshold * 100;
  }
  return prediction;
}

/**
 * Scales the top leaf combined score of a native result by 100
 * @param score The score as returned from native, a fraction of 1
 * @returns The scaled score, or undefined if native returned none
 */
export function scaleTopLeafCombinedScore(score?: number): number | undefined {
  'worklet';
  return typeof score === 'number' ? score * 100 : undefined;
}
