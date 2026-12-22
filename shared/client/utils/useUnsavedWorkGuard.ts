import { useEffect } from 'react';

let activeGuards = 0;

// The desktop app postpones updates and reloads while work is in progress.
// Builds without this call only have the `beforeunload` question.
function reportBusy(): void {
  const api = (window as unknown as { electronAPI?: { setBusy?: (busy: boolean) => void } }).electronAPI;
  api?.setBusy?.(activeGuards > 0);
}

/** While `active`, closing or reloading the page asks first. */
export function useUnsavedWorkGuard(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    const ask = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = ''; // older browsers need a value
    };
    window.addEventListener('beforeunload', ask);
    activeGuards += 1;
    reportBusy();
    return () => {
      window.removeEventListener('beforeunload', ask);
      activeGuards -= 1;
      reportBusy();
    };
  }, [active]);
}
