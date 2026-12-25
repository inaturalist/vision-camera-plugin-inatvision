import { Activity, StrictMode } from 'react';
import { act, create } from 'react-test-renderer';
import type { ReactTestRenderer } from 'react-test-renderer';

import { factory } from '../factory';
import { useInatVisionModel } from '../index';
import type { InatVisionModelState, ModelOptions } from '../index';
import type { NativeModel } from '../specs/NativeModel.nitro';
import { modelOptions } from './helpers/mockModel';

// The tests run in Node, but the project does not have its types
declare const process: Record<
  'on' | 'off',
  (event: 'unhandledRejection', listener: () => void) => void
>;

/**
 * Makes the next model load until `resolve` or `reject` is called.
 */
function mockNextLoad() {
  const dispose = jest.fn();
  let resolve!: () => void;
  let reject!: (error: Error) => void;
  jest.mocked(factory.createModel).mockReturnValueOnce(
    new Promise<NativeModel>((res, rej) => {
      resolve = () => res({ dispose } as unknown as NativeModel);
      reject = rej;
    }),
  );
  return {
    dispose,
    resolve: () => act(async () => resolve()),
    reject: (error: Error) => act(async () => reject(error)),
  };
}

let onState: jest.Mock<void, [InatVisionModelState]>;
// What every render returned, with the options it was rendered with
let renders: { options: ModelOptions; result: InatVisionModelState }[];
let renderer: ReactTestRenderer | undefined;

function TestComponent({ options }: { options: ModelOptions }) {
  const result = useInatVisionModel(options);
  onState(result);
  renders.push({ options, result });
  return null;
}

async function render(options: ModelOptions) {
  await act(async () => {
    if (renderer) {
      renderer.update(<TestComponent options={options} />);
    } else {
      renderer = create(<TestComponent options={options} />);
    }
  });
}

async function unmount() {
  await act(async () => renderer?.unmount());
  renderer = undefined;
}

const currentState = () => onState.mock.lastCall?.[0];

const loading = { state: 'loading', model: undefined, error: undefined };

beforeEach(() => {
  jest.mocked(factory.createModel).mockReset();
  onState = jest.fn();
  renders = [];
});

afterEach(async () => {
  await unmount();
  // Not only the last render: a component can use a model of any of them
  for (const { options, result } of renders) {
    if (result.model) {
      expect(result.model.options).toEqual(options);
    }
  }
});

describe('useInatVisionModel', () => {
  it('is loading until the model is ready', async () => {
    const load = mockNextLoad();

    await render(modelOptions);
    expect(currentState()).toEqual(loading);

    await load.resolve();
    expect(currentState()).toEqual({
      state: 'ready',
      model: expect.objectContaining({ options: modelOptions }),
      error: undefined,
    });
    expect(load.dispose).not.toHaveBeenCalled();
  });

  it('returns the error of a model that fails to load', async () => {
    const load = mockNextLoad();
    const error = new Error('Failed to load the vision model at /model');

    await render(modelOptions);
    await load.reject(error);

    expect(currentState()).toEqual({ state: 'error', model: undefined, error });
  });

  it('keeps the model when the options have the same values', async () => {
    const load = mockNextLoad();
    await render(modelOptions);
    await load.resolve();
    const model = currentState()?.model;

    await render({ ...modelOptions });

    expect(currentState()?.model).toBe(model);
    expect(factory.createModel).toHaveBeenCalledTimes(1);
    expect(load.dispose).not.toHaveBeenCalled();
  });

  it.each<Partial<ModelOptions>>([
    { version: 'small_2' },
    { modelPath: '/other' },
    { taxonomyPath: '/other' },
    { geomodelPath: '/other' },
  ])('loads a new model and disposes the old one for %j', async (change) => {
    const first = mockNextLoad();
    await render(modelOptions);
    await first.resolve();

    const second = mockNextLoad();
    const options = { ...modelOptions, ...change };
    await render(options);
    expect(currentState()).toEqual(loading);
    expect(first.dispose).toHaveBeenCalledTimes(1);

    await second.resolve();
    expect(currentState()?.state).toBe('ready');
    expect(currentState()?.model?.options).toEqual(options);
    expect(second.dispose).not.toHaveBeenCalled();
  });

  it('ignores and disposes a model that is ready after an option changed', async () => {
    const first = mockNextLoad();
    await render(modelOptions);
    const second = mockNextLoad();
    await render({ ...modelOptions, modelPath: '/other' });

    await second.resolve();
    await first.resolve();

    expect(currentState()?.model?.options.modelPath).toBe('/other');
    expect(first.dispose).toHaveBeenCalledTimes(1);
    expect(second.dispose).not.toHaveBeenCalled();
  });

  it('ignores a model that fails to load after an option changed', async () => {
    const first = mockNextLoad();
    await render(modelOptions);
    const second = mockNextLoad();
    await render({ ...modelOptions, modelPath: '/other' });

    await second.resolve();
    await first.reject(new Error('Failed'));

    expect(currentState()?.state).toBe('ready');
    expect(currentState()?.model?.options.modelPath).toBe('/other');
  });

  it('loads again after an error when an option changes', async () => {
    const first = mockNextLoad();
    await render(modelOptions);
    await first.reject(new Error('Failed'));

    const second = mockNextLoad();
    await render({ ...modelOptions, modelPath: '/other' });
    expect(currentState()).toEqual(loading);

    await second.resolve();
    expect(currentState()?.state).toBe('ready');
  });

  it('is loading from the first render with another option', async () => {
    const first = mockNextLoad();
    await render(modelOptions);
    await first.resolve();
    renders = [];

    const second = mockNextLoad();
    await render({ ...modelOptions, modelPath: '/other' });
    expect(renders.length).toBeGreaterThan(0);
    expect(renders.map(({ result }) => result)).toEqual(
      renders.map(() => loading),
    );

    await second.resolve();
    expect(currentState()?.state).toBe('ready');
  });

  it('does not return the error of the previous options', async () => {
    const first = mockNextLoad();
    await render(modelOptions);
    await first.reject(new Error('Failed'));
    renders = [];

    mockNextLoad();
    await render({ ...modelOptions, modelPath: '/other' });

    expect(renders.map(({ result }) => result.state)).not.toContain('error');
  });

  it('loads again when the options change back', async () => {
    const first = mockNextLoad();
    await render(modelOptions);
    await first.resolve();
    const disposed = currentState()?.model;
    mockNextLoad();
    await render({ ...modelOptions, modelPath: '/other' });
    renders = [];

    const third = mockNextLoad();
    await render(modelOptions);
    await third.resolve();

    expect(renders.map(({ result }) => result.model)).not.toContain(disposed);
    expect(currentState()?.state).toBe('ready');
    expect(third.dispose).not.toHaveBeenCalled();
  });

  it('does not return a disposed model in strict mode', async () => {
    const first = mockNextLoad();
    const second = mockNextLoad();
    await act(async () => {
      renderer = create(
        <StrictMode>
          <TestComponent options={modelOptions} />
        </StrictMode>,
      );
    });

    await first.resolve();
    expect(currentState()).toEqual(loading);
    expect(first.dispose).toHaveBeenCalledTimes(1);

    await second.resolve();
    expect(currentState()?.state).toBe('ready');
    expect(second.dispose).not.toHaveBeenCalled();
  });

  it('does not return a disposed model when it is shown again', async () => {
    const renderActivity = (mode: 'visible' | 'hidden') =>
      act(async () => {
        const element = (
          <Activity mode={mode}>
            <TestComponent options={modelOptions} />
          </Activity>
        );
        if (renderer) {
          renderer.update(element);
        } else {
          renderer = create(element);
        }
      });
    const first = mockNextLoad();
    await renderActivity('visible');
    await first.resolve();
    const disposed = currentState()?.model;
    expect(disposed).toBeDefined();

    // Runs the cleanup of the effect, but keeps the state
    await renderActivity('hidden');
    expect(first.dispose).toHaveBeenCalledTimes(1);
    renders = [];
    const second = mockNextLoad();
    await renderActivity('visible');

    expect(renders.map(({ result }) => result.model)).not.toContain(disposed);
    expect(currentState()).toEqual(loading);

    await second.resolve();
    expect(currentState()?.state).toBe('ready');
    expect(second.dispose).not.toHaveBeenCalled();
  });

  it('disposes the model on unmount', async () => {
    const load = mockNextLoad();
    await render(modelOptions);
    await load.resolve();

    await unmount();

    expect(load.dispose).toHaveBeenCalledTimes(1);
  });

  it('disposes a model that is ready after unmount', async () => {
    const load = mockNextLoad();
    await render(modelOptions);

    await unmount();
    expect(load.dispose).not.toHaveBeenCalled();

    await load.resolve();
    expect(load.dispose).toHaveBeenCalledTimes(1);
    expect(currentState()).toEqual(loading);
  });

  it('ignores a model that fails to load after unmount', async () => {
    const onUnhandledRejection = jest.fn();
    process.on('unhandledRejection', onUnhandledRejection);
    try {
      const load = mockNextLoad();
      await render(modelOptions);
      await unmount();
      const renderCount = onState.mock.calls.length;

      await load.reject(new Error('Failed'));
      // Node reports unhandled rejections after the pending promise callbacks
      await new Promise<void>((resolve) => setImmediate(() => resolve()));

      expect(onUnhandledRejection).not.toHaveBeenCalled();
      expect(onState).toHaveBeenCalledTimes(renderCount);
      expect(currentState()).toEqual(loading);
    } finally {
      process.off('unhandledRejection', onUnhandledRejection);
    }
  });
});
