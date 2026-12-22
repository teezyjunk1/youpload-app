import type { Visibility } from '@app/types';
import { addDays, isWallTime } from '../../utils/zonedTime';

export interface BulkVideoItem {
  id: string;
  imageFile: File;
  audioFile: File;
  imagePreview: string;
  audioName: string;
  videoBlob: Blob | null;
  videoUrl: string | null;
  title: string;
  description: string;
  tags: string[];
  selectedTemplateId: string | null;
  visibility: Visibility;
  scheduledDate: string;
  creatorProgress: number;
  uploadProgress: number;
  uploadStatus: string;
  publishedVideoUrl: string | null;
  error: string | null;
  /** YouTube resumable session of an interrupted upload; a retry resumes it instead of uploading twice. */
  uploadSessionUrl?: string | null;
  /** What that session was opened with: YouTube ignores later edits. */
  uploadSessionOpenedWith?: { details: string; size: number } | null;
}

/** Fields to reset when an item gets another cover: the rendered video shows the old one. */
export function withoutRender(item: BulkVideoItem): BulkVideoItem {
  if (item.videoUrl) URL.revokeObjectURL(item.videoUrl);
  return {
    ...item,
    videoBlob: null,
    videoUrl: null,
    creatorProgress: 0,
    uploadProgress: 0,
    uploadStatus: '',
    error: null,
    // An interrupted upload was sending the old video.
    uploadSessionOpenedWith: item.uploadSessionOpenedWith && { ...item.uploadSessionOpenedWith, details: '' },
  };
}

export function pad2(value: number): string {
  return value.toString().padStart(2, '0');
}

/** Shows a release time as entered, i.e. in the timezone from Settings. */
export function formatScheduleDate(value: string): string {
  if (!value) return '';
  const date = new Date(isWallTime(value) ? `${value}Z` : value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('en-US', {
    timeZone: isWallTime(value) ? 'UTC' : undefined,
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatMonthLabel(value: Date): string {
  return value.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
}

export function shiftMonth(value: Date, delta: number): Date {
  return new Date(value.getFullYear(), value.getMonth() + delta, 1);
}

export function toDateKey(value: Date): string {
  return `${value.getFullYear()}-${pad2(value.getMonth() + 1)}-${pad2(value.getDate())}`;
}

export function buildBulkScheduleDates(
  startDate: string,
  startTime: string,
  intervalDays: number,
  count: number
): string[] {
  if (!startDate) return [];
  const safeInterval = Math.max(1, Math.floor(Number(intervalDays) || 1));
  const safeCount = Math.max(0, Math.min(500, Math.floor(Number(count) || 0)));

  const time = (startTime || '00:00').slice(0, 5);
  if (!isWallTime(`${startDate}T${time}`)) return [];

  return Array.from({ length: safeCount }, (_, i) => `${addDays(startDate, i * safeInterval)}T${time}`);
}

export function getCalendarGrid(anchorDate: Date): Date[] {
  const firstOfMonth = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), 1);
  const start = new Date(firstOfMonth);
  start.setDate(firstOfMonth.getDate() - firstOfMonth.getDay());

  return Array.from({ length: 42 }, (_, i) => {
    const date = new Date(start);
    date.setDate(start.getDate() + i);
    return date;
  });
}

export function sameCalendarDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function buildBulkReport(
  items: BulkVideoItem[],
  channelTitle: string | null | undefined
): string {
  const uploaded = items.filter((item) => item.publishedVideoUrl).length;
  const failed = items.filter((item) => item.error).length;
  const lines = [
    `Youpload report${channelTitle ? ` - ${channelTitle}` : ''}`,
    `${uploaded} uploaded, ${failed} failed`,
    '',
  ];

  items.forEach((item, index) => {
    const status = item.publishedVideoUrl ? 'uploaded' : 'failed';
    const schedule =
      item.visibility === 'scheduled' && item.scheduledDate
        ? ` | scheduled: ${formatScheduleDate(item.scheduledDate)}`
        : '';
    const detail = item.publishedVideoUrl
      ? ` | ${item.publishedVideoUrl}`
      : item.error
        ? ` | ${item.error}`
        : '';
    lines.push(`${index + 1}. ${item.title || item.audioName} | ${status}${schedule}${detail}`);
  });

  return lines.join('\n');
}
