import { getPredictionsForLocation } from '../index';

type OptionsForLocation = Parameters<typeof getPredictionsForLocation>[0];

const correctOptions: OptionsForLocation = {
  taxonomyPath: 'testTaxonomyPath',
  geomodelPath: 'testGeomodelPath',
  location: {
    latitude: 54,
    longitude: -18,
  },
};

describe('getPredictionsForLocation', () => {
  it('should not throw an error when options are valid', () => {
    const options = correctOptions;

    expect(() => getPredictionsForLocation(options)).not.toThrowError();
  });
});

describe('location', () => {
  it('should not throw an error when elevation which is optional is given', () => {
    const options = { ...correctOptions };
    options.location.elevation = 12.123;

    expect(() => getPredictionsForLocation(options)).not.toThrowError();
  });

  it('should throw an error when location is not given', () => {
    const options = {
      ...correctOptions,
      location: undefined,
    };

    // @ts-expect-error location is required
    expect(() => getPredictionsForLocation(options)).toThrowError(
      'location must have latitude and longitude set.',
    );
  });

  it('should throw an error when location is missing latitude', () => {
    const options = {
      ...correctOptions,
      location: {
        longitude: -18,
        elevation: 12,
      },
    };

    // @ts-expect-error latitude is required
    expect(() => getPredictionsForLocation(options)).toThrowError(
      'location must have latitude and longitude set.',
    );
  });

  it('should throw an error when location is missing longitude', () => {
    const options = {
      ...correctOptions,
      location: {
        latitude: 54,
        elevation: 12,
      },
    };

    // @ts-expect-error longitude is required
    expect(() => getPredictionsForLocation(options)).toThrowError(
      'location must have latitude and longitude set.',
    );
  });

  it('should not throw an error when latitude is 0', () => {
    const options = {
      ...correctOptions,
      location: {
        latitude: 0,
        longitude: -18,
      },
    };

    expect(() => getPredictionsForLocation(options)).not.toThrowError();
  });

  it('should not throw an error when longitude is 0', () => {
    const options = {
      ...correctOptions,
      location: {
        latitude: 54,
        longitude: 0,
      },
    };

    expect(() => getPredictionsForLocation(options)).not.toThrowError();
  });

  it('should not throw an error when latitude and longitude are both 0', () => {
    const options = {
      ...correctOptions,
      location: {
        latitude: 0,
        longitude: 0,
      },
    };

    expect(() => getPredictionsForLocation(options)).not.toThrowError();
  });
});
