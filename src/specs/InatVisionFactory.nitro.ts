import type { HybridObject } from 'react-native-nitro-modules';

import type { NativeModel } from './NativeModel.nitro';
import type { NativeModelOptions } from './NativeModelOptions';

export interface InatVisionFactory extends HybridObject<{
  ios: 'swift';
  android: 'kotlin';
}> {
  createModel(options: NativeModelOptions): Promise<NativeModel>;
}
