import type { ReactNode } from 'react';

/** Title row at the top of every studio page. `children` holds tabs under the title. */
export function PageHeader({
  title,
  description,
  actions,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="pt-8 lg:pt-10 pb-6 mb-8 border-b border-line">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 md:min-h-12">
        <div className="min-w-0">
          <h1 className="text-3xl font-medium font-heading tracking-[-0.02em] text-white">{title}</h1>
          {description && <p className="mt-1.5 text-base text-muted max-w-2xl">{description}</p>}
        </div>
        {actions && <div className="shrink-0">{actions}</div>}
      </div>
      {children && <div className="mt-5">{children}</div>}
    </header>
  );
}

/** Section tabs: plain text, with an outlined pill around the current one. */
export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <nav aria-label={label} className="flex gap-1 sm:gap-2 overflow-x-auto -ml-1 p-1">
      {tabs.map((t) => (
        <button
          key={t.value}
          type="button"
          onClick={() => onChange(t.value)}
          aria-current={t.value === value ? 'page' : undefined}
          className={`shrink-0 px-3 sm:px-4 h-10 rounded-full border text-[15px] sm:text-base transition-colors cursor-pointer ${
            t.value === value ? 'bg-ink border-line text-white' : 'border-transparent text-muted hover:text-white'
          }`}
        >
          {t.label}
        </button>
      ))}
    </nav>
  );
}
