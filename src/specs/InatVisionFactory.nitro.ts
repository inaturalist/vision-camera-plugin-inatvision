import type { HybridObject } from 'react-native-nitro-modules';

import type { CameraLogEvent } from './CameraLogEvent';
import type { ListenerSubscription } from './ListenerSubscription';
import type { NativeModel } from './NativeModel.nitro';
import type { NativeModelOptions } from './NativeModelOptions';

export interface InatVisionFactory extends HybridObject<{
  ios: 'swift';
  android: 'kotlin';
}> {
  createModel(options: NativeModelOptions): Promise<NativeModel>;
  /**
   * Calls back with every line the native side logs. Android only: on iOS the
   * callback is never called.
   */
  addOnLogListener(
    callback: (event: CameraLogEvent) => void,
  ): ListenerSubscription;
}
