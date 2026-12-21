/**
 * A prediction as it crosses from native to JavaScript. `NativePrediction` is
 * the same with narrower types.
 */
export interface NativeTaxonPrediction {
  taxon_id: number;
  name: string;
  rank_level: number;
  score: number;
  vision_score: number;
  /**
   * Only left out when no geomodel was used.
   */
  geo_score?: number;
  /**
   * Only for a taxonomy file with geo thresholds.
   */
  geo_threshold?: number;
  /**
   * Only for leaf taxa.
   */
  leaf_id?: number;
  ancestor_ids: number[];
}
