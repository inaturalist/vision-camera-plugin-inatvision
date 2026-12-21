import type { RANK, RANK_LEVEL } from './Rank';

/**
 * A prediction as the native side returns it. Scores are fractions of 1.
 */
export interface NativePrediction {
  name: string;
  rank_level: RANK_LEVEL; // Android has
  score: number;
  vision_score: number;
  geo_score: number | null;
  // Only present if taxonomy files have geo_thresholds
  geo_threshold?: number;
  taxon_id: number;
  ancestor_ids: number[];
  // TODO: this is only present in __inatVision iOS and Android, and getPredictionsForImage on Android
  rank?: RANK;
  // Only present in leaf predictions
  leaf_id?: number;
}
