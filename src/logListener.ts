import { NativeEventEmitter } from 'react-native';
import type { EmitterSubscription } from 'react-native';

import { VisionCameraPluginInatVision } from './nativeModule';
import type { CameraLogEvent } from './specs/CameraLogEvent';

let eventListener: null | EmitterSubscription = null;

/**
 *  Adds a listener for the camera log event
 */
export function addLogListener(
  callback: (event: CameraLogEvent) => void,
): void {
  // Remove the previous listener if it exists
  if (eventListener) {
    eventListener.remove();
  }
  // Register the listener
  const eventEmitter = new NativeEventEmitter(VisionCameraPluginInatVision);
  eventListener = eventEmitter.addListener('CameraLog', (event) => {
    callback(event);
  });
}

/**
 *  Removes the listener
 */
export function removeLogListener(): void {
  // Remove the listener if it exists
  if (!eventListener) {
    return;
  }
  eventListener.remove();
  eventListener = null;
}
