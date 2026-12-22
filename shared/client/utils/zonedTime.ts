/**
 * Release times are kept as wall-clock strings ("2026-12-24T16:00") in the
 * timezone chosen in Settings, which may differ from the device's. These
 * helpers convert between that wall time and real instants.
 */

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    const options: Intl.DateTimeFormatOptions = {
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    };
    try {
      formatter = new Intl.DateTimeFormat('en-US', { ...options, timeZone });
    } catch {
      // A zone this browser does not know: fall back to device time.
      formatter = new Intl.DateTimeFormat('en-US', options);
    }
    formatters.set(timeZone, formatter);
  }
  return formatter;
}

/** The zone's wall time at `instant`, expressed as if it were UTC milliseconds. */
function wallMs(instant: number, timeZone: string): number {
  const parts: Record<string, number> = {};
  for (const { type, value } of formatterFor(timeZone).formatToParts(new Date(instant))) parts[type] = Number(value);
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
}

const WALL_TIME = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?)?$/;

/** True for strings without a UTC offset, which only mean something in a zone. */
export function isWallTime(value: string): boolean {
  return WALL_TIME.test(value);
}

/** The instant at which clocks in `timeZone` show `wall`; NaN when it is not a wall time. */
export function wallTimeToMs(wall: string, timeZone: string): number {
  const m = wall.match(WALL_TIME);
  if (!m) return NaN;
  const target = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
  // Start from the offset around that time and correct it once: enough for DST.
  const first = target - (wallMs(target, timeZone) - target);
  const second = target - (wallMs(first, timeZone) - first);
  if (wallMs(second, timeZone) === target) return second;
  // The clocks skip this time in spring: use the moment just after the gap.
  return Math.max(first, second);
}

/** Milliseconds of a wall time (read in `timeZone`) or of a full ISO date. */
export function toMs(value: string, timeZone: string): number {
  return isWallTime(value) ? wallTimeToMs(value, timeZone) : new Date(value).getTime();
}

/** ISO instant of a wall time or ISO date, or null when it cannot be read. */
export function toInstantIso(value: string, timeZone: string): string | null {
  const ms = toMs(value, timeZone);
  return Number.isNaN(ms) ? null : new Date(ms).toISOString();
}

/** "YYYY-MM-DDTHH:mm" shown by clocks in `timeZone`; '' for an unreadable date. */
export function toWallTime(value: string | number | Date, timeZone: string): string {
  const ms = typeof value === 'string' ? toMs(value, timeZone) : new Date(value).getTime();
  return Number.isNaN(ms) ? '' : new Date(wallMs(ms, timeZone)).toISOString().slice(0, 16);
}

/** "YYYY-MM-DD" of the day it is in `timeZone`; '' for an unreadable date. */
export function dayKeyInZone(value: string | number | Date, timeZone: string): string {
  return toWallTime(value, timeZone).slice(0, 10);
}

export function addDays(dayKey: string, days: number): string {
  const [year, month, day] = dayKey.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/** A Date whose device-local fields show the zone's wall time, for calendar grids and labels. */
export function zoneNowAsLocalDate(timeZone: string, instant: number = Date.now()): Date {
  return new Date(`${toWallTime(instant, timeZone)}:00`);
}

/** Tomorrow at the current hour, as a wall time in `timeZone`. */
export function tomorrowWallTime(timeZone: string): string {
  const now = toWallTime(Date.now(), timeZone);
  return `${addDays(now.slice(0, 10), 1)}T${now.slice(11, 13)}:00`;
}
