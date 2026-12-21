// Mocks of the native modules, limited to what the library code accesses.
// react-native-vision-camera needs no mock: the library only imports its
// types.

jest.mock('react-native-nitro-modules', () => ({
  NitroModules: {
    // The factory. Tests set what createModel resolves with.
    createHybridObject: jest.fn(() => ({
      createModel: jest.fn(),
    })),
  },
}));

jest.mock('react-native-worklets', () => ({
  createSynchronizable: (initial: unknown) => {
    let value = initial;
    return {
      getBlocking: () => value,
      setBlocking: (next: unknown) => {
        value = next;
      },
    };
  },
}));

jest.mock('react-native', () => ({
  Platform: {
    select: jest.fn(),
  },
  NativeModules: {
    VisionCameraPluginInatVision: {
      getPredictionsForImage: jest.fn(() =>
        Promise.resolve({
          predictions: [],
        }),
      ),
      getPredictionsForLocation: jest.fn(),
    },
  },
}));
