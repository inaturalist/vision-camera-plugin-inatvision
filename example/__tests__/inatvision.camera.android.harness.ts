import {
  afterAll,
  afterEach,
  assert,
  beforeAll,
  describe,
  expect,
  it,
} from 'react-native-harness';
import { ExternalDirectoryPath, mkdir } from '@dr.pogodin/react-native-fs';
import type { Image } from 'react-native-nitro-image';
import type { CameraDevice } from 'react-native-vision-camera';
import {
  CommonResolutions,
  HybridFrameConverter,
  VisionCamera,
} from 'react-native-vision-camera';
import { provider as workletsProvider } from 'react-native-vision-camera-worklets';
import { createSynchronizable, scheduleOnRN } from 'react-native-worklets';
import * as InatVision from 'vision-camera-plugin-inatvision';
import {
  ensureModelFiles,
  modelPath,
  modelVersion,
  taxonomyPath,
  testLocationEurope,
} from '../src/modelFiles';
import { EXPECTED_TAXON_ID, stageFixture } from './fixture';
import { deferred, withTimeout } from './test-utils';

// Android only: the iOS Simulator has no camera.
// The emulator must render fixtures/fixture.jpg as its back camera, i.e. be
// started with `-camera-back imagefile:<absolute path to fixture.jpg>`.

const RESULTS_TO_COLLECT = 5;

// Camera frames of the taxon test are saved here for debugging. The CI
// workflow pulls this folder from the emulator when the tests fail.
const FRAMES_DIR = `${ExternalDirectoryPath}/harness-camera-frames`;

describe('inatVision frame processor', () => {
  let backDevice: CameraDevice;
  let model: InatVision.InatVisionModel;

  beforeAll(async () => {
    await ensureModelFiles();
    model = await InatVision.createInatVisionModel({
      version: modelVersion,
      modelPath,
      taxonomyPath,
    });
    await VisionCamera.requestCameraPermission();
    expect(VisionCamera.cameraPermissionStatus).toBe('authorized');
    const factory = await VisionCamera.createDeviceFactory();
    const back = factory.getDefaultCamera('back');
    assert.exists(back, 'no back camera');
    backDevice = back;
  });

  afterEach(() => {
    model.resetStoredResults();
  });

  afterAll(() => {
    model.dispose();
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

    const results: InatVision.Result[] = [];
    const collected = deferred();
    const onResult = (result: InatVision.Result) => {
      if (results.length >= RESULTS_TO_COLLECT) return;
      results.push(result);
      if (results.length === RESULTS_TO_COLLECT) collected.resolve();
    };
    const onError = (message: string) => collected.reject(new Error(message));
    const errorSub = session.addOnErrorListener(collected.reject);

    // Only classify the frames the test needs. Running the model on every
    // frame keeps the slow CI emulator so busy that the app stops responding.
    const processedFrames = createSynchronizable(0);
    const runtime = workletsProvider.createRuntimeForThread(frameOutput.thread);
    runtime.setOnFrameCallback(frameOutput, (frame) => {
      'worklet';
      try {
        if (processedFrames.getBlocking() >= RESULTS_TO_COLLECT) return;
        processedFrames.setBlocking((count) => count + 1);
        const result = model.predict(frame, {
          numStoredResults: 1,
          cropRatio: 0.9,
        });
        scheduleOnRN(onResult, result);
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

    for (const { predictions, topLeafCombinedScore } of results) {
      expect(predictions.length).toBeGreaterThan(0);
      for (const prediction of predictions) {
        expect(prediction.rank_level % 10).toBe(0);
        // The threshold is set on the native side
        expect(prediction.score).toBeGreaterThan(70);
      }
      // Scaled like prediction scores
      expect(topLeafCombinedScore).toBeGreaterThan(0);
      expect(topLeafCombinedScore).toBeLessThanOrEqual(100);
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

    await mkdir(FRAMES_DIR);
    const finestTaxonIds: number[] = [];
    const frameSummaries: string[] = [];
    const savedFrames: Promise<void>[] = [];
    const collected = deferred();
    const onResult = (predictions: InatVision.Prediction[], image: Image) => {
      if (finestTaxonIds.length >= RESULTS_TO_COLLECT) {
        image.dispose();
        return;
      }
      const index = finestTaxonIds.length;
      const byRank = [...predictions].sort(
        (a, b) => a.rank_level - b.rank_level,
      );
      finestTaxonIds.push(byRank[0]?.taxon_id ?? -1);
      const top = byRank
        .slice(0, 3)
        .map((p) => `${p.name} (${p.taxon_id}) ${p.score.toFixed(1)}`)
        .join(', ');
      frameSummaries.push(
        `frame ${index} (${image.width}x${image.height}): ${top}`,
      );
      savedFrames.push(
        image
          .saveToFileAsync(`${FRAMES_DIR}/frame-${index}.jpg`, 'jpg', 90)
          .finally(() => image.dispose()),
      );
      if (finestTaxonIds.length === RESULTS_TO_COLLECT) collected.resolve();
    };
    const onError = (message: string) => collected.reject(new Error(message));
    const errorSub = session.addOnErrorListener(collected.reject);

    // Only classify the frames the test needs. Running the model on every
    // frame keeps the slow CI emulator so busy that the app stops responding.
    const processedFrames = createSynchronizable(0);
    const runtime = workletsProvider.createRuntimeForThread(frameOutput.thread);
    runtime.setOnFrameCallback(frameOutput, (frame) => {
      'worklet';
      try {
        if (processedFrames.getBlocking() >= RESULTS_TO_COLLECT) return;
        processedFrames.setBlocking((count) => count + 1);
        const result = model.predict(frame, {
          numStoredResults: 1,
          cropRatio: 0.9,
        });
        const image = HybridFrameConverter.convertFrameToImage(frame);
        scheduleOnRN(onResult, result.predictions, image);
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
      await Promise.allSettled(savedFrames);
    }

    const matches = finestTaxonIds.filter((id) => id === EXPECTED_TAXON_ID);
    expect(
      matches.length,
      `top predictions per frame (saved to ${FRAMES_DIR}):\n${frameSummaries.join('\n')}\n`,
    ).toBeGreaterThanOrEqual(3);
  });

  it('applies cropRatio, filterByTaxonId and negativeFilter only to the call they are passed with', async () => {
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

    const collected = deferred<InatVision.Result[]>();
    // The worklet cannot capture the promise in `collected`
    const onResults = (results: InatVision.Result[]) =>
      collected.resolve(results);
    const onError = (message: string) => collected.reject(new Error(message));
    const errorSub = session.addOnErrorListener(collected.reject);

    const isProcessed = createSynchronizable(false);
    const runtime = workletsProvider.createRuntimeForThread(frameOutput.thread);
    runtime.setOnFrameCallback(frameOutput, (frame) => {
      'worklet';
      try {
        if (isProcessed.getBlocking()) return;
        isProcessed.setBlocking(true);
        // All on the same frame, so only the options make a difference
        const options = { numStoredResults: 1 };
        const filterByTaxonId = '3'; // Aves, which the fixture taxon is in
        const results = [
          model.predict(frame, { ...options, cropRatio: 1 }),
          model.predict(frame, { ...options, cropRatio: 0.2 }),
          model.predict(frame, options),
          model.predict(frame, {
            ...options,
            filterByTaxonId,
            negativeFilter: true,
          }),
          model.predict(frame, { ...options, filterByTaxonId }),
          // This leaves no taxon. With the default numStoredResults, so the
          // results before it could be returned instead.
          model.predict(frame, { filterByTaxonId: '999999999' }),
        ];
        scheduleOnRN(onResults, results);
      } catch (e) {
        scheduleOnRN(onError, String(e));
      } finally {
        frame.dispose();
      }
    });

    await session.start();
    let results: InatVision.Result[];
    try {
      results = await withTimeout(
        collected.promise,
        60_000,
        'collect frame results',
      );
    } finally {
      runtime.setOnFrameCallback(frameOutput, undefined);
      errorSub.remove();
      await session.stop();
    }

    // Without a cropRatio the frame is not cropped
    const [uncropped, cropped, afterCropped] = results.map(
      (result) => result.topLeafCombinedScore ?? NaN,
    );
    const scores = `uncropped ${uncropped}, cropped ${cropped}, after cropped ${afterCropped}`;
    expect(Math.abs(cropped! - uncropped!), scores).toBeGreaterThan(1);
    expect(afterCropped, scores).toBeCloseTo(uncropped!, 3);

    // Without a negativeFilter only the taxa in filterByTaxonId are left
    const hasBirds = results.map(({ predictions }) =>
      predictions.some(({ taxon_id }) => taxon_id === 3),
    );
    expect(hasBirds.slice(3, 5)).toEqual([false, true]);

    const withoutTaxa = results[5]!;
    expect(withoutTaxa.predictions).toEqual([]);
    expect(withoutTaxa.topLeafCombinedScore).toBeGreaterThan(0);

    // The filter of the last frame, which leaves no taxon, does not apply to an
    // image on the same model
    const image = await model.predictImage({ uri: await stageFixture() });
    expect(image.predictions.map(({ taxon_id }) => taxon_id)).toContain(
      EXPECTED_TAXON_ID,
    );
  });

  it('throws on a frame when the geomodel fails, and predicts without it', async () => {
    const brokenModel = await InatVision.createInatVisionModel({
      version: modelVersion,
      modelPath,
      taxonomyPath,
      // Loads, but takes an image instead of a location
      geomodelPath: modelPath,
    });
    const location = InatVision.getCellLocation(testLocationEurope);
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

    const collected = deferred<{ message: string; predictions: number }>();
    const onResults = (message: string, predictions: number) =>
      collected.resolve({ message, predictions });
    const onError = (message: string) => collected.reject(new Error(message));
    const errorSub = session.addOnErrorListener(collected.reject);

    const isProcessed = createSynchronizable(false);
    const runtime = workletsProvider.createRuntimeForThread(frameOutput.thread);
    runtime.setOnFrameCallback(frameOutput, (frame) => {
      'worklet';
      try {
        if (isProcessed.getBlocking()) return;
        isProcessed.setBlocking(true);
        let message = 'did not throw';
        try {
          brokenModel.predict(frame, { useGeomodel: true, location });
        } catch (e) {
          message = String(e);
        }
        const { predictions } = brokenModel.predict(frame);
        scheduleOnRN(onResults, message, predictions.length);
      } catch (e) {
        scheduleOnRN(onError, String(e));
      } finally {
        frame.dispose();
      }
    });

    await session.start();
    try {
      const { message, predictions } = await withTimeout(
        collected.promise,
        60_000,
        'collect frame results',
      );
      expect(message).toContain('Could not predict with the geomodel');
      expect(predictions).toBeGreaterThan(0);
    } finally {
      runtime.setOnFrameCallback(frameOutput, undefined);
      errorSub.remove();
      await session.stop();
      brokenModel.dispose();
    }
  });
});
