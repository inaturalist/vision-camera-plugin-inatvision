import { Platform } from 'react-native';
import { beforeAll, describe, expect, it } from 'react-native-harness';
import * as InatVision from 'vision-camera-plugin-inatvision';
import {
  ensureModelFiles,
  modelPath,
  modelVersion,
  taxonomyPath,
} from '../src/modelFiles';

const wait = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

// Creating a model logs on Android
const createAndDisposeModel = async () => {
  const model = await InatVision.createInatVisionModel({
    version: modelVersion,
    modelPath,
    taxonomyPath,
  });
  model.dispose();
};

describe('addLogListener', () => {
  beforeAll(async () => {
    await ensureModelFiles();
  });

  it('calls back with the native log lines on Android only', async () => {
    const logs: string[] = [];
    const subscription = InatVision.addLogListener((event) => {
      logs.push(event.log);
    });

    await createAndDisposeModel();
    await wait(500);
    subscription.remove();

    if (Platform.OS === 'android') {
      expect(logs.some((log) => log.includes(modelPath))).toBe(true);
    } else {
      expect(logs).toEqual([]);
    }
  });

  it('stops calling back after remove, which can be called twice', async () => {
    const logs: string[] = [];
    const subscription = InatVision.addLogListener((event) => {
      logs.push(event.log);
    });
    subscription.remove();
    expect(() => subscription.remove()).not.toThrow();

    await createAndDisposeModel();
    await wait(500);

    expect(logs).toEqual([]);
  });

  it('calls back every listener', async () => {
    const first: string[] = [];
    const second: string[] = [];
    const subscriptions = [first, second].map((logs) =>
      InatVision.addLogListener((event) => {
        logs.push(event.log);
      }),
    );

    await createAndDisposeModel();
    await wait(500);
    subscriptions.forEach((subscription) => subscription.remove());

    expect(first.length).toBe(second.length);
    if (Platform.OS === 'android') {
      expect(first.length).toBeGreaterThan(0);
    }
  });
});
