import type { Synchronizable } from 'react-native-worklets';

import { formatBestBranch, toNativePrediction } from './formatPredictions';
import { scaleTopLeafCombinedScore } from './scalePrediction';
import type { NativeFrameOptions } from './specs/NativeFrameOptions';
import type { NativePrediction } from './specs/NativePrediction';
import type { NativeResult } from './specs/NativeResult';
import type { Options } from './specs/Options';
import type { Result } from './specs/Result';

/**
 * A native result with options, timestamp and complete predictions, as kept
 * between frames. Scores are still unscaled.
 */
export interface StoredResult extends Omit<Result, 'predictions'> {
  /**
   * The whole best branch, from Life to the leaf.
   */
  predictions: NativePrediction[];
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
    (a.negativeFilter ?? false) === (b.negativeFilter ?? false)
  );
}

/**
 * What the stored results are compared by: the score of the leaf the best branch
 * ends at, also when it is too low for the leaf to be returned. Otherwise a frame
 * with only a kingdom would beat one with a species.
 */
function leafScore(result: StoredResult): number {
  'worklet';
  return result.predictions[result.predictions.length - 1]?.score ?? 0;
}

/**
 * The best of the stored results, which are ordered from old to new. A result
 * counts less for every newer one, and the newer of two equal ones wins. Without
 * or with only one stored result that is the current one.
 */
function selectBestResult(
  storedResults: StoredResult[],
  current: StoredResult,
  maxNumStoredResults: number,
): StoredResult {
  'worklet';
  if (maxNumStoredResults <= 1) {
    return current;
  }
  let best = current;
  let bestScore = leafScore(current);
  const penaltyIncrement = 0.5 / (maxNumStoredResults - 1);
  for (let i = storedResults.length - 1; i >= 0; i--) {
    const candidate = storedResults[i];
    if (!candidate) {
      break;
    }
    const penalty = 1 - penaltyIncrement * (storedResults.length - 1 - i);
    const candidateScore = leafScore(candidate) * penalty;
    if (candidateScore > bestScore) {
      best = candidate;
      bestScore = candidateScore;
    }
  }
  return best;
}

/**
 * Stores the native result of a frame and returns the best of the stored
 * results, with only the top ranks above the confidence threshold and with
 * scaled scores.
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

  const maxNumStoredResults = options.numStoredResults ?? 5;
  let storedResults: StoredResult[];
  // Locked from the read to the write: a resetStoredResults on the JS thread in
  // between would be overwritten. Not setBlocking with a function, which stays
  // locked when something throws.
  stored.lock();
  try {
    // Store the result, and forget those with another filter
    storedResults = stored
      .getBlocking()
      .filter((storedResult) => hasSameFilter(storedResult.options, options));
    storedResults.push(result);
    while (storedResults.length > maxNumStoredResults) {
      storedResults.shift();
    }
    stored.setBlocking(storedResults);
  } finally {
    stored.unlock();
  }

  const best = selectBestResult(storedResults, result, maxNumStoredResults);
  return {
    options: best.options,
    timestamp: best.timestamp,
    timeElapsed: best.timeElapsed,
    predictions: formatBestBranch(best.predictions),
    topLeafCombinedScore: scaleTopLeafCombinedScore(best.topLeafCombinedScore),
  };
}
