import {
  commonAncestorFromPredictions,
  limitLeafPredictionsThatIncludeHumans,
} from './commonAncestor';
import { lookUpLocation } from './lookUpLocation';
import { VisionCameraPluginInatVision } from './nativeModule';
import { scalePrediction, scaleTopLeafCombinedScore } from './scalePrediction';
import { MODE } from './specs/Mode';
import type { NativePrediction } from './specs/NativePrediction';
import type { OptionsForImage } from './specs/OptionsForImage';
import type { Prediction } from './specs/Prediction';
import type { ResultForImage } from './specs/ResultForImage';
import { optionsAreValidForImage } from './validation';

/**
 * What the native side resolves `getPredictionsForImage` with: all predictions
 * (leaves and ancestors) above the cutoff, unscaled.
 */
interface NativeResultForImage {
  options: OptionsForImage;
  predictions: NativePrediction[];
  timeElapsed?: number;
  topLeafCombinedScore?: number;
}

/**
 * Function to call the computer vision model with a image from disk
 */
export function getPredictionsForImage(
  options: OptionsForImage,
): Promise<ResultForImage> {
  optionsAreValidForImage(options);
  const newOptions = {
    ...options,
  };
  if (options.useGeomodel && options.location) {
    const locationLookup = lookUpLocation(options.location);
    newOptions.location = locationLookup;
  }
  return VisionCameraPluginInatVision.getPredictionsForImage(newOptions).then(
    (result: NativeResultForImage): ResultForImage => {
      if (newOptions?.mode === MODE.COMMON_ANCESTOR) {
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
          newOptions.commonAncestorRankType,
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
        .map((prediction) => scalePrediction(prediction))
        .filter(
          (prediction) =>
            prediction.score > (newOptions.confidenceThreshold || 70),
        );

      return {
        ...result,
        predictions,
        topLeafCombinedScore: scaleTopLeafCombinedScore(
          result.topLeafCombinedScore,
        ),
      };
    },
  );
}
