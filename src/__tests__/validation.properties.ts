import * as fc from 'fast-check';

import type { ModelOptions, Options, OptionsForImage } from '../index';
import {
  locationIsValid,
  modelOptionsAreValid,
  optionsAreValidForFrame,
  optionsAreValidForImage,
} from '../validation';
import { uniform } from './helpers/arbitraries';

// fc.assert returns a promise: return it from the test, or failures are lost.

const modelOptions = {
  version: '2.30',
  modelPath: '/model',
  taxonomyPath: '/taxonomy',
} as const;
const imageOptions = { uri: '/image' };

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
            confidenceThreshold: within(0, 100),
            cropRatio: within(0, 1).filter((ratio) => ratio > 0),
            taxonomyRollupCutoff: within(0, 1),
            numStoredResults: fc.integer({ min: 0, max: 10 }),
            filterByTaxonId: fc.integer({ min: 1 }).map(String),
          },
          { requiredKeys: [] },
        ),
        fc.option(validLocation(), { nil: undefined }),
        (options, location) => {
          const geomodelOptions = location
            ? { useGeomodel: true, location }
            : {};
          expect(
            optionsAreValidForFrame(
              asFrameOptions({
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
            modelOptionsAreValid({ ...modelOptions, version } as ModelOptions),
          ).toThrow(message);
        },
      ),
    ));

  it('rejects every confidenceThreshold outside 0 to 100', () =>
    fc.assert(
      fc.property(outside(0, 100), (confidenceThreshold) => {
        const message =
          'confidenceThreshold must be a number between 0 and 100.';
        expect(() => optionsAreValidForFrame({ confidenceThreshold })).toThrow(
          message,
        );
        expect(() =>
          optionsAreValidForImage({ ...imageOptions, confidenceThreshold }),
        ).toThrow(message);
      }),
    ));

  it('rejects a cropRatio of 0 and every one outside 0 to 1', () =>
    fc.assert(
      fc.property(
        fc.oneof(fc.constantFrom(0, -0), outside(0, 1)),
        (cropRatio) => {
          const message =
            'cropRatio must be a number greater than 0 and at most 1.';
          expect(() => optionsAreValidForFrame({ cropRatio })).toThrow(message);
          expect(() =>
            optionsAreValidForImage({ ...imageOptions, cropRatio }),
          ).toThrow(message);
        },
      ),
    ));

  it('rejects every taxonomyRollupCutoff outside 0 to 1', () =>
    fc.assert(
      fc.property(outside(0, 1), (taxonomyRollupCutoff) => {
        expect(() => optionsAreValidForFrame({ taxonomyRollupCutoff })).toThrow(
          'taxonomyRollupCutoff must be a number between 0 and 1.',
        );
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
            optionsAreValidForFrame(asFrameOptions({ [key]: value })),
          ).toThrow(`${key} must be a number `);
          if (key !== 'taxonomyRollupCutoff') {
            expect(() =>
              optionsAreValidForImage(
                asImageOptions({ ...imageOptions, [key]: value }),
              ),
            ).toThrow(`${key} must be a number `);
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
              confidenceThreshold: value,
              cropRatio: value,
              taxonomyRollupCutoff: value,
              numStoredResults: value,
              filterByTaxonId: value,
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
            optionsAreValidForFrame(asFrameOptions({ numStoredResults })),
          ).toThrow('numStoredResults must be a non-negative integer.');
        },
      ),
    ));

  it('rejects every filterByTaxonId that is not the id of a taxon', () =>
    fc.assert(
      fc.property(
        fc.oneof(
          fc.constantFrom('', ' ', 'abc', '0', 'NaN', 'Infinity', NaN, '1.5'),
          fc.integer({ max: 0 }).map(String),
          fc.string().filter((value) => !(Number(value) > 0)),
        ),
        (filterByTaxonId) => {
          expect(() =>
            optionsAreValidForFrame(asFrameOptions({ filterByTaxonId })),
          ).toThrow('filterByTaxonId must be the id of a taxon.');
        },
      ),
    ));

  it('rejects useGeomodel without a location', () =>
    fc.assert(
      fc.property(fc.constantFrom(undefined, null), (location) => {
        const options = { useGeomodel: true, location };
        const message = 'location must be set when useGeomodel is true.';
        expect(() =>
          optionsAreValidForFrame(asFrameOptions({ ...options })),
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
                useGeomodel: true,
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
            optionsAreValidForFrame({ useGeomodel: true, location: invalid }),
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
            optionsAreValidForFrame(asFrameOptions({ useGeomodel, location })),
          ).toBe(true);
        },
      ),
    ));
});
