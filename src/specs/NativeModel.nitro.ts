import type { HybridObject } from 'react-native-nitro-modules';
import type { Frame } from 'react-native-vision-camera';

import type { NativeFrameOptions } from './NativeFrameOptions';
import type { NativeImageOptions } from './NativeImageOptions';
import type { NativeLocation } from './NativeLocation';
import type { NativeResult } from './NativeResult';

/**
 * The loaded vision model, taxonomy and, when given, geomodel. `dispose()`
 * releases them.
 */
export interface NativeModel extends HybridObject<{
  ios: 'swift';
  android: 'kotlin';
}> {
  predictFrame(frame: Frame, options: NativeFrameOptions): NativeResult;
  predictImage(options: NativeImageOptions): Promise<NativeResult>;
  /**
   * The leaf taxa the geomodel expects at the location.
   */
  predictLocation(location: NativeLocation): Promise<NativeResult>;
}
