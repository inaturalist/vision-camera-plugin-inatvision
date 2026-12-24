import type { Synchronizable } from 'react-native-worklets';

import { scalePrediction, scaleTopLeafCombinedScore } from './scalePrediction';
import type { NativeFrameOptions } from './specs/NativeFrameOptions';
import type { NativePrediction } from './specs/NativePrediction';
import type { NativeResult } from './specs/NativeResult';
import type { NativeTaxonPrediction } from './specs/NativeTaxonPrediction';
import type { Options } from './specs/Options';
import { mapLevelToRank } from './specs/Rank';
import type { RANK_LEVEL } from './specs/Rank';
import type { Result } from './specs/Result';

/**
 * A native result with options, timestamp and complete predictions, as kept
 * between frames. Scores are still unscaled.
 */
export interface StoredResult extends Omit<Result, 'predictions'> {
  predictions: NativePrediction[];
}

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
 * The part of the options the native side reads.
 */
export function nativeFrameOptions(options: Options): NativeFrameOptions {
  'worklet';
  const location = options.useGeomodel ? options.location : undefined;
  const elevation = location?.elevation;
  // Not NaN or infinite either, which are numbers too
  if (location && !Number.isFinite(elevation)) {
    throw new Error(
      'location must have elevation set to predict on a frame. Use getCellLocation.',
    );
  }
  return {
    location:
      location && elevation !== undefined
        ? {
            latitude: location.latitude,
            longitude: location.longitude,
            elevation,
          }
        : undefined,
    cropRatio: options.cropRatio ?? undefined,
    taxonomyRollupCutoff: options.taxonomyRollupCutoff ?? undefined,
    filterByTaxonId:
      options.filterByTaxonId === undefined || options.filterByTaxonId === null
        ? undefined
        : Number(options.filterByTaxonId),
    negativeFilter: options.negativeFilter ?? undefined,
  };
}

/**
 * Whether the taxa were filtered in the same way. If not, a result can have taxa
 * that the other options leave out.
 */
function hasSameFilter(a: Options, b: Options): boolean {
  'worklet';
  return (
    (a.filterByTaxonId ?? null) === (b.filterByTaxonId ?? null) &&
    (a.negativeFilter ?? false) === (b.negativeFilter ?? false) &&
    (a.taxonomyRollupCutoff ?? null) === (b.taxonomyRollupCutoff ?? null)
  );
}

/**
 * Stores the native result of a frame and returns the best of the stored
 * results, with only the top ranks and with scaled scores.
 */
export function handleResult(
  nativeResult: NativeResult,
  options: Options,
  stored: Synchronizable<StoredResult[]>,
): Result {
  'worklet';

  const result: StoredResult = {
    topLeafCombinedScore: nativeResult.topLeafCombinedScore,
    timeElapsed: nativeResult.timeElapsed,
    // Add the options to the result
    options,
    // Add timestamp to the result
    timestamp: new Date().getTime(),
    // Add the rank to the predictions if not present
    predictions: nativeResult.predictions.map((prediction) =>
      toNativePrediction(prediction),
    ),
  };

  // Store the result, and forget those with another filter
  const storedResults = stored
    .getBlocking()
    .filter((storedResult) => hasSameFilter(storedResult.options, options));
  storedResults.push(result);
  const maxNumStoredResults = options.numStoredResults ?? 5;
  while (storedResults.length > maxNumStoredResults) {
    storedResults.shift();
  }
  stored.setBlocking(storedResults);

  let current = result;

  if (maxNumStoredResults > 1) {
    const currentLastPrediction =
      current.predictions[current.predictions.length - 1];
    let currentScore = currentLastPrediction?.score || 0;

    const penaltyIncrement = 0.5 / (maxNumStoredResults - 1);
    // Select the best result from the stored results
    for (let i = storedResults.length - 1; i >= 0; i--) {
      const candidateResult = storedResults[i];
      if (!candidateResult) {
        break;
      }
      const candidateLastPrediction =
        candidateResult.predictions[candidateResult.predictions.length - 1];
      const candidateScore = candidateLastPrediction?.score || 0;

      const penalty = 1 - penaltyIncrement * (storedResults.length - 1 - i);

      if (candidateScore * penalty > currentScore) {
        current = candidateResult;
        currentScore = candidateScore;
      }
    }
  }

  const predictions = current.predictions
    // only KPCOFGS ranks qualify as "top" predictions
    // in the iNat taxonomy, KPCOFGS ranks are 70,60,50,40,30,20,10
    .filter((prediction) => prediction.rank_level % 10 === 0)
    .map((prediction) => scalePrediction(prediction))
    .filter(
      (prediction) => prediction.score > (options.confidenceThreshold || 0),
    );
  const handledResult = {
    ...current,
    predictions,
    topLeafCombinedScore: scaleTopLeafCombinedScore(
      current.topLeafCombinedScore,
    ),
  };
  return handledResult;
}
