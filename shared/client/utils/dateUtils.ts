import { addDays, dayKeyInZone, toMs, wallTimeToMs } from './zonedTime';

function deviceTimezone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}

/**
 * The next free release slots as wall times ("YYYY-MM-DDTHH:mm") in `timezone`.
 * Days are counted in that timezone too, so an evening video on the other side
 * of midnight occupies the day the viewer of that timezone sees.
 */
export function getNextAvailableDates(
  frequency: number,
  lastUploadDate: string | null,
  count: number,
  scheduledHour: number,
  scheduledMinute: number,
  occupiedDates: string[] = [],
  timezone: string = deviceTimezone(),
): string[] {
  const safeFreq = Math.min(365, Math.max(1, Math.floor(Number(frequency) || 1)));
  const safeCount = Math.max(0, Math.min(500, Math.floor(Number(count) || 0)));
  if (safeCount === 0) return [];

  const now = Date.now();
  const time = `${pad(scheduledHour)}:${pad(scheduledMinute)}`;
  const occupiedDays = new Set(occupiedDates.map((value) => dayKeyInZone(value, timezone)).filter(Boolean));

  const lastMs = lastUploadDate ? toMs(lastUploadDate, timezone) : NaN;
  let day = Number.isNaN(lastMs)
    ? dayKeyInZone(now, timezone)
    : addDays(dayKeyInZone(lastMs, timezone), safeFreq);

  const result: string[] = [];
  const maxIterations = safeCount * 366 + 1000;
  for (let i = 0; result.length < safeCount && i < maxIterations; i++) {
    const slot = `${day}T${time}`;
    if (!occupiedDays.has(day) && wallTimeToMs(slot, timezone) > now) {
      result.push(slot);
      occupiedDays.add(day);
    }
    day = addDays(day, result.length === 0 ? 1 : safeFreq);
  }
  return result;
}

export function getSuggestedDate(
  frequency: number,
  lastUploadDate: string | null,
  scheduledHour: number,
  scheduledMinute: number,
  timezone?: string,
): string {
  return getNextAvailableDates(frequency, lastUploadDate, 1, scheduledHour, scheduledMinute, [], timezone)[0] || '';
}

function pad(n: number): string {
  return n.toString().padStart(2, '0');
}
