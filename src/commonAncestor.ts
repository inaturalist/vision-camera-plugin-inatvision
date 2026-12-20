import { COMMON_ANCESTOR_RANK_TYPE } from './specs/CommonAncestorRankType';
import type { Prediction } from './specs/Prediction';

const HUMAN_TAXON_ID = 43584;
export function limitLeafPredictionsThatIncludeHumans(
  predictions: Prediction[],
): Prediction[] {
  // If only one prediction, return original array
  if (predictions.length === 1) {
    return predictions;
  }
  // Find human prediction
  const humanIndex = predictions.findIndex(
    (p) => p.taxon_id === HUMAN_TAXON_ID,
  );
  // If no humans, return original array
  // (also returns here if predictions is an empty array)
  if (humanIndex === -1) {
    return predictions;
  }

  // At this point there are multiple results and humans is one of them
  // If humans is first and has substantially higher score than next prediction
  // return only humans
  if (humanIndex === 0) {
    // TS complains about the object possibly being undefined, but we know it's not
    // @ts-ignore
    const humanPrediction: Prediction = predictions[0];
    const humanScore = humanPrediction.score;
    // TS complains about the object possibly being undefined, but we know it's not
    // @ts-ignore
    const nextScore = predictions[1].score;
    const humanScoreMargin = humanScore / nextScore;

    if (humanScoreMargin > 1.5) {
      return [humanPrediction];
    }
  }

  // Otherwise return empty array
  return [];
}

export function commonAncestorFromPredictions(
  predictions: Prediction[],
  top15Leaves: Prediction[],
  commonAncestorRankType: COMMON_ANCESTOR_RANK_TYPE | undefined,
): Prediction | undefined {
  // Get the top 15 leaf nodes with scores higher than top combined score * 0.01
  const topCombinedScore = top15Leaves[0]?.score || 0;
  const top15Cutoff = topCombinedScore * 0.01;
  // Filter out all leaf nodes with scores lower than top combined score * 0.01
  const top15FilteredLeaves = top15Leaves.filter((p) => p.score >= top15Cutoff);
  // Get quotient to normalize the top 15 scores
  const scoreSumOfTop15 = top15FilteredLeaves.reduce(
    (acc, p) => acc + p.score,
    0,
  );
  const parentIds = new Set();
  top15FilteredLeaves.forEach((p) => {
    p.ancestor_ids.forEach((id) => parentIds.add(id));
  });
  const top15Parents = predictions.filter((p) => parentIds.has(p.taxon_id));
  // Normalize the top 15 scores
  // max 15 (s > ts * 0.01), normalized, leafs
  const top15FilteredLeavesNormalized = top15FilteredLeaves.map((p) => ({
    ...p,
    score: p.score / scoreSumOfTop15,
  }));
  // Normalize the top 15's parents by reaggregating the scores of their children
  // Map to store newly aggregated scores of parent nodes
  const aggregatedScores: {
    [key: number]: number;
  } = {};
  top15Parents.map((p) => {
    aggregatedScores[p.taxon_id] = 0;
  });
  // Re-aggregate the sum of scores for non-leaf nodes by summing the scores of their children
  top15FilteredLeavesNormalized.forEach((leaf) => {
    leaf.ancestor_ids.forEach((ancestorId) => {
      // @ts-ignore
      aggregatedScores[ancestorId] = aggregatedScores[ancestorId] + leaf.score;
    });
  });
  const top15ParentsNormalized = top15Parents.map((p) => ({
    ...p,
    score: aggregatedScores[p.taxon_id] || 0,
  }));
  // max 15 (s > ts * 0.01), normalized, leafs + parents
  const normalizedTop15 = [
    ...top15FilteredLeavesNormalized,
    ...top15ParentsNormalized,
  ];
  return commonAncestorFromAggregatedScores(
    normalizedTop15,
    commonAncestorRankType,
  );
}

const commonAncestorScoreThreshold = 0.78;
const commonAncestorRankLevelMin = 20;
const commonAncestorRankLevelMax = 33;
export function commonAncestorFromAggregatedScores(
  predictions: Prediction[],
  commonAncestorRankType: COMMON_ANCESTOR_RANK_TYPE | undefined,
): Prediction | undefined {
  // As in the vision API:
  // # if using combined scores to aggregate, and there are taxa expected nearby,
  // # then add a query filter to only look at nearby taxa as common ancestor candidates
  const filterForNearby = predictions.some(
    (prediction) =>
      prediction.geo_score &&
      prediction.geo_threshold &&
      prediction.geo_score >= prediction.geo_threshold,
  );
  // Filter and sort candidates
  const commonAncestorCandidates = predictions
    .filter(
      (prediction) =>
        prediction.score > commonAncestorScoreThreshold &&
        prediction.rank_level >= commonAncestorRankLevelMin &&
        (commonAncestorRankType === COMMON_ANCESTOR_RANK_TYPE.MAJOR
          ? prediction.rank_level % 10 === 0
          : commonAncestorRankType !== COMMON_ANCESTOR_RANK_TYPE.UNRESTRICTED
            ? prediction.rank_level <= commonAncestorRankLevelMax
            : true) &&
        (!filterForNearby ||
          (prediction.geo_score &&
            prediction.geo_threshold &&
            prediction.geo_score >= prediction.geo_threshold)),
    )
    .sort((a, b) => a.rank_level - b.rank_level);
  const commonAncestor = commonAncestorCandidates[0];
  return commonAncestor;
}
