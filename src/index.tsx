import { NitroModules } from 'react-native-nitro-modules';
import type { AnyMap } from 'react-native-nitro-modules';
import type { Frame } from 'react-native-vision-camera';
import { createSynchronizable } from 'react-native-worklets';

import { scalePrediction, scaleTopLeafCombinedScore } from './scalePrediction';
import type { Options } from './specs/Options';
import type { Prediction } from './specs/Prediction';
import { RANK } from './specs/Rank';
import type { Result } from './specs/Result';
import type { VisionCameraPluginInatVision } from './specs/VisionCameraPluginInatVision.nitro';
import { optionsAreValidForFrame } from './validation';

export {
  commonAncestorFromAggregatedScores,
  commonAncestorFromPredictions,
  limitLeafPredictionsThatIncludeHumans,
} from './commonAncestor';
export { getCellLocation } from './getCellLocation';
export { getPredictionsForImage } from './getPredictionsForImage';
export { getPredictionsForLocation } from './getPredictionsForLocation';
export { addLogListener, removeLogListener } from './logListener';
export { scalePrediction } from './scalePrediction';
export type { CameraLogEvent } from './specs/CameraLogEvent';
export { COMMON_ANCESTOR_RANK_TYPE } from './specs/CommonAncestorRankType';
export type { Location } from './specs/Location';
export { MODE } from './specs/Mode';
export type { Prediction } from './specs/Prediction';
export type { Result } from './specs/Result';
export type { ResultForImage } from './specs/ResultForImage';

const state = {
  storedResults: createSynchronizable<Result[]>([]),
};

const mapLevelToRank = {
  100: RANK.stateofmatter,
  70: RANK.kingdom,
  67: RANK.subkingdom,
  60: RANK.phylum,
  57: RANK.subphylum,
  53: RANK.superclass,
  50: RANK.class,
  47: RANK.subclass,
  45: RANK.infraclass,
  43: RANK.superorder,
  40: RANK.order,
  37: RANK.suborder,
  35: RANK.infraorder,
  34.5: RANK.parvorder,
  34: RANK.zoosection,
  33.5: RANK.zoosubsection,
  33: RANK.superfamily,
  32: RANK.epifamily,
  30: RANK.family,
  27: RANK.subfamily,
  26: RANK.supertribe,
  25: RANK.tribe,
  24: RANK.subtribe,
  20: RANK.genus,
  15: RANK.subgenus,
  13: RANK.section,
  12: RANK.subsection,
  10: RANK.species,
  5: RANK.subspecies,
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

function handleResult(result: any, options: Options): Result {
  'worklet';

  // Add the options to the result
  result.options = options;
  // Add timestamp to the result
  result.timestamp = new Date().getTime();
  // Add the rank to the predictions if not present
  result.predictions = result.predictions.map((prediction: Prediction) => {
    // If there is ancestor_ids set, i.e. currently Android only use it
    let ancestorIds = prediction.ancestor_ids;
    // If not, get the ancestor ids for this prediction
    if (!ancestorIds) {
      ancestorIds = result.predictions
        // Filter to all predictions with higher rank level
        .filter((p: Prediction) => p.rank_level > prediction.rank_level)
        // Map their taxon_id
        .map((p: Prediction) => Number(p.taxon_id));
    }
    return {
      ...prediction,
      rank: prediction.rank
        ? prediction.rank
        : mapLevelToRank[prediction.rank_level],
      ancestor_ids: ancestorIds,
    };
  });

  // Store the result to module-wide state
  const storedResults = state.storedResults.getBlocking().slice();
  storedResults.push(result);
  const maxNumStoredResults = options.numStoredResults ?? 5;
  while (storedResults.length > maxNumStoredResults) {
    storedResults.shift();
  }
  state.storedResults.setBlocking(storedResults);

  let current: Result = result;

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
  const result = plugin.call(frame, options as unknown as AnyMap);
  const handledResult: Result = handleResult(result, options);
  return handledResult;
}
