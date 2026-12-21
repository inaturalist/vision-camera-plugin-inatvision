import type { InatVisionModel } from './InatVisionModel';

/**
 * What `useInatVisionModel` returns while and after the model loads.
 */
export type InatVisionModelState =
  | { state: 'loading'; model: undefined; error: undefined }
  | { state: 'ready'; model: InatVisionModel; error: undefined }
  | { state: 'error'; model: undefined; error: Error };
