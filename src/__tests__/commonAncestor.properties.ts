import * as fc from 'fast-check';

import {
  COMMON_ANCESTOR_RANK_TYPE,
  commonAncestorFromAggregatedScores,
  commonAncestorFromPredictions,
} from '../index';
import type { NativePrediction } from '../index';
import { nativePrediction, score } from './helpers/arbitraries';

// fc.assert returns a promise: return it from the test, or failures are lost.

const SCORE_THRESHOLD = 0.78;

const rankType = () =>
  fc.constantFrom(
    undefined,
    COMMON_ANCESTOR_RANK_TYPE.MAJOR,
    COMMON_ANCESTOR_RANK_TYPE.UNRESTRICTED,
  );

const isExpectedNearby = (p: NativePrediction) =>
  !!p.geo_score && !!p.geo_threshold && p.geo_score >= p.geo_threshold;

const hasAllowedRank = (
  p: NativePrediction,
  type: COMMON_ANCESTOR_RANK_TYPE | undefined,
) => {
  if (p.rank_level < 20) {
    return false;
  }
  if (type === COMMON_ANCESTOR_RANK_TYPE.MAJOR) {
    return p.rank_level % 10 === 0;
  }
  return type === COMMON_ANCESTOR_RANK_TYPE.UNRESTRICTED || p.rank_level <= 33;
};

describe('commonAncestorFromAggregatedScores', () => {
  // Half of the scores are above the threshold
  const predictions = () =>
    fc.array(
      nativePrediction({
        score: fc.oneof(
          score(),
          fc.double({ min: SCORE_THRESHOLD, max: 1, noNaN: true }),
        ),
      }),
      { maxLength: 12 },
    );

  it('returns nothing or one of the given predictions', () =>
    fc.assert(
      fc.property(predictions(), rankType(), (given, type) => {
        const ancestor = commonAncestorFromAggregatedScores(given, type);
        if (ancestor !== undefined) {
          expect(given).toContain(ancestor);
        }
      }),
    ));

  it('returns a prediction above the score threshold with an allowed rank', () =>
    fc.assert(
      fc.property(predictions(), rankType(), (given, type) => {
        const ancestor = commonAncestorFromAggregatedScores(given, type);
        if (ancestor !== undefined) {
          expect(ancestor.score).toBeGreaterThan(SCORE_THRESHOLD);
          expect(hasAllowedRank(ancestor, type)).toBe(true);
        }
      }),
    ));

  it('returns a taxon expected nearby when any prediction is expected nearby', () =>
    fc.assert(
      fc.property(predictions(), rankType(), (given, type) => {
        const ancestor = commonAncestorFromAggregatedScores(given, type);
        if (ancestor !== undefined && given.some(isExpectedNearby)) {
          expect(isExpectedNearby(ancestor)).toBe(true);
        }
      }),
    ));

  it('returns the candidate with the lowest rank level', () =>
    fc.assert(
      fc.property(predictions(), rankType(), (given, type) => {
        const onlyNearby = given.some(isExpectedNearby);
        const candidates = given.filter(
          (p) =>
            p.score > SCORE_THRESHOLD &&
            hasAllowedRank(p, type) &&
            (!onlyNearby || isExpectedNearby(p)),
        );
        const ancestor = commonAncestorFromAggregatedScores(given, type);
        if (candidates.length === 0) {
          expect(ancestor).toBeUndefined();
        } else {
          expect(ancestor?.rank_level).toBe(
            Math.min(...candidates.map((p) => p.rank_level)),
          );
        }
      }),
    ));
});

describe('commonAncestorFromPredictions', () => {
  const FAMILY_ID = 1;
  const leafScore = () => fc.double({ min: 0.001, max: 1, noNaN: true });

  // One family with one to three genera, each with one to four leaves
  const taxonomy = () =>
    fc
      .array(fc.array(leafScore(), { minLength: 1, maxLength: 4 }), {
        minLength: 1,
        maxLength: 3,
      })
      .map((genera) => {
        const base = { vision_score: 0, geo_score: null };
        const family: NativePrediction = {
          ...base,
          name: 'family',
          rank_level: 30,
          score: 0,
          taxon_id: FAMILY_ID,
          ancestor_ids: [],
        };
        const genusPredictions: NativePrediction[] = [];
        const leaves: NativePrediction[] = [];
        genera.forEach((leafScores, genusIndex) => {
          const genusId = 10 + genusIndex;
          genusPredictions.push({
            ...base,
            name: `genus ${genusIndex}`,
            rank_level: 20,
            score: 0,
            taxon_id: genusId,
            ancestor_ids: [FAMILY_ID],
          });
          leafScores.forEach((leafScoreValue, leafIndex) => {
            leaves.push({
              ...base,
              name: `leaf ${genusIndex}.${leafIndex}`,
              rank_level: 10,
              score: leafScoreValue,
              taxon_id: 100 + genusIndex * 10 + leafIndex,
              leaf_id: leaves.length,
              ancestor_ids: [FAMILY_ID, genusId],
            });
          });
        });
        leaves.sort((a, b) => b.score - a.score);
        return {
          predictions: [family, ...genusPredictions, ...leaves],
          leaves,
        };
      });

  // The share of each genus among the leaves that pass the 1 % cutoff
  const genusShares = (leaves: NativePrediction[]) => {
    const cutoff = (leaves[0]?.score ?? 0) * 0.01;
    const kept = leaves.filter((leaf) => leaf.score >= cutoff);
    const total = kept.reduce((sum, leaf) => sum + leaf.score, 0);
    const shares = new Map<number, number>();
    kept.forEach((leaf) => {
      const genusId = leaf.ancestor_ids[1] ?? -1;
      shares.set(genusId, (shares.get(genusId) ?? 0) + leaf.score / total);
    });
    return shares;
  };

  it('returns the genus that holds more than the threshold of the score, else the family', () =>
    fc.assert(
      fc.property(taxonomy(), ({ predictions, leaves }) => {
        const shares = genusShares(leaves);
        // Sums in a different order can land on the other side of the threshold
        fc.pre(
          [...shares.values()].every(
            (share) => Math.abs(share - SCORE_THRESHOLD) > 1e-9,
          ),
        );
        const dominantGenus = [...shares].find(
          ([, share]) => share > SCORE_THRESHOLD,
        );

        const ancestor = commonAncestorFromPredictions(
          predictions,
          leaves,
          undefined,
        );

        expect(ancestor?.taxon_id).toBe(dominantGenus?.[0] ?? FAMILY_ID);
        expect(ancestor?.score).toBeCloseTo(dominantGenus?.[1] ?? 1, 9);
      }),
    ));

  it('ignores ancestors that are not among the predictions', () =>
    fc.assert(
      fc.property(taxonomy(), ({ predictions, leaves }) => {
        const withUnknownAncestor = (p: NativePrediction) =>
          p.rank_level === 10
            ? { ...p, ancestor_ids: [999, ...p.ancestor_ids] }
            : p;

        expect(
          commonAncestorFromPredictions(
            predictions.map(withUnknownAncestor),
            leaves.map(withUnknownAncestor),
            undefined,
          ),
        ).toEqual(
          commonAncestorFromPredictions(predictions, leaves, undefined),
        );
      }),
    ));

  it('does not depend on the scale of the leaf scores', () =>
    fc.assert(
      fc.property(
        taxonomy(),
        // Powers of two scale a double without rounding
        fc.constantFrom(0.25, 0.5, 2, 4),
        ({ predictions, leaves }, factor) => {
          const scaled = (p: NativePrediction) =>
            p.rank_level === 10 ? { ...p, score: p.score * factor } : p;

          expect(
            commonAncestorFromPredictions(
              predictions.map(scaled),
              leaves.map(scaled),
              undefined,
            ),
          ).toEqual(
            commonAncestorFromPredictions(predictions, leaves, undefined),
          );
        },
      ),
    ));

  it('does not change the predictions it is given', () =>
    fc.assert(
      fc.property(taxonomy(), ({ predictions, leaves }) => {
        const before = JSON.stringify([predictions, leaves]);
        commonAncestorFromPredictions(predictions, leaves, undefined);
        expect(JSON.stringify([predictions, leaves])).toBe(before);
      }),
    ));
});
