import { useEffect, useMemo, useState } from 'react';

import { createInatVisionModel } from './createInatVisionModel';
import type { InatVisionModelState } from './specs/InatVisionModelState';
import type { ModelOptions } from './specs/ModelOptions';

const loading: InatVisionModelState = {
  state: 'loading',
  model: undefined,
  error: undefined,
};

/**
 * Loads a model for the lifetime of the component and disposes it afterwards.
 * A change of an option loads a new model.
 */
export function useInatVisionModel({
  version,
  modelPath,
  taxonomyPath,
  geomodelPath,
}: ModelOptions): InatVisionModelState {
  const options = useMemo<ModelOptions>(
    () => ({ version, modelPath, taxonomyPath, geomodelPath }),
    [version, modelPath, taxonomyPath, geomodelPath],
  );
  // With the options it was loaded with: the first render after a change of an
  // option still has the state of the previous model, which is about to be
  // disposed.
  const [loaded, setLoaded] = useState<{
    options: ModelOptions;
    state: InatVisionModelState;
  }>();

  useEffect(() => {
    let isCanceled = false;
    const created = createInatVisionModel(options);
    created.then(
      (model) => {
        if (!isCanceled) {
          setLoaded({
            options,
            state: { state: 'ready', model, error: undefined },
          });
        }
      },
      (error) => {
        if (!isCanceled) {
          setLoaded({
            options,
            state: { state: 'error', model: undefined, error: error as Error },
          });
        }
      },
    );
    return () => {
      isCanceled = true;
      // React can run the effect again with the same options
      setLoaded(undefined);
      // Also when it finishes loading after this
      created.then(
        (model) => model.dispose(),
        () => undefined,
      );
    };
  }, [options]);

  return loaded?.options === options ? loaded.state : loading;
}
