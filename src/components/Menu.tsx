import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Reveal } from '@youpload/shared/client/components/ui/Reveal';
import { useSettingsStore } from '../store/settingsStore';
import { PublishingCalendar } from '@youpload/shared/client/components/Menu/PublishingCalendar';
import { formatReleaseTime } from '@youpload/shared/client/components/Menu/releaseFormat';
import type { YouTubeScheduleInfo } from '../utils/youtubeAuth';
import { readDashboardCache, fetchDashboard, type ChannelStats } from '@youpload/shared/client/components/Menu/dashboardCache';
import { PageHeader } from '@youpload/shared/client/components/ui/PageHeader';
import { UploadCloud } from './ui/icons';

const UPLOAD_BTN =
  'inline-flex items-center gap-2.5 h-12 px-6 rounded-control bg-accent text-ink text-base font-medium border border-ink btn-lift';

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="p-6">
      <p className="text-base text-muted">{label}</p>
      <p className="mt-2 text-4xl font-medium font-heading tracking-[-0.01em] tabular-nums text-white">{value}</p>
    </div>
  );
}

export function MenuPage() {
  const {
    channelTitle,
    userId,
    isAuthenticated,
  } = useSettingsStore();

  const cacheKey = userId || 'anonymous';
  const initialCache = isAuthenticated ? readDashboardCache(cacheKey) : null;
  const [scheduleInfo, setScheduleInfo] = useState<YouTubeScheduleInfo | null>(initialCache?.schedule ?? null);
  const [stats, setStats] = useState<ChannelStats | null>(initialCache?.stats ?? null);
  const [updatedAt, setUpdatedAt] = useState<number | null>(initialCache?.updatedAt ?? null);
  const [scheduleLoading, setScheduleLoading] = useState(false);
  const [scheduleError, setScheduleError] = useState<string | null>(null);

  // Schedule + channel stats come from a per-user cache. YouTube is only
  // queried when there is no cache yet, the cache is older than its TTL,
  // an upload marked it stale, or the user presses Refresh on the calendar.
  const loadSchedule = useCallback(async () => {
    if (!isAuthenticated) return;
    setScheduleLoading(true);
    setScheduleError(null);
    try {
      const data = await fetchDashboard(cacheKey);
      setScheduleInfo(data.schedule);
      setStats(data.stats);
      setUpdatedAt(data.updatedAt);
    } catch (err) {
      console.error('[Menu] Failed to fetch schedule:', err);
      setScheduleError('Could not load your schedule from YouTube.');
    } finally {
      setScheduleLoading(false);
    }
  }, [isAuthenticated, cacheKey]);

  useEffect(() => {
    if (!isAuthenticated) return;
    const cached = readDashboardCache(cacheKey);
    if (cached) {
      setScheduleInfo(cached.schedule);
      setStats(cached.stats);
      setUpdatedAt(cached.updatedAt);
      if (!cached.stale) return;
    }
    void loadSchedule();
  }, [isAuthenticated, cacheKey, loadSchedule]);

  // While the dashboard stays open, refresh once the cached copy expires
  // (checked when the window regains focus and every minute).
  useEffect(() => {
    if (!isAuthenticated) return;
    const refreshIfExpired = () => {
      if (document.visibilityState !== 'visible') return;
      const cached = readDashboardCache(cacheKey);
      if (!cached || cached.stale) void loadSchedule();
    };
    window.addEventListener('focus', refreshIfExpired);
    document.addEventListener('visibilitychange', refreshIfExpired);
    const timer = window.setInterval(refreshIfExpired, 60 * 1000);
    return () => {
      window.removeEventListener('focus', refreshIfExpired);
      document.removeEventListener('visibilitychange', refreshIfExpired);
      window.clearInterval(timer);
    };
  }, [isAuthenticated, cacheKey, loadSchedule]);

  const scheduled = scheduleInfo?.scheduledVideos ?? [];
  const nextRelease = scheduled[0] ?? null;
  const laterReleases = scheduled.slice(1, 6);
  const moreCount = Math.max(0, scheduled.length - 6);

  const formatCount = (v?: string) => (v ? parseInt(v, 10).toLocaleString('en-US') : '—');

  return (
    <div className="w-full select-text font-sans">
    <PageHeader
      title="Studio"
      description={channelTitle ?? undefined}
      actions={
        <Link to="/upload" className={UPLOAD_BTN}>
          <UploadCloud size={20} />
          Upload beats
        </Link>
      }
    />

    {/* CHANNEL NUMBERS */}
    <Reveal index={1}>
    <section className="grid grid-cols-3 rounded-card bg-surface border border-line [&>*+*]:border-line [&>*+*]:border-l mb-6">
      <Stat label="Subscribers" value={formatCount(stats?.subs)} />
      <Stat label="Views" value={formatCount(stats?.views)} />
      <Stat label="Videos" value={formatCount(stats?.videos)} />
    </section>
    </Reveal>

    {/* NEXT RELEASE */}
    <Reveal index={2}>
    {scheduleLoading && !scheduleInfo ? (
      <div className="h-32 rounded-card bg-surface border border-line animate-pulse mb-6" />
    ) : nextRelease ? (
      <section className="flex flex-col sm:flex-row sm:items-center gap-5 p-6 rounded-card bg-surface border border-line mb-6">
        {nextRelease.thumbnail ? (
          <img src={nextRelease.thumbnail} alt="" className="w-40 aspect-video rounded-control object-cover shrink-0" />
        ) : (
          <div className="w-40 aspect-video rounded-control bg-ink shrink-0" />
        )}
        <div className="min-w-0 flex-1">
          <p className="text-base text-muted">Next release</p>
          <p className="mt-1 text-2xl font-medium tracking-tight text-white">{formatReleaseTime(nextRelease.publishAt)}</p>
          <p className="mt-1 text-base text-muted truncate" title={nextRelease.title}>{nextRelease.title}</p>
        </div>
      </section>
    ) : (
      <section className="rounded-card border border-dashed border-line px-6 py-10 text-center mb-6">
        <p className="text-2xl font-medium tracking-tight text-white">Nothing scheduled yet</p>
        <p className="mt-2 text-base text-muted max-w-md mx-auto">
          Drop your beats and pick release times. They show up here and in the calendar below.
        </p>
      </section>
    )}
    </Reveal>

    {/* LATER RELEASES (only when there is more than the next one) */}
    {laterReleases.length > 0 && (
      <Reveal index={3}>
      <section className="rounded-card bg-surface border border-line overflow-hidden mb-6">
        <h2 className="px-6 py-4 text-lg font-medium text-white border-b border-line">
          After that
        </h2>
        <ul className="divide-y divide-line-soft">
          {laterReleases.map((video) => (
            <li key={video.id || video.publishAt} className="flex items-center gap-4 px-6 py-3.5">
              {video.thumbnail ? (
                <img src={video.thumbnail} alt="" className="w-16 h-9 rounded-control object-cover shrink-0" />
              ) : (
                <div className="w-16 h-9 rounded-control bg-inset shrink-0" />
              )}
              <p className="flex-1 min-w-0 text-base text-white truncate" title={video.title}>
                {video.title}
              </p>
              <span className="text-base text-muted shrink-0">
                {formatReleaseTime(video.publishAt)}
              </span>
            </li>
          ))}
          {moreCount > 0 && (
            <li className="px-6 py-3.5">
              <a href="#calendar" className="text-sm font-medium text-muted hover:text-white">
                {moreCount} more in the calendar
              </a>
            </li>
          )}
        </ul>
      </section>
      </Reveal>
    )}

    {/* CALENDAR */}
    <Reveal index={4}>
    <div id="calendar" className="scroll-mt-6">
      <PublishingCalendar
        scheduleInfo={scheduleInfo}
        loading={scheduleLoading}
        errorMessage={scheduleError}
        onDismissError={() => setScheduleError(null)}
        onRefresh={() => void loadSchedule()}
        updatedAt={updatedAt}
      />
    </div>
    </Reveal>
    </div>
  );
}
