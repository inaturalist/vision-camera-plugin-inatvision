/**
 * A subscription to a listener. Call `remove()` to stop it, for example in the
 * cleanup function of a `useEffect`.
 */
export interface ListenerSubscription {
  remove: () => void;
}
