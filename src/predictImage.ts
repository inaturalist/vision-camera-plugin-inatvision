import {
  commonAncestorFromPredictions,
  limitLeafPredictionsThatIncludeHumans,
} from './commonAncestor';
import { lookUpLocation } from './lookUpLocation';
import { scalePrediction, scaleTopLeafCombinedScore } from './scalePrediction';
import { MODE } from './specs/Mode';
import type { NativePrediction } from './specs/NativePrediction';
import type { NativeImageOptions } from './specs/NativeImageOptions';
import type { OptionsForImage } from './specs/OptionsForImage';
import type { Prediction } from './specs/Prediction';
import type { ResultForImage } from './specs/ResultForImage';

/**
 * What the native side returned for an image, with complete predictions,
 * unscaled: leaves and ancestors above the cutoff in the common ancestor mode,
 * otherwise the taxa of the best branch above the confidence threshold.
 */
interface NativeResultForImage {
  predictions: NativePrediction[];
  timeElapsed?: number;
  topLeafCombinedScore?: number;
}

/**
 * The options with the location snapped to its H3 cell and its elevation
 * looked up, as they are returned with the result.
 */
export function withCellLocation(options: OptionsForImage): OptionsForImage {
  if (options.useGeomodel && options.location) {
    return { ...options, location: lookUpLocation(options.location) };
  }
  return { ...options };
}

/**
 * The part of the options the native side reads. Expects the options of
 * `withCellLocation`.
 */
export function nativeImageOptions(
  options: OptionsForImage,
): NativeImageOptions {
  const location = options.useGeomodel ? options.location : undefined;
  return {
    uri: options.uri,
    location:
      location && typeof location.elevation === 'number'
        ? {
            latitude: location.latitude,
            longitude: location.longitude,
            elevation: location.elevation,
          }
        : undefined,
    cropRatio: options.cropRatio ?? undefined,
    commonAncestor: options.mode === MODE.COMMON_ANCESTOR,
  };
}

/**
 * Compiles the native predictions of an image into the result of the mode.
 */
export function handleImageResult(
  nativeResult: NativeResultForImage,
  options: OptionsForImage,
): ResultForImage {
  const result = { ...nativeResult, options };
  if (options.mode === MODE.COMMON_ANCESTOR) {
    // From native we get all predictions (leaves and ancestors) that have
    // score > top score * 0.001, score & vision score is normalized
    const leafPredictions = result.predictions
      .filter((p) => p?.leaf_id !== undefined)
      .sort((a, b) => b.score - a.score);
    // max 100 (s > ts * 0.001), not normalized, leaf only
    const top100Leaves = leafPredictions.slice(0, 100);
    const top100 = limitLeafPredictionsThatIncludeHumans(top100Leaves);
    // max 15 (s > ts * 0.001), not normalized, leaf only
    const top15Leaves = top100.slice(0, 15);
    const commonAncestor = commonAncestorFromPredictions(
      result.predictions,
      top15Leaves,
      options.commonAncestorRankType,
    );
    // max 10 (s > ts * 0.001), not normalized, leaf only
    const top10 = top100.slice(0, 10);
    const top10WithScaledScores: Prediction[] = top10.map((prediction) =>
      scalePrediction(prediction),
    );
    const commonAncestorWithScaledScores = commonAncestor
      ? scalePrediction(commonAncestor)
      : undefined;
    return Object.assign({}, result, {
      predictions: top10WithScaledScores,
      commonAncestor: commonAncestorWithScaledScores,
      topLeafCombinedScore: scaleTopLeafCombinedScore(
        result.topLeafCombinedScore,
      ),
    });
  }

  const predictions = result.predictions
    // only KPCOFGS ranks qualify as "top" predictions
    // in the iNat taxonomy, KPCOFGS ranks are 70,60,50,40,30,20,10
    .filter((prediction) => prediction.rank_level % 10 === 0)
    .map((prediction) => scalePrediction(prediction));

  return {
    ...result,
    predictions,
    topLeafCombinedScore: scaleTopLeafCombinedScore(
      result.topLeafCombinedScore,
    ),
  };
}
