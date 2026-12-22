/**
 * The YouTube channel this window works with. Sent as X-Youpload-Channel to the
 * local server, which falls back to the last used channel when it is unknown.
 */
const ACTIVE_CHANNEL_KEY = 'youpload_active_channel';
export const CHANNEL_HEADER = 'X-Youpload-Channel';

function readChannel(storage: () => Storage): string | null {
  try {
    const value = storage().getItem(ACTIVE_CHANNEL_KEY);
    return value && /^[\w-]{3,64}$/.test(value) ? value : null;
  } catch {
    return null;
  }
}

export function getActiveChannelId(): string | null {
  const own = readChannel(() => sessionStorage);
  if (own) return own;
  const last = readChannel(() => localStorage);
  if (last) {
    try {
      sessionStorage.setItem(ACTIVE_CHANNEL_KEY, last);
    } catch {
      /* storage unavailable */
    }
  }
  return last;
}

export function setActiveChannelId(channelId: string | null): void {
  for (const storage of [() => sessionStorage, () => localStorage]) {
    try {
      if (channelId) storage().setItem(ACTIVE_CHANNEL_KEY, channelId);
      else storage().removeItem(ACTIVE_CHANNEL_KEY);
    } catch {
      /* storage unavailable */
    }
  }
}
