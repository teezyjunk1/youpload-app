import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { useMock } from './mockTheme';

export interface Frame {
  /** What to do here, in one short sentence. */
  caption: string;
  url: string;
  screen: ReactNode;
  /** `data-t` of the element the cursor goes to. */
  target?: string;
}

const WIDTH = 900;
const HEIGHT = 580;
const FRAME_MS = 3400;
const CLICK_AT = 0.95;

interface Box { x: number; y: number; width: number; height: number }

const prefersLessMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * A film of the browser: every frame is a drawing of the real page with the
 * cursor on the next thing to press. Plays by itself; the dots pick a frame.
 */
export function MockBrowser({ frames }: { frames: Frame[] }) {
  const colors = useMock();
  const holder = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(() => !prefersLessMotion());
  const [box, setBox] = useState<Box | null>(null);
  const frame = frames[Math.min(index, frames.length - 1)];

  useLayoutEffect(() => {
    const element = holder.current;
    if (!element) return;
    const fit = () => setScale(Math.min(element.clientWidth / WIDTH, element.clientHeight / HEIGHT));
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // The target is measured, not positioned by hand, so the drawings can change freely.
  useLayoutEffect(() => {
    const root = page.current;
    const target = frame.target && root?.querySelector(`[data-t="${frame.target}"]`);
    if (!root || !target) {
      setBox(null);
      return;
    }
    const outer = root.getBoundingClientRect();
    const inner = target.getBoundingClientRect();
    const ratio = outer.width / WIDTH;
    if (!ratio) return;
    setBox({
      x: (inner.left - outer.left) / ratio,
      y: (inner.top - outer.top) / ratio,
      width: inner.width / ratio,
      height: inner.height / ratio,
    });
  }, [frame, scale, colors]);

  useEffect(() => {
    if (!playing || frames.length < 2) return;
    const timer = window.setTimeout(() => setIndex((i) => (i + 1) % frames.length), FRAME_MS);
    return () => window.clearTimeout(timer);
  }, [playing, index, frames.length]);

  const cursor = box ? { x: box.x + Math.min(box.width - 12, box.width * 0.62), y: box.y + box.height * 0.6 } : { x: WIDTH * 0.7, y: HEIGHT * 0.85 };

  return (
    <div className="flex h-full min-h-0 w-full flex-col items-center gap-6">
      <div ref={holder} className="relative min-h-0 w-full flex-1">
        <div
          aria-hidden="true"
          className="absolute left-1/2 top-1/2 select-none"
          style={{ width: WIDTH, height: HEIGHT, transform: `translate(-50%, -50%) scale(${scale})` }}
        >
          <div
            ref={page}
            className="relative flex h-full w-full flex-col overflow-hidden rounded-[16px] border-2 border-ink"
            style={{ background: colors.page, color: colors.text }}
          >
            <div className="flex h-12 shrink-0 items-center gap-4 border-b-2 border-ink bg-surface px-4">
              <span className="flex gap-1.5">
                {[0, 1, 2].map((dot) => <span key={dot} className="h-3 w-3 rounded-full bg-subtle" />)}
              </span>
              <span className="h-7 flex-1 truncate rounded-full bg-ink px-4 text-[13px] leading-7 text-muted">{frame.url}</span>
            </div>
            <div className="relative min-h-0 flex-1">{frame.screen}</div>

            {box && (
              <motion.span
                key={`ring-${index}`}
                className="pointer-events-none absolute rounded-[12px]"
                style={{ left: box.x - 7, top: box.y - 7, width: box.width + 14, height: box.height + 14, boxShadow: '0 0 0 4px #FFE566, 0 0 0 6px #000000' }}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.25, duration: 0.2 }}
              />
            )}
            <motion.svg
              className="pointer-events-none absolute left-0 top-0"
              width="34"
              height="34"
              viewBox="0 0 24 24"
              initial={false}
              animate={{ ...cursor, opacity: box ? 1 : 0 }}
              transition={{ type: 'spring', stiffness: 60, damping: 15 }}
            >
              <motion.path
                key={`press-${index}`}
                d="M4 2.5L19.5 12L12.4 13.4L9.2 20.5Z"
                fill="#000000"
                stroke="#FFFFFF"
                strokeWidth="1.6"
                strokeLinejoin="round"
                animate={{ scale: [1, 0.78, 1] }}
                transition={{ delay: CLICK_AT, duration: 0.3 }}
              />
            </motion.svg>
          </div>
        </div>
      </div>

      <div className="flex w-full max-w-[640px] flex-col items-center gap-4 text-ink">
        <p className="flex min-h-[4.25rem] items-center text-center text-2xl font-medium leading-snug tracking-[-0.02em] text-balance">
          {frame.caption}
        </p>
        {frames.length > 1 && (
          <div className="flex items-center gap-1">
            {frames.map((f, i) => (
              <button
                key={f.caption}
                type="button"
                aria-label={`Show: ${f.caption}`}
                aria-current={i === index ? 'step' : undefined}
                onClick={() => { setPlaying(false); setIndex(i); }}
                className="grid h-8 w-8 cursor-pointer place-items-center rounded-full focus-visible:outline-ink"
              >
                <span className={`h-3 rounded-full border-2 border-ink transition-[width,background-color] ${i === index ? 'w-6 bg-ink' : 'w-3'}`} />
              </button>
            ))}
            <button
              type="button"
              onClick={() => setPlaying((value) => !value)}
              className="ml-2 h-8 cursor-pointer rounded-full px-3 text-sm font-medium underline underline-offset-4 focus-visible:outline-ink"
            >
              {playing ? 'Pause' : 'Play'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
