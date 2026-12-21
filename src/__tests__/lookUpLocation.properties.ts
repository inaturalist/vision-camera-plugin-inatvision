import * as fc from 'fast-check';
import { cellToLatLng, greatCircleDistance, latLngToCell } from 'h3-js';

import { lookUpLocation } from '../lookUpLocation';
import { uniform } from './helpers/arbitraries';

// fc.assert returns a promise: return it from the test, or failures are lost.

const location = () =>
  fc.record({
    latitude: fc.oneof(
      uniform(-90, 90),
      fc.double({ min: -90, max: 90, noNaN: true }),
    ),
    longitude: fc.oneof(
      uniform(-180, 180),
      fc.double({ min: -180, max: 180, noNaN: true }),
    ),
  });

// What lookUpLocation returns for cells missing from the elevation table
const NO_ELEVATION = -32768;

describe('lookUpLocation', () => {
  it('returns finite coordinates on the globe and an elevation', () =>
    fc.assert(
      fc.property(location(), (given) => {
        const { latitude, longitude, elevation } = lookUpLocation(given);

        expect(Math.abs(latitude)).toBeLessThanOrEqual(90);
        expect(Math.abs(longitude)).toBeLessThanOrEqual(180);
        // Cells without land have NO_ELEVATION. Cells that are partly sea have
        // values between that and sea level in the elevation table.
        expect(elevation).toBeGreaterThanOrEqual(NO_ELEVATION);
        expect(elevation).toBeLessThan(9000);
      }),
    ));

  it('returns the centroid of the resolution 4 cell of the location', () =>
    fc.assert(
      fc.property(location(), (given) => {
        const { latitude, longitude } = lookUpLocation(given);

        expect([latitude, longitude]).toEqual(
          cellToLatLng(latLngToCell(given.latitude, given.longitude, 4)),
        );
      }),
    ));

  it('returns a point at most a cell radius away', () =>
    fc.assert(
      fc.property(location(), (given) => {
        const { latitude, longitude } = lookUpLocation(given);

        // Resolution 4 cells have edges of about 22 km on average
        expect(
          greatCircleDistance(
            [given.latitude, given.longitude],
            [latitude, longitude],
            'km',
          ),
        ).toBeLessThan(40);
      }),
    ));

  it('returns the same result when given its own result', () =>
    fc.assert(
      fc.property(location(), (given) => {
        const result = lookUpLocation(given);

        expect(lookUpLocation(result)).toEqual(result);
      }),
    ));

  it('does not change the location it is given', () =>
    fc.assert(
      fc.property(location(), (given) => {
        const before = { ...given };
        lookUpLocation(given);
        expect(given).toEqual(before);
      }),
    ));
});
