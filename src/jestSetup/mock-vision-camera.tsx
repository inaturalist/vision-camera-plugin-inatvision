// A mock of the react-native-vision-camera v5 API, ported from
// iNaturalistReactNative (tests/vision-camera/vision-camera.js).
import React from 'react';
import { View } from 'react-native';

const mockFrame = {
  isValid: true,
  width: 1920,
  height: 1080,
  bytesPerRow: 1920,
  planesCount: 1,
  isMirrored: false,
  timestamp: 0,
  orientation: 'portrait',
  pixelFormat: 'yuv',
  // Returns a fake ArrayBuffer
  toArrayBuffer: () => new ArrayBuffer(1920 * 1080),
  toString: () => 'Frame',
  getNativeBuffer: () => ({
    // Returns a fake pointer
    pointer: 0,
    delete: () => null,
  }),
  incrementRefCount: () => null,
  decrementRefCount: () => null,
  dispose: () => null,
};

interface MockOutput {
  onFrame?: (frame: typeof mockFrame) => void;
}

interface MockCameraProps {
  isActive?: boolean;
  outputs?: (MockOutput | undefined)[];
  onStarted?: () => void;
}

const style = { flex: 1, backgroundColor: 'red' };

export class mockCamera extends React.PureComponent<MockCameraProps> {
  static async getAvailableCameraDevices() {
    return [
      {
        position: 'back',
      },
    ];
  }

  framesDispatched = false;

  // Deliver one mocked frame when the camera becomes active, not on every
  // parent re-render.
  componentDidMount() {
    this.props.onStarted?.();
    this.maybeDispatchMockFrame();
  }

  componentDidUpdate(prevProps: MockCameraProps) {
    if (prevProps.isActive && !this.props.isActive) {
      this.framesDispatched = false;
    }
    this.maybeDispatchMockFrame();
  }

  maybeDispatchMockFrame() {
    const { isActive, outputs } = this.props;
    if (!isActive || this.framesDispatched) {
      return;
    }
    const hasFrameOutput = outputs?.some(
      (output) => typeof output?.onFrame === 'function',
    );
    if (!outputs || !hasFrameOutput) {
      return;
    }
    this.framesDispatched = true;
    outputs.forEach((output) => {
      output?.onFrame?.(mockFrame);
    });
  }

  render() {
    return <View style={style} collapsable={false} />;
  }
}

export const mockSortDevices = (_left: unknown, _right: unknown) => 1;

// Mirrors react-native-vision-camera/lib/utils/CommonResolutions
export const mockCommonResolutions = {
  HIGHEST_16_9: { width: 9000, height: 16000 },
  HIGHEST_4_3: { width: 30000, height: 40000 },
};

const mockDevice = {
  hasFlash: true,
  hasTorch: true,
  id: '1',
  isVirtualDevice: true,
  maxZoom: 12.931958198547363,
  minZoom: 1,
  name: 'back (mock)',
  physicalDevices: [
    { type: 'ultra-wide-angle' },
    { type: 'wide-angle' },
    { type: 'telephoto' },
  ],
  position: 'back',
  supportsFocusMetering: true,
  supportsLowLightBoost: false,
  zoomLensSwitchFactors: [2, 6],
};

// Stable identities: a fresh object on each call changes hook dependencies
// and re-renders forever.
export const mockUseCameraDevice = (_deviceType: unknown) => mockDevice;
export const mockUseCameraDevices = () => [mockDevice];

const mockAsyncRunner = {
  runAsync: (cb: () => void) => {
    cb();
    return true;
  },
};
export const mockUseAsyncRunner = () => mockAsyncRunner;

export const mockUseFrameOutput = <T,>(options: T) => options;

interface MockCapturePhotoCallbacks {
  onDidCapturePhoto?: () => void;
}

// iNaturalistReactNative copies a test photo from the device here for its
// e2e tests. This package has no such photo, so the mock returns a fixed path.
const mockCapturePhotoToFile = async (
  _settings?: unknown,
  callbacks: MockCapturePhotoCallbacks = {},
) => {
  callbacks.onDidCapturePhoto?.();
  return { filePath: 'some-path' };
};

export const mockUsePhotoOutput = () => ({
  capturePhotoToFile: mockCapturePhotoToFile,
});
