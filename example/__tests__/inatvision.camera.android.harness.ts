import {
  afterEach,
  assert,
  beforeAll,
  describe,
  expect,
  it,
} from 'react-native-harness';
import type { CameraDevice } from 'react-native-vision-camera';
import { CommonResolutions, VisionCamera } from 'react-native-vision-camera';
import { provider as workletsProvider } from 'react-native-vision-camera-worklets';
import { scheduleOnRN } from 'react-native-worklets';
import * as InatVision from 'vision-camera-plugin-inatvision';
import {
  ensureModelFiles,
  modelPath,
  modelVersion,
  taxonomyPath,
} from '../src/modelFiles';
import { EXPECTED_CAMERA_TAXON_ID } from './fixture';
import { deferred, withTimeout } from './test-utils';

// Android only: the iOS Simulator has no camera.
// The emulator must render fixtures/fixture.jpg as its back camera, i.e. be
// started with `-camera-back imagefile:<absolute path to fixture.jpg>`.

const RESULTS_TO_COLLECT = 5;

describe('inatVision frame processor', () => {
  let backDevice: CameraDevice;

  beforeAll(async () => {
    await ensureModelFiles();
    await VisionCamera.requestCameraPermission();
    expect(VisionCamera.cameraPermissionStatus).toBe('authorized');
    const factory = await VisionCamera.createDeviceFactory();
    const back = factory.getDefaultCamera('back');
    assert.exists(back, 'no back camera');
    backDevice = back;
  });

  afterEach(() => {
    InatVision.resetStoredResults();
  });

  it('returns top KPCOFGS predictions for camera frames', async () => {
    const session = await VisionCamera.createCameraSession(false);
    const frameOutput = VisionCamera.createFrameOutput({
      targetResolution: CommonResolutions.HD_16_9,
      pixelFormat: 'yuv',
      enablePreviewSizedOutputBuffers: false,
      enablePhysicalBufferRotation: true,
      enableCameraMatrixDelivery: false,
      allowDeferredStart: false,
      dropFramesWhileBusy: true,
    });
    await session.configure([
      {
        input: backDevice,
        outputs: [{ output: frameOutput, mirrorMode: 'auto' }],
        constraints: [],
      },
    ]);

    const results: InatVision.Prediction[][] = [];
    const collected = deferred();
    const onResult = (predictions: InatVision.Prediction[]) => {
      if (results.length >= RESULTS_TO_COLLECT) return;
      results.push(predictions);
      if (results.length === RESULTS_TO_COLLECT) collected.resolve();
    };
    const onError = (message: string) => collected.reject(new Error(message));
    const errorSub = session.addOnErrorListener(collected.reject);

    const runtime = workletsProvider.createRuntimeForThread(frameOutput.thread);
    runtime.setOnFrameCallback(frameOutput, (frame) => {
      'worklet';
      try {
        const result = InatVision.inatVision(frame, {
          version: modelVersion,
          modelPath,
          taxonomyPath,
        });
        scheduleOnRN(onResult, result.predictions);
      } catch (e) {
        scheduleOnRN(onError, String(e));
      } finally {
        frame.dispose();
      }
    });

    await session.start();
    try {
      await withTimeout(collected.promise, 60_000, 'collect frame results');
    } finally {
      runtime.setOnFrameCallback(frameOutput, undefined);
      errorSub.remove();
      await session.stop();
    }

    for (const predictions of results) {
      expect(predictions.length).toBeGreaterThan(0);
      for (const prediction of predictions) {
        expect(prediction.rank_level % 10).toBe(0);
      }
    }
  });

  it('predicts the fixture taxon from the emulator camera', async () => {
    const session = await VisionCamera.createCameraSession(false);
    const frameOutput = VisionCamera.createFrameOutput({
      targetResolution: CommonResolutions.HD_16_9,
      pixelFormat: 'yuv',
      enablePreviewSizedOutputBuffers: false,
      enablePhysicalBufferRotation: true,
      enableCameraMatrixDelivery: false,
      allowDeferredStart: false,
      dropFramesWhileBusy: true,
    });
    await session.configure([
      {
        input: backDevice,
        outputs: [{ output: frameOutput, mirrorMode: 'auto' }],
        constraints: [],
      },
    ]);

    const finestTaxonIds: number[] = [];
    const collected = deferred();
    const onResult = (predictions: InatVision.Prediction[]) => {
      if (finestTaxonIds.length >= RESULTS_TO_COLLECT) return;
      const finest = [...predictions].sort(
        (a, b) => a.rank_level - b.rank_level,
      )[0];
      finestTaxonIds.push(finest?.taxon_id ?? -1);
      if (finestTaxonIds.length === RESULTS_TO_COLLECT) collected.resolve();
    };
    const onError = (message: string) => collected.reject(new Error(message));
    const errorSub = session.addOnErrorListener(collected.reject);

    const runtime = workletsProvider.createRuntimeForThread(frameOutput.thread);
    runtime.setOnFrameCallback(frameOutput, (frame) => {
      'worklet';
      try {
        const result = InatVision.inatVision(frame, {
          version: modelVersion,
          modelPath,
          taxonomyPath,
          // Not the default (1.0): the emulators render the fixture
          // differently at the frame edges. With 1.0 the API 35 CI emulator
          // predicts a butterfly (85024) while API 33 predicts 52764; with
          // 0.9 both predict EXPECTED_CAMERA_TAXON_ID.
          cropRatio: 0.9,
          // Not the default (5): this test asserts per-frame predictions.
          // With smoothing over stored results, one early, high-scoring
          // frame (Passer domesticus, 13858) won all five results on CI.
          numStoredResults: 1,
        });
        scheduleOnRN(onResult, result.predictions);
      } catch (e) {
        scheduleOnRN(onError, String(e));
      } finally {
        frame.dispose();
      }
    });

    await session.start();
    try {
      await withTimeout(collected.promise, 60_000, 'collect frame results');
    } finally {
      runtime.setOnFrameCallback(frameOutput, undefined);
      errorSub.remove();
      await session.stop();
    }

    const matches = finestTaxonIds.filter(
      (id) => id === EXPECTED_CAMERA_TAXON_ID,
    );
    expect(
      matches.length,
      `finest taxon per frame: ${finestTaxonIds.join(', ')}`,
    ).toBeGreaterThanOrEqual(3);
  });
});
