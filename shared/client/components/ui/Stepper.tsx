import type { ReactNode } from 'react';
import { Check } from '@app/components/ui/icons';

interface StepperProps {
  steps: string[];
  /** Index of the current step. A value >= steps.length marks every step as done. */
  active: number;
}

/** Compact numbered progress used by multi-step Studio flows (upload, bulk editor). */
export function Stepper({ steps, active }: StepperProps) {
  return (
    <ol className="flex items-center gap-2 text-xs sm:text-sm font-medium" aria-label="Progress">
      {steps.map((label, i) => (
        <li key={label} className="flex items-center gap-2" aria-current={i === active ? 'step' : undefined}>
          <span
            className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-medium tabular-nums ${
              i < active ? 'bg-accent text-ink' : i === active ? 'bg-white text-ink' : 'bg-raised text-subtle'
            }`}
          >
            {i < active ? <Check size={12} strokeWidth={3.5} /> : i + 1}
          </span>
          <span className={`whitespace-nowrap ${i === active ? 'text-white' : 'text-subtle hidden sm:inline'}`}>{label}</span>
          {i < steps.length - 1 && <span className="w-6 sm:w-10 h-px bg-white/20" aria-hidden="true" />}
        </li>
      ))}
    </ol>
  );
}

/** The action bar's yellow button stays put on hover: it has no room to lift. */
export const FLAT_CTA = 'hover:!transform-none hover:!shadow-none !border-transparent';

/** Bar pinned to the bottom of the viewport with a step's main actions. */
export function StickyActionBar({ children }: { children: ReactNode }) {
  return (
    <div data-action-bar className="sticky bottom-4 z-20 mt-6">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-card bg-raised border border-line pl-5 pr-2.5 py-2.5 shadow-[0_8px_30px_rgba(0,0,0,0.5)]">
        {children}
      </div>
    </div>
  );
}
