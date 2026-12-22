import {
  getYouTubeAccessToken,
  getYouTubeScheduleInfo,
  clearScheduleCache,
  type YouTubeScheduleInfo,
} from '@app/utils/youtubeAuth';

/**
 * Studio dashboard data (schedule + channel stats), cached per user in memory
 * and localStorage. The dashboard shows the cached copy instantly and only
 * re-fetches from YouTube when the user presses "Refresh", when there is no
 * cache yet, after an upload marked it stale, or once the copy is older than
 * CACHE_TTL_MS (then it is shown instantly and refreshed in the background).
 */

export interface ChannelStats {
  subs?: string;
  views?: string;
  videos?: string;
}

export interface DashboardData {
  schedule: YouTubeScheduleInfo | null;
  stats: ChannelStats | null;
  updatedAt: number;
  stale?: boolean;
}

const STORAGE_PREFIX = 'yp_dashboard_v1_';
/** How long a cached dashboard counts as fresh before YouTube is queried again. */
export const CACHE_TTL_MS = 10 * 60 * 1000;
const memory = new Map<string, DashboardData>();
const inflight = new Map<string, Promise<DashboardData>>();

function storageKey(userKey: string) {
  return `${STORAGE_PREFIX}${userKey}`;
}

function withExpiry(data: DashboardData): DashboardData {
  const expired = !data.updatedAt || Date.now() - data.updatedAt > CACHE_TTL_MS;
  return expired && !data.stale ? { ...data, stale: true } : data;
}

export function readDashboardCache(userKey: string): DashboardData | null {
  const mem = memory.get(userKey);
  if (mem) return withExpiry(mem);
  try {
    const raw = localStorage.getItem(storageKey(userKey));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DashboardData;
    memory.set(userKey, parsed);
    return withExpiry(parsed);
  } catch {
    return null;
  }
}

function writeDashboardCache(userKey: string, data: DashboardData) {
  memory.set(userKey, data);
  try {
    localStorage.setItem(storageKey(userKey), JSON.stringify(data));
  } catch {
    // Storage full or unavailable: memory cache still works for this session.
  }
}

/** Mark every cached dashboard as stale (e.g. after new videos were scheduled). */
export function markDashboardStale() {
  for (const [key, value] of memory) memory.set(key, { ...value, stale: true });
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(STORAGE_PREFIX)) continue;
      const raw = localStorage.getItem(key);
      if (raw) localStorage.setItem(key, JSON.stringify({ ...JSON.parse(raw), stale: true }));
    }
  } catch {
    // ignore
  }
}

async function fetchChannelStats(): Promise<ChannelStats | null> {
  const token = await getYouTubeAccessToken();
  if (!token) return null;
  const res = await fetch('https://www.googleapis.com/youtube/v3/channels?part=statistics&mine=true', {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return null;
  const data = await res.json();
  const st = data.items?.[0]?.statistics;
  return st ? { subs: st.subscriberCount, views: st.viewCount, videos: st.videoCount } : null;
}

/** Fetch fresh schedule + stats from YouTube and store them. Concurrent calls share one request. */
export function fetchDashboard(userKey: string): Promise<DashboardData> {
  const existing = inflight.get(userKey);
  if (existing) return existing;

  const previous = readDashboardCache(userKey);
  const job = (async () => {
    clearScheduleCache();
    const [scheduleResult, statsResult] = await Promise.allSettled([
      getYouTubeScheduleInfo(true),
      fetchChannelStats(),
    ]);
    if (scheduleResult.status === 'rejected') throw scheduleResult.reason;
    const data: DashboardData = {
      schedule: scheduleResult.value,
      stats: statsResult.status === 'fulfilled' && statsResult.value ? statsResult.value : previous?.stats ?? null,
      updatedAt: Date.now(),
    };
    writeDashboardCache(userKey, data);
    return data;
  })().finally(() => inflight.delete(userKey));

  inflight.set(userKey, job);
  return job;
}

/** Warm the cache if it is empty or stale (used by the desktop boot screen). */
export async function prefetchDashboard(userKey: string): Promise<void> {
  const cached = readDashboardCache(userKey);
  if (cached && !cached.stale) return;
  await fetchDashboard(userKey);
}
