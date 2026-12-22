import { useSettingsStore } from '@app/store/settingsStore';
import { addDays, dayKeyInZone, toWallTime } from '../../utils/zonedTime';

/** "22:00" on the clocks of the timezone from Settings. */
export function formatReleaseClock(value: string, timeZone = useSettingsStore.getState().timezone): string {
  const wall = toWallTime(value, timeZone);
  if (!wall) return value;
  return new Date(`${wall}Z`).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });
}

/** Human-friendly release time: "Today, 22:00", "Tomorrow, 14:00", "Wed, Dec 3 · 14:00". */
export function formatReleaseTime(value: string, timeZone = useSettingsStore.getState().timezone): string {
  const wall = toWallTime(value, timeZone);
  if (!wall) return value;

  const time = formatReleaseClock(value, timeZone);
  const today = dayKeyInZone(Date.now(), timeZone);

  if (wall.startsWith(today)) return `Today, ${time}`;
  if (wall.startsWith(addDays(today, 1))) return `Tomorrow, ${time}`;
  const day = new Date(`${wall}Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
  return `${day} · ${time}`;
}

export function openExternalLink(url: string) {
  if (typeof window !== 'undefined' && window.electronAPI?.openExternal) {
    window.electronAPI.openExternal(url);
  } else {
    window.open(url, '_blank', 'noopener');
  }
}
