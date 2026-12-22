import { Logo } from '@youpload/shared/client/components/ui/Logo';

export type BootStepState = 'pending' | 'active' | 'done';

export interface BootStep {
  label: string;
  state: BootStepState;
}

function StepIcon({ state }: { state: BootStepState }) {
  if (state === 'done') {
    return (
      <span className="grid place-items-center w-5 h-5 rounded-full bg-accent text-ink">
        <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5">
          <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
        </svg>
      </span>
    );
  }
  if (state === 'active') {
    return <span className="w-5 h-5 rounded-full border-2 border-[#3A3A42] border-t-accent animate-spin" />;
  }
  return <span className="w-5 h-5 rounded-full border border-raised" />;
}

/** Full-window startup screen shown while the app restores the session and warms caches. */
export function BootScreen({ steps }: { steps: BootStep[] }) {
  const done = steps.filter((s) => s.state === 'done').length;
  const pct = Math.round((done / steps.length) * 100);

  return (
    <div
      className="min-h-screen bg-ink text-white flex items-center justify-center font-sans select-none"
      style={{
        // @ts-expect-error WebkitAppRegion lets the frameless window be dragged from here
        WebkitAppRegion: 'drag',
      }}
    >
      <div className="w-full max-w-xs px-6">
        <Logo size="lg" className="mb-8" />

        <ul className="space-y-3 mb-6">
          {steps.map((step) => (
            <li key={step.label} className="flex items-center gap-3 text-sm">
              <StepIcon state={step.state} />
              <span className={step.state === 'pending' ? 'text-subtle' : 'text-white'}>{step.label}</span>
            </li>
          ))}
        </ul>

        <div className="h-1.5 w-full rounded-full bg-raised overflow-hidden">
          <div className="h-full bg-accent transition-all duration-500 ease-out" style={{ width: `${Math.max(8, pct)}%` }} />
        </div>
      </div>
    </div>
  );
}
