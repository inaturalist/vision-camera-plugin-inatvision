import {
  locationIsValid,
  optionsAreValidForFrame,
  optionsAreValidForImage,
} from '../validation';

// The generated values of validation.properties.ts rarely hit the limits

describe('option validation at the limits', () => {
  it.each([
    { latitude: -90, longitude: -180 },
    { latitude: 90, longitude: 180 },
  ])('accepts the location %j', (location) => {
    expect(locationIsValid(location)).toBe(true);
  });

  it('accepts a cropRatio of 1', () => {
    expect(optionsAreValidForFrame({ cropRatio: 1 })).toBe(true);
    expect(optionsAreValidForImage({ uri: '/image', cropRatio: 1 })).toBe(true);
  });
});
