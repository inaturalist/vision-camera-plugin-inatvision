import { useEffect, useState } from 'react';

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
  const [state, setState] = useState<InatVisionModelState>(loading);

  useEffect(() => {
    let isCanceled = false;
    setState(loading);
    const created = createInatVisionModel({
      version,
      modelPath,
      taxonomyPath,
      geomodelPath,
    });
    created.then(
      (model) => {
        if (!isCanceled) {
          setState({ state: 'ready', model, error: undefined });
        }
      },
      (error) => {
        if (!isCanceled) {
          setState({ state: 'error', model: undefined, error: error as Error });
        }
      },
    );
    return () => {
      isCanceled = true;
      // Also when it finishes loading after this
      created.then(
        (model) => model.dispose(),
        () => undefined,
      );
    };
  }, [version, modelPath, taxonomyPath, geomodelPath]);

  return state;
}
