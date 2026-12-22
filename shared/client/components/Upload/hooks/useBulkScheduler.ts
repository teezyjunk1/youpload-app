import { useState } from 'react';
import { getYouTubeScheduleInfo } from '@app/utils/youtubeAuth';
import { useSettingsStore } from '@app/store/settingsStore';
import { getNextAvailableDates } from '../../../utils/dateUtils';
import type { BulkVideoItem } from '../BulkReport';

interface Options {
  items: BulkVideoItem[];
  frequency: number;
  lastUploadDate: string | null;
  scheduledHour: number;
  scheduledMinute: number;
  setItems: React.Dispatch<React.SetStateAction<BulkVideoItem[]>>;
  setBulkError: React.Dispatch<React.SetStateAction<string | null>>;
  setLastUploadDate: (date: string | null) => void;
}

export function useBulkScheduler({
  items,
  frequency,
  lastUploadDate,
  scheduledHour,
  scheduledMinute,
  setItems,
  setBulkError,
  setLastUploadDate,
}: Options) {
  const timezone = useSettingsStore((state) => state.timezone);
  const [isScheduling, setIsScheduling] = useState(false);
  const [youtubeScheduledDates, setYoutubeScheduledDates] = useState<string[]>([]);

  const handleBulkPrivate = () => {
    setItems((prev) =>
      prev.map((it) => ({ ...it, visibility: 'private' as const })),
    );
  };

  const handleBulkSchedule = async () => {
    if (isScheduling) return;
    setIsScheduling(true);
    setBulkError(null);

    try {
      const scheduleInfo = await getYouTubeScheduleInfo(true);
      const anchorDate = scheduleInfo.latestScheduledDate || lastUploadDate;
      const dates = getNextAvailableDates(
        frequency,
        anchorDate,
        items.length,
        scheduledHour,
        scheduledMinute,
        scheduleInfo.occupiedDates,
        timezone,
      );

      if (scheduleInfo.latestScheduledDate) {
        setLastUploadDate(scheduleInfo.latestScheduledDate);
      }

      setYoutubeScheduledDates(scheduleInfo.scheduledDates);
      setItems((prev) =>
        prev.map((it, i) => ({
          ...it,
          visibility: 'scheduled' as const,
          scheduledDate: dates[i] || '',
        })),
      );
    } catch {
      const dates = getNextAvailableDates(
        frequency,
        lastUploadDate,
        items.length,
        scheduledHour,
        scheduledMinute,
        [],
        timezone,
      );
      setItems((prev) =>
        prev.map((it, i) => ({
          ...it,
          visibility: 'scheduled' as const,
          scheduledDate: dates[i] || '',
        })),
      );
      setBulkError(
        'Could not read your YouTube schedule, so the dates continue from your last upload here. Check that they do not clash with videos already scheduled.',
      );
    } finally {
      setIsScheduling(false);
    }
  };

  const handleBulkScheduleCustom = (dates: string[]) => {
    setItems((prev) =>
      prev.map((it, i) => ({
        ...it,
        visibility: 'scheduled' as const,
        scheduledDate: dates[i] || '',
      })),
    );
  };

  return {
    isScheduling,
    youtubeScheduledDates,
    handleBulkPrivate,
    handleBulkSchedule,
    handleBulkScheduleCustom,
  };
}
