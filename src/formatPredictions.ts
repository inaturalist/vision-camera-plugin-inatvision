import { scalePrediction } from './scalePrediction';
import type { NativePrediction } from './specs/NativePrediction';
import type { NativeTaxonPrediction } from './specs/NativeTaxonPrediction';
import type { Prediction } from './specs/Prediction';
import { mapLevelToRank } from './specs/Rank';
import type { RANK_LEVEL } from './specs/Rank';

// Shared by frames and images, so everything here has to be a worklet.

/**
 * Taxa of the best branch need a higher score to be returned. As a fraction of
 * 1, like the scores of the native side.
 */
const CONFIDENCE_THRESHOLD = 0.7;

/**
 * A prediction of the native side with the name of its rank. The native side
 * sends only the rank level.
 */
export function toNativePrediction(
  prediction: NativeTaxonPrediction,
): NativePrediction {
  'worklet';
  const rankLevel = prediction.rank_level as RANK_LEVEL;
  return {
    ...prediction,
    rank_level: rankLevel,
    geo_score: prediction.geo_score ?? null,
    rank: mapLevelToRank[rankLevel],
  };
}

/**
 * The taxa of the best branch as they are returned: only the top ranks above the
 * confidence threshold, with scaled scores. Expects unscaled ones and does not
 * change them.
 */
export function formatBestBranch(
  predictions: NativePrediction[],
): Prediction[] {
  'worklet';
  return (
    predictions
      // only KPCOFGS ranks qualify as "top" predictions
      // in the iNat taxonomy, KPCOFGS ranks are 70,60,50,40,30,20,10
      .filter(
        (prediction) =>
          prediction.rank_level % 10 === 0 &&
          prediction.score > CONFIDENCE_THRESHOLD,
      )
      .map((prediction) => scalePrediction(prediction))
  );
}
