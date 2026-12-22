/**
 * "Lite" rendering for weak hardware and for people who ask for less motion.
 * Decided once at startup: framer-motion then skips transform/layout animations
 * (see MotionConfig in main.tsx) and `.perf-lite` in index.css stops decorative
 * endless CSS animations and backdrop blur.
 */
function detectLiteMode(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return true;
  } catch {
    /* ignore */
  }
  const nav = navigator as Navigator & { deviceMemory?: number };
  const cores = nav.hardwareConcurrency || 8;
  const memoryGb = nav.deviceMemory || 8;
  return cores <= 4 || memoryGb <= 4;
}

export const LITE_MODE = detectLiteMode();

if (LITE_MODE && typeof document !== 'undefined') {
  document.documentElement.classList.add('perf-lite');
}
