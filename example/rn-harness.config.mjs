import {
  androidEmulator,
  androidPlatform,
  physicalAndroidDevice,
} from '@react-native-harness/platform-android';
import {
  applePlatform,
  appleSimulator,
} from '@react-native-harness/platform-apple';

// Mirrors apps/simple-camera/rn-harness.config.mjs of react-native-vision-camera v5.2.5.
// Every value can be overridden through HARNESS_* environment variables, which CI uses.

const androidEmulatorName =
  process.env.HARNESS_ANDROID_EMULATOR ?? 'Pixel_4_API_33';
const androidApiLevel = Number.parseInt(
  process.env.HARNESS_ANDROID_API_LEVEL ?? '33',
  10,
);
const androidDeviceProfile =
  process.env.HARNESS_ANDROID_DEVICE_PROFILE ?? 'pixel_4';
const androidDiskSize = process.env.HARNESS_ANDROID_DISK_SIZE ?? '1G';
const androidHeapSize = process.env.HARNESS_ANDROID_HEAP_SIZE ?? '1G';
const androidBundleId =
  process.env.HARNESS_ANDROID_BUNDLE_ID ??
  'com.visioncameraplugininatvisionexample';
const androidPhysicalManufacturer =
  process.env.HARNESS_ANDROID_DEVICE_MANUFACTURER ?? 'Google';
const androidPhysicalModel =
  process.env.HARNESS_ANDROID_DEVICE_MODEL ?? 'Pixel 7';
const androidDeviceMode =
  process.env.HARNESS_ANDROID_DEVICE_MODE?.trim().toLowerCase() ?? 'emulator';

const iosBundleId =
  process.env.HARNESS_IOS_BUNDLE_ID ??
  'org.reactjs.native.example.VisionCameraPluginInatVisionExample';
const iosSimulatorName = process.env.HARNESS_IOS_SIMULATOR ?? 'iPhone 17 Pro';
const iosSimulatorVersion = process.env.HARNESS_IOS_SIMULATOR_VERSION ?? '26.2';

// Use another Metro port when 8081 is taken by a different app's packager.
// iOS reads the packager location from the RCT_jsLocation user default,
// which launch arguments populate.
const metroPort = Number.parseInt(process.env.HARNESS_METRO_PORT ?? '8081', 10);
const iosAppLaunchOptions =
  metroPort === 8081
    ? undefined
    : { arguments: ['-RCT_jsLocation', `localhost:${metroPort}`] };

// The camera test needs CAMERA, which harness grants on Android via adb.
// On iOS, `permissions` would start an XCTest agent that no test needs, so
// only enable it when running the android runner.
const runnerArgIndex = process.argv.indexOf('--harnessRunner');
const selectedRunner =
  runnerArgIndex === -1 ? 'ios' : process.argv[runnerArgIndex + 1];
const permissions = selectedRunner === 'android';

const isCI = process.env.CI === 'true';
const bundleStartTimeout = isCI ? 90000 : 15000;
// A file has to finish within this time. The observations suite needs about a
// minute on Android with a full geomodel, which expects many species at a place.
const bridgeTimeout =
  isCI || process.env.HARNESS_OBSERVATIONS === 'true' ? 120000 : 45000;
const maxAppRestarts = isCI ? 4 : 2;

const androidDevice =
  androidDeviceMode === 'physical'
    ? physicalAndroidDevice(androidPhysicalManufacturer, androidPhysicalModel)
    : androidEmulator(androidEmulatorName, {
        apiLevel: androidApiLevel,
        profile: androidDeviceProfile,
        diskSize: androidDiskSize,
        heapSize: androidHeapSize,
      });

const config = {
  entryPoint: './index.js',
  appRegistryComponentName: 'VisionCameraPluginInatVisionExample',
  runners: [
    androidPlatform({
      name: 'android',
      device: androidDevice,
      bundleId: androidBundleId,
    }),
    applePlatform({
      name: 'ios',
      device: appleSimulator(iosSimulatorName, iosSimulatorVersion),
      bundleId: iosBundleId,
      appLaunchOptions: iosAppLaunchOptions,
    }),
  ],
  defaultRunner: 'ios',
  metroPort,
  bridgeTimeout,
  bundleStartTimeout,
  maxAppRestarts,
  detectNativeCrashes: true,
  resetEnvironmentBetweenTestFiles: true,
  forwardClientLogs: true,
  permissions,
};

export default config;
