import * as fc from 'fast-check';

import { limitLeafPredictionsThatIncludeHumans } from '../index';
import {
  HUMAN_TAXON_ID,
  nativePrediction,
  taxonId,
} from './helpers/arbitraries';

// fc.assert returns a promise: return it from the test, or failures are lost.

const isHuman = (p: { taxon_id: number }) => p.taxon_id === HUMAN_TAXON_ID;

const otherTaxon = () =>
  nativePrediction({
    taxon_id: taxonId().filter((id) => id !== HUMAN_TAXON_ID),
  });
const human = () => nativePrediction({ taxon_id: fc.constant(HUMAN_TAXON_ID) });
// Humans turn up in roughly every other list
const leaves = () =>
  fc.array(fc.oneof({ weight: 5, arbitrary: otherTaxon() }, human()), {
    maxLength: 12,
  });

// A human first, with a second score between a third of and three times its
// own, so that both sides of the 1.5 margin are covered
const humanFirst = () =>
  fc
    .tuple(
      human(),
      otherTaxon(),
      fc.double({ min: 1 / 3, max: 3, noNaN: true }),
      fc.array(otherTaxon(), { maxLength: 5 }),
    )
    .map(([first, second, ratio, rest]) => [
      first,
      { ...second, score: first.score / ratio },
      ...rest,
    ]);

describe('limitLeafPredictionsThatIncludeHumans', () => {
  it('returns the given list when it has no human', () =>
    fc.assert(
      fc.property(fc.array(otherTaxon(), { maxLength: 12 }), (predictions) => {
        expect(limitLeafPredictionsThatIncludeHumans(predictions)).toBe(
          predictions,
        );
      }),
    ));

  it('returns the given list when it has a single prediction', () =>
    fc.assert(
      fc.property(fc.oneof(otherTaxon(), human()), (prediction) => {
        const predictions = [prediction];
        expect(limitLeafPredictionsThatIncludeHumans(predictions)).toBe(
          predictions,
        );
      }),
    ));

  it('returns nothing or only the human when a human is among several', () =>
    fc.assert(
      fc.property(
        leaves().filter((l) => l.length > 1 && l.some(isHuman)),
        (predictions) => {
          const limited = limitLeafPredictionsThatIncludeHumans(predictions);
          expect(limited.length).toBeLessThanOrEqual(1);
          expect(limited.every(isHuman)).toBe(true);
        },
      ),
    ));

  it('keeps the human only when it is first and scores more than 1.5 times the second', () =>
    fc.assert(
      fc.property(
        fc.oneof(
          humanFirst(),
          leaves().filter((l) => l.length > 1 && l.some(isHuman)),
        ),
        (predictions) => {
          const [first, second] = predictions;
          const humanWins =
            first !== undefined &&
            second !== undefined &&
            isHuman(first) &&
            first.score / second.score > 1.5;
          expect(limitLeafPredictionsThatIncludeHumans(predictions)).toEqual(
            humanWins ? [first] : [],
          );
        },
      ),
    ));

  it('does not change the list it is given', () =>
    fc.assert(
      fc.property(leaves(), (predictions) => {
        const before = [...predictions];
        limitLeafPredictionsThatIncludeHumans(predictions);
        expect(predictions).toEqual(before);
      }),
    ));
});
