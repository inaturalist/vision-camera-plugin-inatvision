import * as fc from 'fast-check';

import { scalePrediction } from '../index';
import type { Prediction } from '../index';
import { nativePrediction } from './helpers/arbitraries';

// fc.assert returns a promise: return it from the test, or failures are lost.

describe('scalePrediction', () => {
  it('does not change the prediction it is given', () =>
    fc.assert(
      fc.property(nativePrediction(), (prediction) => {
        const before = {
          ...prediction,
          ancestor_ids: [...prediction.ancestor_ids],
        };
        scalePrediction(prediction);
        expect(prediction).toEqual(before);
      }),
    ));

  it('multiplies every score by 100 and leaves the other fields alone', () =>
    fc.assert(
      fc.property(nativePrediction(), (prediction) => {
        const expected: Prediction = {
          ...prediction,
          score: prediction.score * 100,
          combined_score: prediction.score * 100,
          vision_score: prediction.vision_score * 100,
          geo_score:
            prediction.geo_score === null ? null : prediction.geo_score * 100,
        };
        if (prediction.geo_threshold !== undefined) {
          expected.geo_threshold = prediction.geo_threshold * 100;
        }
        expect(scalePrediction(prediction)).toEqual(expected);
      }),
    ));

  it('adds no keys besides combined_score', () =>
    fc.assert(
      fc.property(nativePrediction(), (prediction) => {
        expect(Object.keys(scalePrediction(prediction)).sort()).toEqual(
          [...Object.keys(prediction), 'combined_score'].sort(),
        );
      }),
    ));
});
