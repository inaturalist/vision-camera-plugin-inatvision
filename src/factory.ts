import { NitroModules } from 'react-native-nitro-modules';

import type { InatVisionFactory } from './specs/InatVisionFactory.nitro';

export const factory =
  NitroModules.createHybridObject<InatVisionFactory>('InatVisionFactory');
