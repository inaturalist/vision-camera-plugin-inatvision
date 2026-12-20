import {
  mockCamera,
  mockCommonResolutions,
  mockSortDevices,
  mockUseAsyncRunner,
  mockUseCameraDevice,
  mockUseCameraDevices,
  mockUseFrameOutput,
  mockUsePhotoOutput,
} from './mock-vision-camera';

jest.mock('react-native-vision-camera', () => ({
  Camera: mockCamera,
  CommonResolutions: mockCommonResolutions,
  sortDevices: mockSortDevices,
  useAsyncRunner: mockUseAsyncRunner,
  useCameraDevice: mockUseCameraDevice,
  useCameraDevices: mockUseCameraDevices,
  useFrameOutput: mockUseFrameOutput,
  usePhotoOutput: mockUsePhotoOutput,
}));

jest.mock('react-native-nitro-modules', () => ({
  NitroModules: {
    createHybridObject: jest.fn(() => ({
      call: jest.fn(),
    })),
  },
}));

jest.mock('react-native-worklets', () => ({
  createSynchronizable: (initial: unknown) => {
    let value = initial;
    return {
      getBlocking: () => value,
      getDirty: () => value,
      setBlocking: (next: unknown) => {
        value = typeof next === 'function' ? next(value) : next;
      },
      lock: () => {},
      unlock: () => {},
    };
  },
}));

jest.mock('react-native', () => ({
  Platform: {
    OS: 'ios',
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
