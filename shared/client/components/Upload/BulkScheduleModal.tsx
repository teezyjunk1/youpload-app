import { useState, useEffect, useRef } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { getYouTubeScheduleInfo } from '@app/utils/youtubeAuth';
import { useSettingsStore } from '@app/store/settingsStore';
import { timezoneCityName } from '../Settings/TimezonePicker';
import { dayKeyInZone, wallTimeToMs, zoneNowAsLocalDate } from '../../utils/zonedTime';
import {
  formatMonthLabel,
  shiftMonth,
  toDateKey,
  formatScheduleDate,
  getCalendarGrid,
  sameCalendarDay,
  buildBulkScheduleDates,
} from './BulkReport';

interface BulkScheduleModalProps {
  isOpen: boolean;
  onClose: () => void;
  itemsCount: number;
  frequency: number;
  scheduledHour: number;
  scheduledMinute: number;
  onApply: (dates: string[]) => void;
  onError?: (message: string) => void;
}

export function BulkScheduleModal({
  isOpen,
  onClose,
  itemsCount,
  frequency,
  scheduledHour,
  scheduledMinute,
  onApply,
  onError,
}: BulkScheduleModalProps) {
  const timezone = useSettingsStore((state) => state.timezone);
  const [bulkStartDate, setBulkStartDate] = useState('');
  const [bulkStartTime, setBulkStartTime] = useState(() => {
    const h = String(scheduledHour).padStart(2, '0');
    const m = String(scheduledMinute).padStart(2, '0');
    return `${h}:${m}`;
  });
  const [bulkInterval, setBulkInterval] = useState<number>(frequency);
  const [bulkCalendarMonth, setBulkCalendarMonth] = useState(() => zoneNowAsLocalDate(timezone));
  const [youtubeScheduledDates, setYoutubeScheduledDates] = useState<string[]>([]);
  const [youtubePublishedDates, setYoutubePublishedDates] = useState<string[]>([]);

  useEffect(() => {
    setBulkInterval(frequency);
  }, [frequency]);

  useEffect(() => {
    if (!isOpen) return;
    const seed = bulkStartDate ? new Date(`${bulkStartDate}T00:00:00`) : zoneNowAsLocalDate(timezone);
    if (!Number.isNaN(seed.getTime())) {
      setBulkCalendarMonth(new Date(seed.getFullYear(), seed.getMonth(), 1));
    }
  }, [isOpen, bulkStartDate, timezone]);

  // Parents pass a new callback on every render; that must not reload the calendar.
  const onErrorRef = useRef(onError);
  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;
    getYouTubeScheduleInfo()
      .then((scheduleInfo) => {
        if (cancelled) return;
        setYoutubeScheduledDates(scheduleInfo.scheduledDates);
        setYoutubePublishedDates(scheduleInfo.publishedDates);
      })
      .catch(() => {
        if (!cancelled) {
          onErrorRef.current?.('Could not read your YouTube calendar, so taken days are not marked.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  const handleApply = () => {
    if (!bulkStartDate) return;
    const dates = buildBulkScheduleDates(
      bulkStartDate,
      bulkStartTime,
      bulkInterval,
      itemsCount
    );
    if (dates.length > 0) {
      const firstTime = wallTimeToMs(dates[0], timezone);
      if (Number.isNaN(firstTime) || firstTime <= Date.now() + 60_000) {
        onError?.('Scheduled start date and time must be in the future.');
        return;
      }
    }
    onApply(dates);
    onClose();
  };

  const previewDates = bulkStartDate
    ? buildBulkScheduleDates(bulkStartDate, bulkStartTime, bulkInterval, Math.min(8, itemsCount))
    : [];

  const plannedDays = new Set(
    buildBulkScheduleDates(bulkStartDate, bulkStartTime, bulkInterval, itemsCount).map(
      (value) => value.slice(0, 10)
    )
  );

  const selectedDay = bulkStartDate ? new Date(`${bulkStartDate}T00:00:00`) : null;
  const scheduledDays = new Set(
    youtubeScheduledDates.map((value) => dayKeyInZone(value, timezone)).filter(Boolean)
  );
  const publishedDays = new Set(
    youtubePublishedDates.map((value) => dayKeyInZone(value, timezone)).filter(Boolean)
  );

  const todayKey = dayKeyInZone(Date.now(), timezone);

  const grid = getCalendarGrid(bulkCalendarMonth);
  const weekdayLabels = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Custom Schedule" size="md">
      <div className="space-y-4">
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5 sm:col-span-2">
              <label className="block text-sm font-medium text-white">Start date</label>
              <input
                type="date"
                min={todayKey}
                value={bulkStartDate}
                onChange={(e) => setBulkStartDate(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-surface border border-line rounded-control text-white text-sm font-medium focus:outline-none"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-white">Time</label>
              <input
                type="time"
                value={bulkStartTime}
                onChange={(e) => setBulkStartTime(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-surface border border-line rounded-control text-white text-sm font-medium focus:outline-none"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-white">Every (days)</label>
            <input
              type="number"
              min={1}
              max={30}
              value={bulkInterval}
              onChange={(e) => setBulkInterval(Math.min(30, Math.max(1, Number(e.target.value) || 1)))}
              className="w-full px-3.5 py-2.5 bg-surface border border-line rounded-control text-white text-sm font-medium focus:outline-none"
            />
          </div>
        </div>

        <div className="space-y-3">
          <div className="grid gap-3 lg:grid-cols-[1.2fr_0.8fr]">
            {/* Calendar */}
            <div className="rounded-control bg-inset p-3">
              <div className="mb-3 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setBulkCalendarMonth((prev) => shiftMonth(prev, -1))}
                  className="grid h-9 w-9 place-items-center rounded-control border border-line bg-surface text-white transition-all cursor-pointer hover:border-white"
                  aria-label="Previous month"
                >
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <path d="M15 18l-6-6 6-6" />
                  </svg>
                </button>

                <div className="text-center">
                  <p className="text-xs font-medium text-muted">Choose start date</p>
                  <p className="text-sm font-medium text-white">
                    {formatMonthLabel(bulkCalendarMonth)}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setBulkCalendarMonth((prev) => shiftMonth(prev, 1))}
                  className="grid h-9 w-9 place-items-center rounded-control border border-line bg-surface text-white transition-all cursor-pointer hover:border-white"
                  aria-label="Next month"
                >
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <path d="M9 6l6 6-6 6" />
                  </svg>
                </button>
              </div>

              <div className="space-y-2">
                <div className="grid grid-cols-7 text-xs text-muted font-medium">
                  {weekdayLabels.map((day, idx) => (
                    <span key={`${day}-${idx}`} className="text-center">{day}</span>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-1">
                  {grid.map((day) => {
                    const dayKey = toDateKey(day);
                    const isPast = dayKey < todayKey;
                    const inMonth = day.getMonth() === bulkCalendarMonth.getMonth();
                    const isSelected = selectedDay !== null && sameCalendarDay(day, selectedDay);
                    const isPlanned = plannedDays.has(dayKey);
                    const isScheduledOnYouTube = scheduledDays.has(dayKey);
                    const isPublishedOnYouTube = publishedDays.has(dayKey);
                    const isOccupied = isScheduledOnYouTube || isPublishedOnYouTube;

                    return (
                      <button
                        key={dayKey}
                        type="button"
                        disabled={isPast}
                        onClick={() => {
                          if (isPast) return;
                          setBulkStartDate(dayKey);
                          setBulkCalendarMonth(new Date(day.getFullYear(), day.getMonth(), 1));
                        }}
                        className={`flex h-11 items-center justify-center rounded-full border text-xs font-medium transition-all ${
                          isPast
                            ? 'cursor-not-allowed border-line bg-surface text-muted opacity-40'
                            : isSelected
                              ? 'border-white bg-white text-ink'
                              : isScheduledOnYouTube
                                ? 'border-transparent bg-accent text-ink '
                                : isPublishedOnYouTube
                                  ? 'border-white bg-white text-ink '
                                  : isPlanned
                                    ? 'border-white bg-white text-ink '
                                    : inMonth
                                      ? 'border-line bg-surface text-white hover:bg-accent hover:text-ink hover:border-white'
                                      : 'border-transparent bg-transparent text-muted/40'
                        }`}
                        title={day.toLocaleDateString('en-US', {
                          weekday: 'long',
                          month: 'short',
                          day: 'numeric',
                        }) + (isOccupied ? (isScheduledOnYouTube ? ' - scheduled on YouTube' : ' - published on YouTube') : '')}
                      >
                        {day.getDate()}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Timeline preview */}
            <div className="space-y-3 rounded-control bg-inset p-3">
              <p className="text-xs font-medium text-white">Timeline preview</p>
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1 custom-scrollbar">
                {previewDates.map((value, i) => (
                  <div
                    key={value}
                    className="flex items-center justify-between gap-3 rounded-card border border-line bg-surface px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-white">#{i + 1}</p>
                      <p className="truncate text-xs font-normal text-muted">
                        {formatScheduleDate(value)}
                      </p>
                    </div>
                    {i === 0 && (
                      <span className="shrink-0 rounded-full bg-accent px-2 py-0.5 text-xs font-medium text-ink">
                        Start
                      </span>
                    )}
                  </div>
                ))}
              </div>
              <p className="text-xs font-normal leading-relaxed text-muted">
                Teal days are planned slots, yellow days are scheduled on YouTube, lavender
                days are already published, and the coral day is the selected starting slot.
              </p>

              <div className="rounded-card border border-line bg-surface px-3 py-2">
                <p className="text-xs font-medium tracking-wider text-muted">
                  Selected start
                </p>
                <p className="mt-1 text-sm font-medium text-white">
                  {bulkStartDate
                    ? formatScheduleDate(`${bulkStartDate}T${bulkStartTime}`)
                    : 'Pick a day on the calendar'}
                </p>
                <p className="mt-0.5 text-xs font-normal text-muted">{timezoneCityName(timezone)} time</p>
              </div>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="accent" onClick={handleApply} disabled={!bulkStartDate}>
            Apply to {itemsCount} videos
          </Button>
        </div>
      </div>
    </Modal>
  );
}
