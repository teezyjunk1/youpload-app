import { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import type { YouTubeScheduleInfo, YouTubeScheduledItem } from '@app/utils/youtubeAuth';
import {
  toDateKey,
  formatMonthLabel,
  shiftMonth,
  getCalendarGrid,
  sameCalendarDay,
} from '../Upload/BulkReport';
import { formatReleaseClock, openExternalLink } from './releaseFormat';
import { useSettingsStore } from '@app/store/settingsStore';
import { dayKeyInZone, zoneNowAsLocalDate } from '../../utils/zonedTime';

interface PublishingCalendarProps {
  scheduleInfo: YouTubeScheduleInfo | null;
  loading?: boolean;
  errorMessage?: string | null;
  onDismissError?: () => void;
  onRefresh?: () => void;
  updatedAt?: number | null;
}

export function PublishingCalendar({
  scheduleInfo,
  loading = false,
  errorMessage,
  onDismissError,
  onRefresh,
  updatedAt,
}: PublishingCalendarProps) {
  const navigate = useNavigate();
  const timezone = useSettingsStore((state) => state.timezone);

  const [currentMonth, setCurrentMonth] = useState<Date>(() => zoneNowAsLocalDate(timezone));
  const [selectedDayDate, setSelectedDayDate] = useState<Date | null>(null);

  // Handle ESC for modal
  useEffect(() => {
    if (!selectedDayDate) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedDayDate(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedDayDate]);

  const scheduledByDay = useMemo(() => {
    const map = new Map<string, YouTubeScheduledItem[]>();
    for (const item of scheduleInfo?.scheduledVideos ?? []) {
      const key = dayKeyInZone(item.publishAt, timezone);
      if (!key) continue;
      map.set(key, [...(map.get(key) || []), item]);
    }
    return map;
  }, [scheduleInfo?.scheduledVideos, timezone]);

  const publishedByDay = useMemo(() => {
    const map = new Map<string, YouTubeScheduledItem[]>();
    for (const item of scheduleInfo?.publishedVideos ?? []) {
      const key = dayKeyInZone(item.publishedAt || item.publishAt, timezone);
      if (!key) continue;
      map.set(key, [...(map.get(key) || []), item]);
    }
    return map;
  }, [scheduleInfo?.publishedVideos, timezone]);

  const todayNow = useMemo(() => zoneNowAsLocalDate(timezone), [timezone]);
  const todayKey = useMemo(() => toDateKey(todayNow), [todayNow]);

  // Only render rows that contain days of the viewed month
  const grid = useMemo(() => {
    const full = getCalendarGrid(currentMonth);
    const targetMonth = currentMonth.getMonth();
    const hasRow6 = full.slice(35, 42).some((d) => d.getMonth() === targetMonth);
    if (!hasRow6) {
      const hasRow5 = full.slice(28, 35).some((d) => d.getMonth() === targetMonth);
      return hasRow5 ? full.slice(0, 35) : full.slice(0, 28);
    }
    return full;
  }, [currentMonth]);

  const weekdayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  const isCurrentMonth =
    currentMonth.getFullYear() === todayNow.getFullYear() &&
    currentMonth.getMonth() === todayNow.getMonth();

  const selectedDayVideos = useMemo(() => {
    if (!selectedDayDate) return { scheduled: [], published: [] };
    const key = toDateKey(selectedDayDate);
    return {
      scheduled: scheduledByDay.get(key) || [],
      published: publishedByDay.get(key) || [],
    };
  }, [selectedDayDate, scheduledByDay, publishedByDay]);

  const navBtn =
    'grid h-8 w-8 place-items-center rounded-control border border-line bg-surface text-white hover:bg-accent hover:text-ink transition-colors cursor-pointer hover:border-white';

  return (
    <div className="w-full rounded-card bg-surface border border-line p-5 sm:p-6 relative overflow-hidden font-sans">
      {/* HEADER: title, month switcher, legend */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
        <div>
          <h2 className="text-lg sm:text-xl font-medium text-white tracking-tight">Release calendar</h2>
          <p className="text-xs text-muted mt-0.5">
            Synced from your YouTube channel{updatedAt ? ` · updated ${new Date(updatedAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}` : ''}. Click a day to see its videos.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCurrentMonth((prev) => shiftMonth(prev, -1))}
            className={navBtn}
            aria-label="Previous month"
          >
            <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <h3 className="text-sm sm:text-base font-medium text-white min-w-[120px] text-center capitalize">
            {formatMonthLabel(currentMonth)}
          </h3>
          <button
            type="button"
            onClick={() => setCurrentMonth((prev) => shiftMonth(prev, 1))}
            className={navBtn}
            aria-label="Next month"
          >
            <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
            </svg>
          </button>
          {!isCurrentMonth && (
            <button
              type="button"
              onClick={() => setCurrentMonth(zoneNowAsLocalDate(timezone))}
              className="ml-1 px-3 py-1 rounded-control text-sm font-medium bg-surface hover:bg-accent text-white hover:text-ink border border-line transition-colors cursor-pointer hover:border-white"
            >
              Today
            </button>
          )}
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className={`${navBtn} ml-1 disabled:opacity-50 disabled:cursor-wait`}
              aria-label="Refresh from YouTube"
              title="Refresh from YouTube"
            >
              <svg className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h5M20 20v-5h-5M5.5 15a7 7 0 0012.2 2.5M18.5 9A7 7 0 006.3 6.5" />
              </svg>
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4 text-xs text-muted mb-3">
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-accent" />
          Scheduled
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-subtle" />
          Published
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-white" />
          Today
        </span>
      </div>

      {errorMessage && (
        <div className="mb-3 px-3 py-2.5 rounded-control bg-inset border border-accent/40 text-white text-xs font-normal flex items-center justify-between">
          <span>{errorMessage}</span>
          <div className="flex items-center gap-2">
            {onRefresh && (
              <button type="button" onClick={onRefresh} className="underline cursor-pointer">
                Try again
              </button>
            )}
            {onDismissError && (
              <button type="button" onClick={onDismissError} className="font-medium px-2 cursor-pointer" aria-label="Dismiss">
                ✕
              </button>
            )}
          </div>
        </div>
      )}

      {/* CALENDAR GRID */}
      <div className="relative z-10">
        <div className="grid grid-cols-7 text-center text-xs font-medium text-muted pb-1.5">
          {weekdayLabels.map((day) => (
            <div key={day}>{day}</div>
          ))}
        </div>

        <div className="grid grid-cols-7 rounded-control overflow-hidden border-l border-t border-line-soft">
          {grid.map((day) => {
            const dayKey = toDateKey(day);
            if (day.getMonth() !== currentMonth.getMonth()) {
              return <div key={dayKey} className="min-h-[64px] border-r border-b border-line-soft" aria-hidden="true" />;
            }

            const isToday = dayKey === todayKey;
            const scheduledVids = scheduledByDay.get(dayKey) || [];
            const publishedVids = publishedByDay.get(dayKey) || [];
            const hasScheduled = scheduledVids.length > 0;
            const hasPublished = publishedVids.length > 0;
            const isSelected = selectedDayDate && sameCalendarDay(day, selectedDayDate);

            const tone = isSelected ? 'bg-white/[0.06]' : 'hover:bg-white/[0.04]';

            const label = hasScheduled
              ? scheduledVids.length > 1
                ? `${scheduledVids.length} scheduled`
                : formatReleaseClock(scheduledVids[0].publishAt, timezone)
              : hasPublished
              ? publishedVids.length > 1
                ? `✓ ${publishedVids.length} published`
                : '✓ Published'
              : '';
            const title = hasScheduled && scheduledVids.length === 1
              ? scheduledVids[0].title
              : !hasScheduled && hasPublished && publishedVids.length === 1
              ? publishedVids[0].title
              : '';

            return (
              <button
                key={dayKey}
                type="button"
                onClick={() => setSelectedDayDate(day)}
                className={`min-h-[64px] p-1.5 sm:p-2 text-left flex flex-col gap-1 overflow-hidden border-r border-b border-line-soft transition-colors cursor-pointer ${tone}`}
                aria-label={`${day.toDateString()}${label ? ` — ${label}` : ''}`}
              >
                <span
                  className={`inline-flex h-5 min-w-5 items-center justify-center self-start rounded-full px-1 text-xs tabular-nums font-medium ${
                    isToday ? 'bg-white text-ink' : hasScheduled || hasPublished ? 'text-white' : 'text-subtle'
                  }`}
                >
                  {day.getDate()}
                </span>
                {label && (
                  <span
                    className={`self-start max-w-full truncate rounded-full px-1.5 py-px text-xs font-medium leading-tight ${
                      hasScheduled ? 'bg-accent text-ink' : 'text-muted'
                    }`}
                  >
                    {label}
                  </span>
                )}
                {title && (
                  <span className="hidden md:block text-xs leading-tight truncate text-muted" title={title}>
                    {title}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* DAY DETAIL MODAL */}
      {selectedDayDate && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/75 animate-fade-in select-none"
          onClick={() => setSelectedDayDate(null)}
        >
          <div
            className="w-full max-w-lg rounded-card bg-surface border border-line p-6 sm:p-8 relative overflow-hidden select-text font-sans"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4 mb-6 pb-4 border-b border-line">
              <div>
                <h3 className="text-xl sm:text-2xl font-medium text-white tracking-tight mt-0.5">
                  {selectedDayDate.toLocaleDateString('en-US', {
                    weekday: 'long',
                    month: 'long',
                    day: 'numeric',
                    year: 'numeric',
                  })}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDayDate(null)}
                className="w-8 h-8 rounded-full bg-inset hover:bg-accent text-white hover:text-ink border border-line flex items-center justify-center font-medium transition-colors cursor-pointer hover:border-white"
              >
                ✕
              </button>
            </div>

            {/* Content: Scheduled / Published / Open */}
            <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-1 custom-scrollbar">
              {/* SCHEDULED VIDEOS */}
              {selectedDayVideos.scheduled.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-accent" />
                    <h4 className="text-sm font-medium text-white">
                      Scheduled ({selectedDayVideos.scheduled.length})
                    </h4>
                  </div>

                  <div className="space-y-2.5">
                    {selectedDayVideos.scheduled.map((video) => (
                      <div
                        key={video.id || video.publishAt}
                        className="p-3 rounded-control bg-inset flex items-center gap-3"
                      >
                        {video.thumbnail ? (
                          <img
                            src={video.thumbnail}
                            alt={video.title}
                            className="w-20 h-12 rounded-control object-cover bg-surface shrink-0"
                          />
                        ) : (
                          <div className="w-20 h-12 rounded-control bg-surface flex items-center justify-center text-white text-xs shrink-0">
                            🎬
                          </div>
                        )}

                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-white leading-snug line-clamp-2">
                            {video.title}
                          </p>
                          <div className="flex flex-wrap items-center gap-2 mt-1.5 text-xs">
                            <span className="px-2 py-0.5 rounded-full bg-accent text-ink tabular-nums font-medium text-xs">
                              {formatReleaseClock(video.publishAt, timezone)}
                            </span>
                            <span className="text-subtle">•</span>
                            <span className="text-muted text-xs font-medium capitalize">
                              {video.privacyStatus || 'Private'}
                            </span>
                          </div>
                        </div>

                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* PUBLISHED VIDEOS */}
              {selectedDayVideos.published.length > 0 && (
                <div className="space-y-3 pt-2">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-subtle" />
                    <h4 className="text-sm font-medium text-white">
                      Published ({selectedDayVideos.published.length})
                    </h4>
                  </div>

                  <div className="space-y-2.5">
                    {selectedDayVideos.published.map((video) => (
                      <div
                        key={video.id || video.publishedAt}
                        className="p-3 rounded-control bg-inset flex items-center gap-3"
                      >
                        {video.thumbnail ? (
                          <img
                            src={video.thumbnail}
                            alt={video.title}
                            className="w-20 h-12 rounded-control object-cover bg-surface shrink-0"
                          />
                        ) : (
                          <div className="w-20 h-12 rounded-control bg-surface flex items-center justify-center text-white text-xs shrink-0">
                            ✓
                          </div>
                        )}

                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-white leading-snug line-clamp-2">
                            {video.title}
                          </p>
                          <div className="flex items-center gap-2 mt-1.5 text-xs">
                            <span className="px-2 py-0.5 rounded-full bg-raised text-muted font-medium text-xs">
                              Published
                            </span>
                          </div>
                        </div>

                        {video.id && (
                          <button
                            type="button"
                            onClick={() => openExternalLink(`https://www.youtube.com/watch?v=${video.id}`)}
                            className="px-3 h-8 inline-flex items-center rounded-control border border-line text-white hover:bg-white hover:text-ink hover:border-white text-sm font-medium shrink-0 cursor-pointer transition-colors"
                            title="Watch on YouTube"
                          >
                            Watch ↗
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* OPEN DAY / NO VIDEOS */}
              {selectedDayVideos.scheduled.length === 0 && selectedDayVideos.published.length === 0 && (
                <div className="p-8 rounded-control bg-inset text-center flex flex-col items-center justify-center">
                  <div className="w-12 h-12 rounded-card bg-surface border border-line flex items-center justify-center text-xl mb-3">
                    📅
                  </div>
                  <h4 className="text-base font-medium text-white mb-1">Nothing on this day</h4>
                  <p className="text-xs text-muted max-w-sm mb-6">
                    No videos are scheduled or published on this date.
                  </p>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedDayDate(null);
                      navigate('/upload');
                    }}
                    className="px-5 py-2.5 rounded-control bg-accent text-ink font-medium text-sm border border-ink btn-lift transition-all cursor-pointer"
                  >
                    Upload beats
                  </button>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="mt-6 pt-4 border-t border-line flex items-center justify-between">
              <span />

              <button
                type="button"
                onClick={() => setSelectedDayDate(null)}
                className="px-4 py-2 rounded-control bg-inset hover:bg-accent text-white hover:text-ink border border-line text-sm font-medium transition-colors cursor-pointer hover:border-white"
              >
                Close
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
