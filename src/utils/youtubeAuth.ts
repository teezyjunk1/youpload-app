import { localApi } from '@youpload/shared/client/utils/localApi';
import { setActiveChannelId } from '@youpload/shared/client/utils/activeChannel';
import { fetchYouTubeSchedule, type YouTubeScheduleInfo, type YouTubeScheduledItem } from '@youpload/shared/client/utils/youtubeSchedule';
import type { SessionChannel } from '@youpload/shared/client/store/accountStore';

export type { YouTubeScheduledItem, YouTubeScheduleInfo };

const SCHEDULE_CACHE_TTL = 5 * 60 * 1000;
const EXPIRY_MARGIN = 5 * 60 * 1000;

/** The access token and the channel it belongs to: uploads go there. */
let token: { value: string; expiresAt: number; channelId: string | null } | null = null;
let pendingToken: Promise<string | null> | null = null;
let scheduleCache: { data: YouTubeScheduleInfo; timestamp: number } | null = null;

export function clearToken(): void {
  token = null;
  scheduleCache = null;
}

/** Channel the current access token belongs to. */
export function getTokenChannelId(): string | null {
  return token?.channelId ?? null;
}

/** An access token for the active channel, or null when Google gave none. */
export async function getYouTubeAccessToken(): Promise<string | null> {
  if (token && Date.now() < token.expiresAt - EXPIRY_MARGIN) return token.value;
  pendingToken ??= (async () => {
    try {
      const res = await localApi('/api/youtube/token');
      if (res.ok) {
        const data = await res.json() as { accessToken: string; expiresIn: number; channel: { id: string } };
        token = { value: data.accessToken, expiresAt: Date.now() + data.expiresIn * 1000, channelId: data.channel.id };
      } else if (res.status === 401) {
        token = null;
      }
    } catch {
      /* the local server did not answer: an old token may still work */
    } finally {
      pendingToken = null;
    }
    return token && Date.now() < token.expiresAt ? token.value : null;
  })();
  return pendingToken;
}

export interface YouTubeSessionInfo {
  /** False when there is no channel yet, or Google ended the access to it. */
  connected: boolean;
  channel: SessionChannel | null;
  channels: SessionChannel[];
}

export async function getYouTubeSession(): Promise<YouTubeSessionInfo> {
  const res = await localApi('/api/youtube/session');
  if (!res.ok) throw new Error(`The local server answered ${res.status}`);
  return await res.json() as YouTubeSessionInfo;
}

export function clearScheduleCache(): void {
  scheduleCache = null;
}

/** Published and scheduled videos of the channel. Rejects when YouTube cannot be read. */
export async function getYouTubeScheduleInfo(forceRefresh = false): Promise<YouTubeScheduleInfo> {
  if (!forceRefresh && scheduleCache && Date.now() - scheduleCache.timestamp < SCHEDULE_CACHE_TTL) {
    return scheduleCache.data;
  }
  const accessToken = await getYouTubeAccessToken();
  if (!accessToken) throw new Error('YouTube is not connected');
  const data = await fetchYouTubeSchedule(accessToken, clearToken);
  scheduleCache = { data, timestamp: Date.now() };
  return data;
}

/** Work with another channel: everything on screen belongs to the old one, so start over. */
export function switchChannel(channelId: string): void {
  setActiveChannelId(channelId);
  window.location.assign('/menu');
}

/** Takes the access back from Google and forgets the channel. Templates and settings stay on this computer. */
export async function disconnectChannel(channelId: string): Promise<void> {
  const res = await localApi('/api/youtube/session', { method: 'DELETE', headers: { 'X-Youpload-Channel': channelId } });
  if (!res.ok) throw new Error('The channel could not be disconnected.');
}
