import { useEffect, useState } from 'react';

const ALWAYS_SHOWN_ABOVE = 80;
const STEP = 6;

/**
 * True while the page is being scrolled down: sticky headers then slide out of the way
 * and come back on the first scroll up. `pinned` keeps the header in place (open menu).
 */
export function useHideOnScroll(pinned = false): boolean {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = Math.max(0, window.scrollY);
      if (y <= ALWAYS_SHOWN_ABOVE) setHidden(false);
      else if (Math.abs(y - last) < STEP) return;
      else setHidden(y > last);
      last = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return hidden && !pinned;
}
