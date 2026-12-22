import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { STAGGER } from './motion';

/** A block that becomes visible within this window after mount counts as "on screen at load". */
const LOAD_WINDOW_MS = 500;

// One observer for every `inView` block on the page.
const onSeen = new WeakMap<Element, () => void>();
let observer: IntersectionObserver | null = null;

function whenSeen(el: Element, callback: () => void): () => void {
  if (typeof IntersectionObserver === 'undefined') {
    callback();
    return () => {};
  }
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer?.unobserve(entry.target);
        onSeen.get(entry.target)?.();
      }
    },
    { rootMargin: '-40px' },
  );
  onSeen.set(el, callback);
  observer.observe(el);
  return () => observer?.unobserve(el);
}

/**
 * Site-wide entrance: fade + small rise (`.reveal` in index.css).
 *
 * `index` is the element's position in the page's entrance sequence
 * (0 = first). Use consecutive indexes top-to-bottom so blocks arrive in
 * reading order and nothing lower on the page shows up before what is above it.
 *
 * `inView` waits until the block scrolls into view. If it is already on
 * screen when the page opens, it still waits for its `index` turn. Once the
 * visitor is scrolling, it plays immediately.
 *
 * Animates a plain wrapper, so the child keeps its own CSS hover/press transforms.
 */
export function Reveal({
  children,
  index = 0,
  inView = false,
  className = '',
}: {
  children: ReactNode;
  index?: number;
  inView?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!inView || !el) return;
    const mountedAt = performance.now();
    return whenSeen(el, () => {
      if (performance.now() - mountedAt >= LOAD_WINDOW_MS) el.style.animationDelay = '0s';
      el.classList.remove('reveal-wait');
    });
  }, [inView]);

  return (
    <div
      ref={ref}
      className={`reveal ${inView ? 'reveal-wait' : ''} ${className}`}
      style={{ animationDelay: `${(index * STAGGER).toFixed(2)}s` } as CSSProperties}
    >
      {children}
    </div>
  );
}
