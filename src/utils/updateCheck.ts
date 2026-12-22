let pending: Promise<unknown> | null = null;
let startedAt = 0;

/**
 * One shared update check for the boot screen and MandatoryUpdateModal, so
 * startup does not hit GitHub twice. Calls within 15s reuse the same request.
 */
export function checkForUpdatesShared(): Promise<unknown> {
  const api = typeof window !== 'undefined' ? window.electronAPI : undefined;
  if (!api?.checkForUpdates) return Promise.resolve(null);
  if (pending && Date.now() - startedAt < 15_000) return pending;
  startedAt = Date.now();
  pending = api.checkForUpdates().catch(() => null);
  return pending;
}

// The update modal waits for the boot screen to finish, so the app shows its
// loading screen first and the update prompt appears over a ready interface.
let bootDone = false;
const bootListeners = new Set<() => void>();

export function markBootDone(): void {
  if (bootDone) return;
  bootDone = true;
  bootListeners.forEach((fn) => fn());
  bootListeners.clear();
}

export function onBootDone(fn: () => void): () => void {
  if (bootDone) {
    fn();
    return () => {};
  }
  bootListeners.add(fn);
  return () => bootListeners.delete(fn);
}
