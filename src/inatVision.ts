import { NitroModules } from 'react-native-nitro-modules';
import type { AnyMap } from 'react-native-nitro-modules';
import type { Frame } from 'react-native-vision-camera';
import { createSynchronizable } from 'react-native-worklets';

import { scalePrediction, scaleTopLeafCombinedScore } from './scalePrediction';
import type { NativePrediction } from './specs/NativePrediction';
import type { Options } from './specs/Options';
import { mapLevelToRank } from './specs/Rank';
import type { Result } from './specs/Result';
import type { VisionCameraPluginInatVision } from './specs/VisionCameraPluginInatVision.nitro';
import { optionsAreValidForFrame } from './validation';

/**
 * What the native frame processor returns. Scores are unscaled.
 */
interface NativeResult {
  predictions: (Omit<NativePrediction, 'ancestor_ids'> & {
    ancestor_ids?: number[];
  })[];
  timeElapsed?: number;
  topLeafCombinedScore?: number;
}

/**
 * A native result with options, timestamp and complete predictions, as kept
 * between frames. Scores are still unscaled.
 */
interface StoredResult extends Omit<Result, 'predictions'> {
  predictions: NativePrediction[];
}

const state = {
  storedResults: createSynchronizable<StoredResult[]>([]),
};

const plugin = NitroModules.createHybridObject<VisionCameraPluginInatVision>(
  'VisionCameraPluginInatVision',
);

/**
 *  Reset the stored results to an empty array
 */
export function resetStoredResults(): void {
  state.storedResults.setBlocking([]);
}

function handleResult(nativeResult: NativeResult, options: Options): Result {
  'worklet';

  const result: StoredResult = {
    ...nativeResult,
    // Add the options to the result
    options,
    // Add timestamp to the result
    timestamp: new Date().getTime(),
    // Add the rank to the predictions if not present
    predictions: nativeResult.predictions.map((prediction) => {
      // If there is ancestor_ids set, i.e. currently Android only use it
      let ancestorIds = prediction.ancestor_ids;
      // If not, get the ancestor ids for this prediction
      if (!ancestorIds) {
        ancestorIds = nativeResult.predictions
          // Filter to all predictions with higher rank level
          .filter((p) => p.rank_level > prediction.rank_level)
          // Map their taxon_id
          .map((p) => Number(p.taxon_id));
      }
      return {
        ...prediction,
        rank: prediction.rank
          ? prediction.rank
          : mapLevelToRank[prediction.rank_level],
        ancestor_ids: ancestorIds,
      };
    }),
  };

  // Store the result to module-wide state
  const storedResults = state.storedResults.getBlocking().slice();
  storedResults.push(result);
  const maxNumStoredResults = options.numStoredResults ?? 5;
  while (storedResults.length > maxNumStoredResults) {
    storedResults.shift();
  }
  state.storedResults.setBlocking(storedResults);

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

/**
 * Function to call the computer vision model with a frame from the camera.
 *
 * When `useGeomodel` is enabled, `options.location` must include `elevation`.
 * The frame worklet cannot run `lookUpLocation` (it loads a large JSON file),
 * so compute the cell centroid and elevation with `getCellLocation` on the JS
 * thread and pass the result as `options.location`.
 *
 * @param frame The frame to predict on.
 * @param options The options for the prediction.
 */
export function inatVision(frame: Frame, options: Options): Result {
  'worklet';
  if (plugin === undefined) {
    throw new Error("Couldn't find the 'inatVision' plugin.");
  }
  optionsAreValidForFrame(options);
  // The Nitro spec passes untyped maps in both directions
  const result = plugin.call(
    frame,
    options as unknown as AnyMap,
  ) as unknown as NativeResult;
  const handledResult: Result = handleResult(result, options);
  return handledResult;
}
