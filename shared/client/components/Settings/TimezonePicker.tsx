import { Button } from '../ui/Button';
import { SettingRow } from './settingsUi';
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import {
  LAND_MASK,
  MAP_COLS,
  MAP_LAT_TOP,
  MAP_ROWS,
  MAP_STEP,
  TIMEZONE_CITIES,
  type TimezoneCity,
} from './timezoneData';

// ─── time helpers ────────────────────────────────────────────────────────────

const CELL = 10; // SVG units per grid cell
const WIDTH = MAP_COLS * CELL;
const HEIGHT = MAP_ROWS * CELL;

function isValidTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

const canonicalCache = new Map<string, string>();

/** Resolves aliases (e.g. Europe/Kiev ↔ Europe/Kyiv) to the browser's canonical name. */
export function canonicalTimezone(tz: string): string {
  const cached = canonicalCache.get(tz);
  if (cached) return cached;
  let result = tz;
  try {
    result = new Intl.DateTimeFormat('en-US', { timeZone: tz }).resolvedOptions().timeZone || tz;
  } catch {
    /* keep as is */
  }
  canonicalCache.set(tz, result);
  return result;
}

export const sameTimezone = (a: string, b: string) => a === b || canonicalTimezone(a) === canonicalTimezone(b);

const findCity = (tz: string) => TIMEZONE_CITIES.find((c) => sameTimezone(c.tz, tz));

// Building an Intl.DateTimeFormat is slow, and the map asks for ~100 zones per render.
const offsetFormatters = new Map<string, Intl.DateTimeFormat>();
const clockFormatters = new Map<string, Intl.DateTimeFormat>();

function cachedFormatter(cache: Map<string, Intl.DateTimeFormat>, tz: string, make: () => Intl.DateTimeFormat) {
  let f = cache.get(tz);
  if (!f) {
    f = make();
    cache.set(tz, f);
  }
  return f;
}

/** Minutes east of UTC for `tz` at `date` (handles DST). */
export function timezoneOffsetMinutes(tz: string, date = new Date()): number {
  try {
    const parts = cachedFormatter(offsetFormatters, tz, () => new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })).formatToParts(date);
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
    const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
    return Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / 60000);
  } catch {
    return 0;
  }
}

export function formatUtcOffset(minutes: number): string {
  if (minutes === 0) return 'UTC';
  const sign = minutes > 0 ? '+' : '−';
  const abs = Math.abs(minutes);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return `UTC${sign}${h}${m ? `:${String(m).padStart(2, '0')}` : ''}`;
}

function formatClock(tz: string, date: Date): string {
  try {
    return cachedFormatter(clockFormatters, tz, () => new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit' })).format(date);
  } catch {
    return '--:--';
  }
}

/** Readable name for a zone that is not in the city list, e.g. "America/Argentina/Cordoba" → "Cordoba". */
export function timezoneCityName(tz: string): string {
  const city = findCity(tz);
  if (city) return city.city;
  if (tz === 'UTC' || tz === 'Etc/UTC') return 'UTC';
  return (tz.split('/').pop() || tz).replace(/_/g, ' ');
}

const project = (lat: number, lon: number) => ({
  x: ((lon + 180) / MAP_STEP) * CELL,
  y: ((MAP_LAT_TOP - lat) / MAP_STEP) * CELL,
});

// One path for every land dot: "M x y h0" segments render as round dots.
const LAND_PATH = (() => {
  let d = '';
  LAND_MASK.forEach((hex, row) => {
    for (let i = 0; i < hex.length; i++) {
      const nibble = parseInt(hex[i], 16);
      for (let bit = 0; bit < 4; bit++) {
        if (nibble & (8 >> bit)) {
          const col = i * 4 + bit;
          if (col < MAP_COLS) d += `M${col * CELL + CELL / 2} ${row * CELL + CELL / 2}h0`;
        }
      }
    }
  });
  return d;
})();

// ─── component ───────────────────────────────────────────────────────────────

interface TimezonePickerProps {
  value: string;
  onChange: (tz: string) => void;
}

export function TimezonePicker({ value, onChange }: TimezonePickerProps) {
  const [now, setNow] = useState(() => new Date());
  const [hovered, setHovered] = useState<TimezoneCity | null>(null);
  const [query, setQuery] = useState('');
  const [listOpen, setListOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const listId = useId();
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(t);
  }, []);

  const cities = useMemo(() => TIMEZONE_CITIES.filter((c) => isValidTimezone(c.tz)), []);
  const deviceTz = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch {
      return 'UTC';
    }
  }, []);

  const selectedCity = cities.find((c) => sameTimezone(c.tz, value)) || null;
  const selectedOffset = timezoneOffsetMinutes(value, now);
  const hoveredOffset = hovered ? timezoneOffsetMinutes(hovered.tz, now) : null;

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    // "utc-5", "GMT+2", "+5:30" all match by offset; anything else matches city or zone name.
    const normOffset = (x: string) => x.toLowerCase().replace(/[−–]/g, '-').replace(/\s/g, '').replace(/^gmt/, 'utc');
    let offsetQuery = normOffset(q);
    if (/^[+-]\d/.test(offsetQuery)) offsetQuery = `utc${offsetQuery}`;
    const isOffsetQuery = /^utc([+-]\d{1,2}(:\d{2})?)?$/.test(offsetQuery);
    return cities
      .filter((c) => {
        if (isOffsetQuery) {
          const offset = normOffset(formatUtcOffset(timezoneOffsetMinutes(c.tz, now)));
          return offset === offsetQuery || offset.startsWith(`${offsetQuery}:`);
        }
        return c.city.toLowerCase().includes(q) || c.tz.toLowerCase().replace(/_/g, ' ').includes(q);
      })
      .slice(0, 8);
  }, [query, cities, now]);

  const choose = (tz: string) => {
    onChange(tz);
    setQuery('');
    setListOpen(false);
    setActiveIndex(0);
  };

  const onSearchKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setListOpen(true);
      setActiveIndex((i) => Math.min(i + 1, Math.max(matches.length - 1, 0)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const pick = matches[activeIndex];
      if (pick) choose(pick.tz);
    } else if (e.key === 'Escape') {
      setQuery('');
      setListOpen(false);
    }
  };

  // Vertical band for an offset: 15° of longitude per hour.
  const band = (offsetMinutes: number) => {
    const centerLon = (offsetMinutes / 60) * 15;
    const x = ((centerLon - 7.5 + 180) / MAP_STEP) * CELL;
    return { x, width: (15 / MAP_STEP) * CELL };
  };
  const selectedBand = band(selectedOffset);
  const hoveredBand = hoveredOffset !== null && hoveredOffset !== selectedOffset ? band(hoveredOffset) : null;

  const tip = hovered ? project(hovered.lat, hovered.lon) : null;

  return (
    <div className="space-y-4">
      {/* Summary + search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-lg font-medium text-white tracking-tight truncate">
            {timezoneCityName(value)}
            <span className="ml-2 text-sm font-medium text-accent tabular-nums">{formatClock(value, now)}</span>
          </p>
          <p className="text-xs text-muted tabular-nums">
            {value} · {formatUtcOffset(selectedOffset)}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {deviceTz && !sameTimezone(deviceTz, value) && isValidTimezone(deviceTz) && (
            <button
              type="button"
              onClick={() => choose(findCity(deviceTz)?.tz || deviceTz)}
              className="shrink-0 px-3 py-2 rounded-control text-sm font-medium text-white border border-line hover:border-white transition-colors cursor-pointer"
              title={`Use ${deviceTz}`}
            >
              Use device time · {timezoneCityName(deviceTz)}
            </button>
          )}
          <div className="relative w-full sm:w-56">
            <svg className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-subtle" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.25" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path strokeLinecap="round" d="m20 20-3.5-3.5" />
            </svg>
            <input
              ref={searchRef}
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setListOpen(true);
                setActiveIndex(0);
              }}
              onFocus={() => setListOpen(true)}
              onBlur={() => window.setTimeout(() => setListOpen(false), 120)}
              onKeyDown={onSearchKey}
              placeholder="Search city or UTC+2"
              role="combobox"
              aria-expanded={listOpen && matches.length > 0}
              aria-controls={listId}
              aria-autocomplete="list"
              aria-label="Search timezones"
              className="w-full pl-9 pr-3 py-2 rounded-control bg-surface border border-line-soft text-sm text-white placeholder:text-subtle focus:outline-none focus:border-accent"
            />
            {listOpen && matches.length > 0 && (
              <ul
                id={listId}
                role="listbox"
                className="absolute right-0 z-30 mt-1.5 w-full sm:w-72 max-h-72 overflow-y-auto custom-scrollbar rounded-tray bg-raised border border-line-soft p-1 shadow-[0_12px_40px_rgba(0,0,0,0.5)]"
              >
                {matches.map((c, i) => (
                  <li
                    key={c.tz}
                    role="option"
                    aria-selected={i === activeIndex}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      choose(c.tz);
                    }}
                    onMouseEnter={() => setActiveIndex(i)}
                    className={`flex items-center justify-between gap-3 px-3 py-2 rounded-control text-sm cursor-pointer ${
                      i === activeIndex ? 'bg-white/10 text-white' : 'text-muted'
                    }`}
                  >
                    <span className="truncate">
                      <span className="font-medium text-white">{c.city}</span>
                      <span className="ml-1.5 text-xs text-subtle">{c.tz}</span>
                    </span>
                    <span className="shrink-0 text-xs tabular-nums">{formatUtcOffset(timezoneOffsetMinutes(c.tz, now))}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      {/* Map */}
      <div className="relative rounded-card bg-inset border border-line-soft overflow-hidden">
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="block w-full h-auto select-none" role="group" aria-label="World map of timezones">
          {hoveredBand && <rect x={hoveredBand.x} y={0} width={hoveredBand.width} height={HEIGHT} className="fill-white/[0.04]" />}
          <rect x={selectedBand.x} y={0} width={selectedBand.width} height={HEIGHT} className="fill-accent/[0.08]" />
          <path d={LAND_PATH} className="stroke-white/[0.13]" strokeWidth={4.2} strokeLinecap="round" fill="none" />

          {cities.map((c) => {
            const { x, y } = project(c.lat, c.lon);
            const isSelected = c === selectedCity;
            const isHovered = hovered?.tz === c.tz;
            const sameOffsetAsHover = hoveredOffset !== null && timezoneOffsetMinutes(c.tz, now) === hoveredOffset;
            return (
              <g
                key={c.tz}
                role="button"
                tabIndex={0}
                aria-label={`${c.city}, ${formatUtcOffset(timezoneOffsetMinutes(c.tz, now))}${isSelected ? ', selected' : ''}`}
                aria-pressed={isSelected}
                onClick={() => choose(c.tz)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    choose(c.tz);
                  }
                }}
                onMouseEnter={() => setHovered(c)}
                onMouseLeave={() => setHovered((h) => (h?.tz === c.tz ? null : h))}
                onFocus={() => setHovered(c)}
                onBlur={() => setHovered((h) => (h?.tz === c.tz ? null : h))}
                className="cursor-pointer outline-none group"
              >
                <circle cx={x} cy={y} r={14} className="fill-transparent" />
                <circle
                  cx={x}
                  cy={y}
                  r={isSelected ? 7 : isHovered ? 6.5 : 4.5}
                  className={`transition-[r,fill] duration-150 ${
                    isSelected
                      ? 'fill-accent stroke-ink'
                      : isHovered
                        ? 'fill-white stroke-ink'
                        : sameOffsetAsHover
                          ? 'fill-white/70 stroke-transparent'
                          : 'fill-white/35 stroke-transparent group-focus-visible:fill-white'
                  }`}
                  strokeWidth={2}
                />
              </g>
            );
          })}
        </svg>
        {/* Pulse on the selected city. An HTML layer animates on the compositor; animating
            inside the SVG would repaint every map dot on each frame. */}
        {selectedCity && (() => {
          const { x, y } = project(selectedCity.lat, selectedCity.lon);
          return (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute w-6 h-6 -ml-3 -mt-3 rounded-full bg-accent/40 motion-safe:animate-ping"
              style={{ left: `${(x / WIDTH) * 100}%`, top: `${(y / HEIGHT) * 100}%` }}
            />
          );
        })()}

        {hovered && tip && (
          <div
            className={`pointer-events-none absolute z-10 whitespace-nowrap rounded-control bg-white text-ink px-2.5 py-1.5 text-xs font-medium shadow-[0_6px_20px_rgba(0,0,0,0.4)] ${
              tip.y < HEIGHT * 0.2 ? 'mt-4' : '-translate-y-full -mt-4'
            } ${tip.x < WIDTH * 0.12 ? '-ml-2' : tip.x > WIDTH * 0.88 ? '-translate-x-full ml-2' : '-translate-x-1/2'}`}
            style={{ left: `${(tip.x / WIDTH) * 100}%`, top: `${(tip.y / HEIGHT) * 100}%` }}
          >
            {hovered.city}
            <span className="ml-1.5 font-medium text-ink/60 tabular-nums">
              {formatClock(hovered.tz, now)} · {formatUtcOffset(timezoneOffsetMinutes(hovered.tz, now))}
            </span>
          </div>
        )}

        {!selectedCity && (
          <p className="absolute left-3 bottom-2 text-xs text-subtle">
            {value} isn’t on the map — it’s still used for scheduling.
          </p>
        )}
      </div>
    </div>
  );
}

/** Settings row with the current timezone; the map opens only when it is being changed. */
export function TimezoneRow({ value, onChange }: { value: string; onChange: (tz: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <SettingRow
      label="Timezone"
      hint={`${timezoneCityName(value)}, ${formatUtcOffset(timezoneOffsetMinutes(value))}`}
      below={open && <TimezonePicker value={value} onChange={onChange} />}
    >
      <Button size="sm" variant="quiet" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {open ? 'Done' : 'Change'}
      </Button>
    </SettingRow>
  );
}
