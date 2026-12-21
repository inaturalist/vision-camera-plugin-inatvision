import type { RANK, RANK_LEVEL } from './Rank';

/**
 * A prediction as the native side returns it. Scores are fractions of 1.
 */
export interface NativePrediction {
  name: string;
  rank_level: RANK_LEVEL;
  score: number;
  vision_score: number;
  /**
   * `null` only when no geomodel was used.
   */
  geo_score: number | null;
  // Only present if taxonomy files have geo_thresholds
  geo_threshold?: number;
  taxon_id: number;
  ancestor_ids: number[];
  /**
   * The name of the `rank_level`. Left out for a rank level that is not in the
   * iNaturalist taxonomy.
   */
  rank?: RANK;
  // Only present in leaf predictions
  leaf_id?: number;
}
