import { factory } from './factory';
import type { CameraLogEvent } from './specs/CameraLogEvent';
import type { ListenerSubscription } from './specs/ListenerSubscription';

/**
 * Adds a listener for the lines the native side logs. Android only: on iOS the
 * listener is never called. Call `remove()` on the returned subscription to
 * stop it.
 */
export function addLogListener(
  callback: (event: CameraLogEvent) => void,
): ListenerSubscription {
  return factory.addOnLogListener(callback);
}
