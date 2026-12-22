export interface YouTubeScheduledItem {
  id: string;
  title: string;
  thumbnail: string;
  publishAt: string;
  publishedAt?: string;
  privacyStatus: string;
}

export interface YouTubeScheduleInfo {
  latestVideoDate: string | null;
  latestScheduledDate: string | null;
  scheduledDates: string[];
  publishedDates: string[];
  occupiedDates: string[];
  scheduledVideos: YouTubeScheduledItem[];
  publishedVideos: YouTubeScheduledItem[];
}

export function emptyYouTubeScheduleInfo(): YouTubeScheduleInfo {
  return {
    latestVideoDate: null,
    latestScheduledDate: null,
    scheduledDates: [],
    publishedDates: [],
    occupiedDates: [],
    scheduledVideos: [],
    publishedVideos: [],
  };
}

interface VideoItem {
  id?: string;
  snippet?: {
    title?: string;
    publishedAt?: string;
    thumbnails?: { default?: { url?: string }; medium?: { url?: string }; high?: { url?: string } };
  };
  status?: { publishAt?: string; privacyStatus?: string };
}

const API = 'https://www.googleapis.com/youtube/v3';
const MAX_VIDEOS = 200;

/**
 * Reads what is published and scheduled on the channel. Throws when YouTube
 * cannot be read: an empty answer must only ever mean an empty channel,
 * otherwise the scheduler would treat every taken day as free.
 */
export async function fetchYouTubeSchedule(token: string, onUnauthorized: () => void): Promise<YouTubeScheduleInfo> {
  const get = async <T>(path: string): Promise<T> => {
    const res = await fetch(`${API}/${path}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      console.error('[Youpload] YouTube schedule lookup failed:', err);
      if (res.status === 401) onUnauthorized();
      throw new Error(`YouTube schedule lookup failed (HTTP ${res.status})`);
    }
    return res.json() as Promise<T>;
  };

  const channel = await get<{ items?: { contentDetails?: { relatedPlaylists?: { uploads?: string } } }[] }>(
    'channels?part=contentDetails&mine=true',
  );
  const uploadsPlaylistId = channel.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
  if (!uploadsPlaylistId) return emptyYouTubeScheduleInfo();

  const found = new Set<string>();
  let pageToken: string | undefined;
  do {
    const query = new URLSearchParams({ part: 'contentDetails', maxResults: '50', playlistId: uploadsPlaylistId });
    if (pageToken) query.set('pageToken', pageToken);
    let page: { items?: { contentDetails?: { videoId?: string } }[]; nextPageToken?: string };
    try {
      page = await get(`playlistItems?${query.toString()}`);
    } catch (err) {
      // A channel that never uploaded has no uploads playlist yet.
      if (found.size === 0 && err instanceof Error && err.message.includes('HTTP 404')) return emptyYouTubeScheduleInfo();
      throw err;
    }
    for (const item of page.items || []) if (item.contentDetails?.videoId) found.add(item.contentDetails.videoId);
    pageToken = page.nextPageToken || undefined;
  } while (pageToken && found.size < MAX_VIDEOS);

  const ids = Array.from(found);
  const videos: VideoItem[] = [];
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50);
    const data = await get<{ items?: VideoItem[] }>(`videos?part=snippet,status&id=${encodeURIComponent(chunk.join(','))}`);
    videos.push(...(data.items || []));
  }
  return buildSchedule(videos);
}

function buildSchedule(videos: VideoItem[]): YouTubeScheduleInfo {
  const now = Date.now();
  const scheduledVideos: YouTubeScheduledItem[] = [];
  const publishedVideos: YouTubeScheduledItem[] = [];
  const ms = (value: string | undefined) => (value ? new Date(value).getTime() : NaN);

  for (const item of videos) {
    const publishAt = item.status?.publishAt;
    const publishedAt = item.snippet?.publishedAt;
    const thumbnails = item.snippet?.thumbnails;
    const entry = {
      id: item.id || '',
      title: item.snippet?.title || 'YouTube Video',
      thumbnail: thumbnails?.medium?.url || thumbnails?.default?.url || thumbnails?.high?.url || '',
      privacyStatus: item.status?.privacyStatus || 'private',
      publishedAt,
    };
    if (publishAt && ms(publishAt) > now) {
      scheduledVideos.push({ ...entry, publishAt });
    } else if (publishedAt && !Number.isNaN(ms(publishedAt))) {
      publishedVideos.push({ ...entry, publishAt: publishAt || publishedAt });
    }
  }

  scheduledVideos.sort((a, b) => ms(a.publishAt) - ms(b.publishAt));
  publishedVideos.sort((a, b) => ms(b.publishedAt || b.publishAt) - ms(a.publishedAt || a.publishAt));

  const iso = (value: string) => new Date(value).toISOString();
  const scheduledDates = scheduledVideos.map((video) => iso(video.publishAt));
  const publishedDates = publishedVideos.map((video) => iso(video.publishedAt!));
  const latestScheduledDate = scheduledDates[scheduledDates.length - 1] || null;

  return {
    latestVideoDate: latestScheduledDate || publishedDates[0] || null,
    latestScheduledDate,
    scheduledDates,
    publishedDates,
    occupiedDates: Array.from(new Set([...scheduledDates, ...publishedDates])),
    scheduledVideos,
    publishedVideos,
  };
}
