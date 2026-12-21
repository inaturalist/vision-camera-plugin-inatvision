import * as fc from 'fast-check';

import type { NativePrediction } from '../../specs/NativePrediction';
import { mapLevelToRank } from '../../specs/Rank';
import type { RANK_LEVEL } from '../../specs/Rank';

// Generators shared by the *.properties.ts tests.

export const HUMAN_TAXON_ID = 43584;

export const rankLevels = Object.keys(mapLevelToRank).map(
  Number,
) as RANK_LEVEL[];

/**
 * A score as the native side returns it, a fraction of 1.
 */
export function score(): fc.Arbitrary<number> {
  return fc.double({ min: 0, max: 1, noNaN: true });
}

export function taxonId(): fc.Arbitrary<number> {
  return fc.integer({ min: 1, max: 1_000_000 });
}

type NativePredictionArbitraries = {
  [K in keyof NativePrediction]-?: fc.Arbitrary<
    Exclude<NativePrediction[K], undefined>
  >;
};

/**
 * A prediction with unscaled scores. `geo_threshold`, `rank` and `leaf_id` are
 * sometimes absent, as from native.
 */
export function nativePrediction(
  overrides: Partial<NativePredictionArbitraries> = {},
): fc.Arbitrary<NativePrediction> {
  const rankLevel = fc.constantFrom(...rankLevels);
  return fc
    .record<Required<NativePrediction>>(
      {
        name: fc.string(),
        rank_level: rankLevel,
        score: score(),
        vision_score: score(),
        geo_score: fc.option(score(), { nil: null }),
        geo_threshold: score(),
        taxon_id: taxonId(),
        ancestor_ids: fc.array(taxonId(), { maxLength: 8 }),
        rank: rankLevel.map((level) => mapLevelToRank[level]),
        leaf_id: fc.nat(),
        ...overrides,
      },
      {
        requiredKeys: [
          'name',
          'rank_level',
          'score',
          'vision_score',
          'geo_score',
          'taxon_id',
          'ancestor_ids',
        ],
      },
    )
    .map((prediction): NativePrediction => prediction);
}
