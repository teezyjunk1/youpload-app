import type { SettingsState } from '@app/types';
import { localApi } from './localApi';

export type PersistedSettings = Pick<
  SettingsState,
  | 'resolution'
  | 'frequency'
  | 'templates'
  | 'smartTagsConfig'
  | 'channelTitle'
  | 'channelThumbnail'
  | 'lastUploadDate'
  | 'scheduledHour'
  | 'scheduledMinute'
  | 'timezone'
  | 'quality'
  | 'audioQuality'
>;

/** A request the server answered with an error; `status` is 0 when there was no usable answer. */
export class SettingsSaveError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'SettingsSaveError';
    this.status = status;
  }
}

async function api<T>(url: string, options: RequestInit = {}): Promise<T> {
  const resp = await localApi(url, {
    headers: { 'Content-Type': 'application/json', ...options.headers },
    ...options,
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new SettingsSaveError((data as { error?: string }).error || `Request failed (${resp.status})`, resp.status);
  }
  return data as T;
}

export async function fetchUserSettings(userId: string): Promise<(PersistedSettings & { updatedAt?: string }) | null> {
  const { settings } = await api<{ settings: (PersistedSettings & { updatedAt?: string }) | null }>(
    `/api/user-settings/${encodeURIComponent(userId)}`
  );
  return settings;
}

export async function saveUserSettings(
  userId: string,
  settings: PersistedSettings,
  options: { keepalive?: boolean } = {}
): Promise<void> {
  const body = JSON.stringify({ settings });
  await api(`/api/user-settings/${encodeURIComponent(userId)}`, {
    method: 'PUT',
    body,
    // keepalive lets the request outlive the page; browsers reject it above 64 KiB.
    keepalive: Boolean(options.keepalive) && new Blob([body]).size < 60_000,
  });
}
