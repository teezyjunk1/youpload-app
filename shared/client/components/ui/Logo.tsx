/** The coin: a thick record with a play button. Source: brand/coin.svg. */
export function LogoMark({ height, className = '' }: { height: number; className?: string }) {
  return (
    <svg
      viewBox="-44 -44 88 88"
      height={height}
      width={height}
      aria-hidden="true"
      className={`block shrink-0 ${className}`}
    >
      <g transform="rotate(-14) translate(-6.5 0)" stroke="#000000" strokeWidth={4.2} strokeLinejoin="round">
        <path d="M0 -40H13A34.4 40 0 0 1 13 40H0Z" fill="#FFE566" />
        <ellipse rx="34.4" ry="40" fill="#FFE566" />
        <ellipse rx="18" ry="21" fill="#FFFFFF" />
        <path d="M-4.5 -7.5L8 0L-4.5 7.5Z" fill="#000000" strokeWidth={2.5} />
      </g>
    </svg>
  );
}

const SIZES = {
  sm: { mark: 28, text: 'text-lg' },
  md: { mark: 34, text: 'text-xl' },
  lg: { mark: 40, text: 'text-2xl' },
} as const;

export function Logo({
  size = 'md',
  suffix,
  className = '',
}: {
  size?: 'sm' | 'md' | 'lg';
  /** Small label after the name, e.g. "admin". */
  suffix?: string;
  className?: string;
}) {
  return (
    <span className={`inline-flex items-center gap-2 select-none ${className}`}>
      <LogoMark height={SIZES[size].mark} />
      <span className={`${SIZES[size].text} font-medium font-heading tracking-[-0.03em] leading-none text-white`}>Youpload</span>
      {suffix && <span className="text-sm font-medium text-subtle">{suffix}</span>}
    </span>
  );
}
