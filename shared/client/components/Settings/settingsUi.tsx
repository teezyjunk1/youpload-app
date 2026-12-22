import type { ReactNode } from 'react';

// Small building blocks shared by the Settings tabs.

/** One section of a settings tab: what it is on the left, its rows on the right. No box around it. */
export function SettingsCard({
  title,
  description,
  children,
  ...rest
}: {
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  'data-tour'?: string;
}) {
  return (
    <section
      {...rest}
      className="grid gap-x-14 gap-y-5 py-10 border-t border-line-soft first:border-t-0 first:pt-0 lg:grid-cols-[240px_minmax(0,1fr)]"
    >
      <header>
        <h3 className="text-lg font-medium tracking-tight text-white">{title}</h3>
        {description && <p className="mt-1 text-sm leading-relaxed text-muted">{description}</p>}
      </header>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

/** Label on the left, control on the right; stacks on narrow screens. `below` opens under the row. */
export function SettingRow({ label, hint, below, children }: { label: string; hint?: ReactNode; below?: ReactNode; children?: ReactNode }) {
  return (
    <div className="py-4 first:pt-0 last:pb-0">
      <div className="flex flex-col gap-3 sm:min-h-10 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
        <div className="min-w-0">
          <p className="text-base text-white">{label}</p>
          {hint && <p className="mt-0.5 text-sm text-muted">{hint}</p>}
        </div>
        <div className="shrink-0">{children}</div>
      </div>
      {below && <div className="mt-4">{below}</div>}
    </div>
  );
}

export interface SegmentOption<T extends string | number> {
  value: T;
  label: ReactNode;
  disabled?: boolean;
  title?: string;
}

/** One-of-many switcher. */
export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  label,
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex flex-wrap gap-1 p-1 rounded-tray bg-surface">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={o.disabled}
            title={o.title}
            onClick={() => !o.disabled && onChange(o.value)}
            className={`px-3 py-1.5 rounded-control border text-xs sm:text-sm font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap ${
              active
                ? 'bg-white/[0.16] text-white border-transparent'
                : o.disabled
                  ? 'border-transparent text-subtle cursor-not-allowed'
                  : 'border-transparent text-muted hover:text-white cursor-pointer'
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  disabled,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
        checked ? 'bg-accent' : 'bg-raised border border-line-soft'
      }`}
    >
      <span
        className={`inline-block h-5 w-5 rounded-full transition-transform ${checked ? 'translate-x-6 bg-ink' : 'translate-x-1 bg-white/70'}`}
      />
    </button>
  );
}

/** Native select, with its own chevron. */
export function SelectPill({
  value,
  onChange,
  label,
  children,
}: {
  value: string | number;
  onChange: (value: string) => void;
  label: string;
  children: ReactNode;
}) {
  return (
    <span className="relative inline-flex">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={label}
        className="pl-4 pr-9 py-2 rounded-control bg-surface bg-none border border-transparent text-sm font-medium text-white tabular-nums appearance-none cursor-pointer hover:bg-raised focus:outline-none focus:border-accent"
      >
        {children}
      </select>
      <svg className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true">
        <path d="m6 9 6 6 6-6" />
      </svg>
    </span>
  );
}
