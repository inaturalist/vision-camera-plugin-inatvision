import * as fc from 'fast-check';

import { getPredictionsForLocation } from '../index';
import type { Options, OptionsForImage } from '../index';
import {
  locationIsValid,
  optionsAreValidForFrame,
  optionsAreValidForImage,
} from '../validation';
import { uniform } from './helpers/arbitraries';

// fc.assert returns a promise: return it from the test, or failures are lost.

const baseOptions = {
  version: '2.30',
  modelPath: '/model',
  taxonomyPath: '/taxonomy',
} as const;
const imageOptions = { ...baseOptions, uri: '/image' };

// Numbers from min to max: evenly spread ones, and unusual doubles
const within = (min: number, max: number) =>
  fc.oneof(uniform(min, max), fc.double({ min, max, noNaN: true }));

// Numbers below min or above max, including the infinities. NaN is left out.
const outside = (min: number, max: number) =>
  fc
    .oneof(
      uniform(min - 1000, min),
      uniform(max, max + 1000),
      fc.double({ max: min, noNaN: true }),
      fc.double({ min: max, noNaN: true }),
    )
    .filter((value) => value < min || value > max);

const validLocation = () =>
  fc.record(
    {
      latitude: within(-90, 90),
      longitude: within(-180, 180),
      elevation: uniform(-500, 9000),
    },
    { requiredKeys: ['latitude', 'longitude'] },
  );

// Options that TypeScript rejects reach validation from JavaScript callers
const asFrameOptions = (options: object) => options as Options;
const asImageOptions = (options: object) => options as OptionsForImage;

describe('option validation', () => {
  it('accepts every option within its range', () =>
    fc.assert(
      fc.property(
        fc.record(
          {
            version: fc.constantFrom('2.30', 'small_2'),
            confidenceThreshold: within(0, 100),
            cropRatio: within(0, 1),
            taxonomyRollupCutoff: within(0, 1),
            numStoredResults: fc.integer({ min: 0, max: 10 }),
          },
          { requiredKeys: ['version'] },
        ),
        fc.option(validLocation(), { nil: undefined }),
        (options, location) => {
          const geomodelOptions = location
            ? { useGeomodel: true, geomodelPath: '/geomodel', location }
            : {};
          expect(
            optionsAreValidForFrame(
              asFrameOptions({
                ...baseOptions,
                ...options,
                ...geomodelOptions,
              }),
            ),
          ).toBe(true);
          expect(
            optionsAreValidForImage(
              asImageOptions({
                ...imageOptions,
                ...options,
                ...geomodelOptions,
              }),
            ),
          ).toBe(true);
        },
      ),
    ));

  it('rejects every version that is not supported', () =>
    fc.assert(
      fc.property(
        fc.string().filter((v) => v !== '2.30' && v !== 'small_2'),
        (version) => {
          const message = 'This model version is not supported.';
          expect(() =>
            optionsAreValidForFrame(
              asFrameOptions({ ...baseOptions, version }),
            ),
          ).toThrow(message);
          expect(() =>
            optionsAreValidForImage(
              asImageOptions({ ...imageOptions, version }),
            ),
          ).toThrow(message);
        },
      ),
    ));

  it('rejects every confidenceThreshold outside 0 to 100', () =>
    fc.assert(
      fc.property(outside(0, 100), (confidenceThreshold) => {
        const message =
          'confidenceThreshold must be a number between 0 and 100.';
        expect(() =>
          optionsAreValidForFrame({ ...baseOptions, confidenceThreshold }),
        ).toThrow(message);
        expect(() =>
          optionsAreValidForImage({ ...imageOptions, confidenceThreshold }),
        ).toThrow(message);
      }),
    ));

  it('rejects every cropRatio outside 0 to 1', () =>
    fc.assert(
      fc.property(outside(0, 1), (cropRatio) => {
        const message = 'cropRatio must be a number between 0 and 1.';
        expect(() =>
          optionsAreValidForFrame({ ...baseOptions, cropRatio }),
        ).toThrow(message);
        expect(() =>
          optionsAreValidForImage({ ...imageOptions, cropRatio }),
        ).toThrow(message);
      }),
    ));

  it('rejects every taxonomyRollupCutoff outside 0 to 1', () =>
    fc.assert(
      fc.property(outside(0, 1), (taxonomyRollupCutoff) => {
        expect(() =>
          optionsAreValidForFrame({ ...baseOptions, taxonomyRollupCutoff }),
        ).toThrow('taxonomyRollupCutoff must be a number between 0 and 1.');
      }),
    ));

  it('rejects a numeric option that is not a number', () =>
    fc.assert(
      fc.property(
        fc.constantFrom(
          'confidenceThreshold',
          'cropRatio',
          'taxonomyRollupCutoff',
        ),
        fc.oneof(
          fc.constantFrom(Number.NaN, '0.5', '', true, false),
          fc.string(),
        ),
        (key, value) => {
          expect(() =>
            optionsAreValidForFrame(
              asFrameOptions({ ...baseOptions, [key]: value }),
            ),
          ).toThrow(`${key} must be a number between`);
          if (key !== 'taxonomyRollupCutoff') {
            expect(() =>
              optionsAreValidForImage(
                asImageOptions({ ...imageOptions, [key]: value }),
              ),
            ).toThrow(`${key} must be a number between`);
          }
        },
      ),
    ));

  it('accepts numeric options that are null or undefined', () =>
    fc.assert(
      fc.property(fc.constantFrom(undefined, null), (value) => {
        expect(
          optionsAreValidForFrame(
            asFrameOptions({
              ...baseOptions,
              confidenceThreshold: value,
              cropRatio: value,
              taxonomyRollupCutoff: value,
              numStoredResults: value,
            }),
          ),
        ).toBe(true);
      }),
    ));

  it('rejects every numStoredResults that is not a non-negative integer', () =>
    fc.assert(
      fc.property(
        fc.oneof(
          fc.integer({ max: -1 }),
          // Not an integer
          fc.integer({ min: 0, max: 100 }).map((n) => n + 0.5),
          fc.constantFrom(Number.NaN, Infinity, -Infinity, '3', true),
        ),
        (numStoredResults) => {
          expect(() =>
            optionsAreValidForFrame(
              asFrameOptions({ ...baseOptions, numStoredResults }),
            ),
          ).toThrow('numStoredResults must be a non-negative integer.');
        },
      ),
    ));

  it('rejects useGeomodel without a location', () =>
    fc.assert(
      fc.property(fc.constantFrom(undefined, null), (location) => {
        const options = { useGeomodel: true, geomodelPath: '/g', location };
        const message = 'location must be set when useGeomodel is true.';
        expect(() =>
          optionsAreValidForFrame(
            asFrameOptions({ ...baseOptions, ...options }),
          ),
        ).toThrow(message);
        expect(() =>
          optionsAreValidForImage(
            asImageOptions({ ...imageOptions, ...options }),
          ),
        ).toThrow(message);
      }),
    ));

  it('rejects a location whose latitude or longitude is not a number', () =>
    fc.assert(
      fc.property(
        validLocation(),
        fc.constantFrom('latitude', 'longitude'),
        fc.oneof(
          fc.constantFrom(Number.NaN, undefined, null),
          fc.string(),
          fc.boolean(),
        ),
        (location, key, value) => {
          const invalid = { ...location, [key]: value };
          const message = 'location must have latitude and longitude set.';

          expect(() => locationIsValid(invalid as typeof location)).toThrow(
            message,
          );
          expect(() =>
            optionsAreValidForFrame(
              asFrameOptions({
                ...baseOptions,
                useGeomodel: true,
                geomodelPath: '/g',
                location: invalid,
              }),
            ),
          ).toThrow(message);
        },
      ),
    ));

  it('rejects a location off the globe', () =>
    fc.assert(
      fc.property(
        validLocation(),
        fc.oneof(
          fc.record({ latitude: outside(-90, 90) }),
          fc.record({ longitude: outside(-180, 180) }),
        ),
        (location, offTheGlobe) => {
          const invalid = { ...location, ...offTheGlobe };
          const message =
            'location must have a latitude between -90 and 90 and a longitude between -180 and 180.';

          expect(() => locationIsValid(invalid)).toThrow(message);
          expect(() =>
            optionsAreValidForFrame({
              ...baseOptions,
              useGeomodel: true,
              geomodelPath: '/g',
              location: invalid,
            }),
          ).toThrow(message);
          expect(() =>
            getPredictionsForLocation({
              taxonomyPath: '/taxonomy',
              geomodelPath: '/g',
              location: invalid,
            }),
          ).toThrow(message);
        },
      ),
    ));

  it('accepts every location on the globe', () =>
    fc.assert(
      fc.property(validLocation(), (location) => {
        expect(locationIsValid(location)).toBe(true);
      }),
    ));

  it('does not look at the location when useGeomodel is off', () =>
    fc.assert(
      fc.property(
        fc.constantFrom(undefined, false),
        fc.anything(),
        (useGeomodel, location) => {
          expect(
            optionsAreValidForFrame(
              asFrameOptions({ ...baseOptions, useGeomodel, location }),
            ),
          ).toBe(true);
        },
      ),
    ));
});
