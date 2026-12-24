import "server-only";

/**
 * Tells open browsers that a trip changed. Listeners live in this process, so
 * the app must run as a single instance. That is the supported setup.
 */
type Listener = (version: number) => void;

const store = globalThis as { listifyListeners?: Map<string, Set<Listener>> };
const listeners = (store.listifyListeners ??= new Map());

export function subscribe(tripId: string, listener: Listener): () => void {
  let set = listeners.get(tripId);
  if (!set) listeners.set(tripId, (set = new Set()));
  set.add(listener);
  return () => {
    set.delete(listener);
    if (set.size === 0) listeners.delete(tripId);
  };
}

/** The message carries only a version number, never trip contents. */
export function publish(tripId: string, version: number) {
  for (const listener of listeners.get(tripId) ?? []) listener(version);
}

export function listenerCount(tripId: string): number {
  return listeners.get(tripId)?.size ?? 0;
}
