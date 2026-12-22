import {
  SettingsSaveError,
  fetchUserSettings,
  saveUserSettings,
  type PersistedSettings,
} from '../utils/userSettingsApi';
import { mergeSettings, sameSettings } from './settingsMerge';

/**
 * Keeps a channel's settings and templates in step with the file the app's local
 * server stores them in ("the server" below).
 *
 * The last copy the server is known to have is remembered on this device (the
 * "base"). Changes that never reached the server, because the app was offline,
 * the save failed or the page closed too early, therefore stay visible as a
 * difference from the base and are merged and saved on the next load instead
 * of being overwritten by the older server copy. Nothing is saved before the
 * server copy was read once, so a fresh device cannot replace it with defaults.
 */

const BASE_KEY = 'upload-settings-synced';
const SAVE_DELAY_MS = 350;
const RETRY_DELAY_MS = 30_000;

export interface SettingsHost {
  normalize: (raw: PersistedSettings) => PersistedSettings;
  /** Current settings of this user, or null when another user is active now. */
  read: (userId: string) => PersistedSettings | null;
  apply: (userId: string, settings: PersistedSettings) => void;
  /** A message while changes are not saved, null once everything is. */
  status: (message: string | null) => void;
}

interface Sync {
  loaded: boolean;
  loading: boolean;
  /** Changed since the last save was sent. */
  dirty: boolean;
  saving: boolean;
  timer: number | null;
}

let host: SettingsHost | null = null;
const syncs = new Map<string, Sync>();

const LOCAL_ONLY = 'Your latest settings and templates could not be saved to disk. Youpload keeps trying.';

function readBases(): Record<string, PersistedSettings> {
  try {
    return JSON.parse(localStorage.getItem(BASE_KEY) || '{}') as Record<string, PersistedSettings>;
  } catch {
    return {};
  }
}

function storeBase(userId: string, settings: PersistedSettings): void {
  try {
    localStorage.setItem(BASE_KEY, JSON.stringify({ ...readBases(), [userId]: settings }));
  } catch {
    /* storage unavailable or full: the server copy wins on the next load */
  }
}

function arm(userId: string, sync: Sync, delay: number): void {
  if (sync.timer !== null) window.clearTimeout(sync.timer);
  sync.timer = window.setTimeout(() => void run(userId), delay);
}

const canRetry = (status: number) => status === 0 || status === 408 || status === 429 || status >= 500;

/** Reads the server copy if that has not happened yet, otherwise saves pending changes. */
function run(userId: string, options: { keepalive?: boolean } = {}): Promise<void> {
  const sync = syncs.get(userId);
  if (!sync) return Promise.resolve();
  if (sync.timer !== null) window.clearTimeout(sync.timer);
  sync.timer = null;
  return sync.loaded ? save(userId, sync, options) : load(userId, sync);
}

async function load(userId: string, sync: Sync): Promise<void> {
  if (sync.loading) return;
  sync.loading = true;
  try {
    const raw = await fetchUserSettings(userId);
    const local = host?.read(userId);
    if (syncs.get(userId) !== sync || !host || !local) return;
    sync.loaded = true;
    sync.dirty = false;
    host.status(null);

    let merged = local;
    let needsSave = true;
    if (raw) {
      const remote = host.normalize(raw);
      const base = readBases()[userId];
      merged = base ? mergeSettings(host.normalize(base), local, remote) : { ...remote };
      // Accounts older than smart tags have none stored: keep what this device has.
      if (!base && !raw.smartTagsConfig) merged.smartTagsConfig = local.smartTagsConfig;
      needsSave = !sameSettings(merged, remote);
      storeBase(userId, remote);
      host.apply(userId, merged);
    }
    if (needsSave) queueSettingsSave(userId);
  } catch (err) {
    if (syncs.get(userId) !== sync) return;
    const status = err instanceof SettingsSaveError ? err.status : 0;
    if (!canRetry(status)) return;
    if (sync.dirty) host?.status(LOCAL_ONLY);
    arm(userId, sync, RETRY_DELAY_MS);
  } finally {
    sync.loading = false;
  }
}

async function save(userId: string, sync: Sync, options: { keepalive?: boolean }): Promise<void> {
  const snapshot = host?.read(userId);
  if (!snapshot || !sync.dirty) return;
  // One save at a time, so an older one can never land after a newer one.
  if (sync.saving && !options.keepalive) return;
  sync.saving = true;
  sync.dirty = false;
  let error: unknown = null;
  try {
    await saveUserSettings(userId, snapshot, options);
    storeBase(userId, snapshot);
  } catch (err) {
    error = err;
  }
  sync.saving = false;
  if (syncs.get(userId) !== sync) return;
  if (sync.dirty) {
    arm(userId, sync, 0); // changed meanwhile: send the newer version
  } else if (!error) {
    host?.status(null);
  } else {
    sync.dirty = true;
    const status = error instanceof SettingsSaveError ? error.status : 0;
    if (canRetry(status)) {
      host?.status(LOCAL_ONLY);
      arm(userId, sync, RETRY_DELAY_MS);
    } else {
      // The server refused this content: sending it again unchanged will not help.
      host?.status(error instanceof Error ? error.message : 'Your settings could not be saved.');
    }
  }
}

export function connectSettingsSync(settingsHost: SettingsHost): void {
  host = settingsHost;
}

/** Starts syncing for a user who became active. */
export function loadSettings(userId: string): void {
  stopSettingsSync(userId);
  const sync: Sync = { loaded: false, loading: false, dirty: false, saving: false, timer: null };
  syncs.set(userId, sync);
  void load(userId, sync);
}

/** Call after every change; the current settings are read when the save is sent. */
export function queueSettingsSave(userId: string): void {
  const sync = syncs.get(userId);
  if (!sync) return;
  sync.dirty = true;
  if (sync.loaded && !sync.saving) arm(userId, sync, SAVE_DELAY_MS);
}

export function hasUnsavedSettings(userId: string): boolean {
  const sync = syncs.get(userId);
  return Boolean(sync && (sync.dirty || sync.saving));
}

/** Tries again right away everything that waits. */
export function retrySettingsSync(): void {
  for (const userId of syncs.keys()) void run(userId);
}

/** Stops syncing for a user who signed out. Unsaved changes are merged at the next sign-in. */
export function stopSettingsSync(userId: string): void {
  const sync = syncs.get(userId);
  if (!sync) return;
  if (sync.timer !== null) window.clearTimeout(sync.timer);
  syncs.delete(userId);
  host?.status(null);
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', retrySettingsSync);
  // Not `beforeunload`: the page stays open when the user cancels that one.
  window.addEventListener('pagehide', () => {
    for (const [userId, sync] of syncs) if (sync.loaded) void run(userId, { keepalive: true });
  });
}
