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
  geo_score?: number;
  geo_threshold?: number;
  leaf_id?: number;
  ancestor_ids: number[];
  rank?: string;
}
