import { useCallback, useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { LogoMark } from './ui/Logo';

/** One row of the menu: a page (`to`) or an action (`onClick`). */
export interface StudioMenuItem {
  label: string;
  icon: ComponentType<{ size?: number; className?: string }>;
  to?: string;
  /** Another path of the same page. */
  also?: string;
  onClick?: () => void;
}

// 50px square around a 20px icon when the rail is collapsed; the label is clipped, not removed.
const ITEM = 'flex items-center w-full h-[50px] px-[15px] rounded-control text-[15px] font-medium text-left whitespace-nowrap overflow-hidden transition-colors cursor-pointer';
const IDLE = 'text-muted hover:text-white hover:bg-surface';

export interface StudioMenuProps {
  pathname: string;
  nav: StudioMenuItem[];
  /** Rows at the bottom, above the account. */
  actions: StudioMenuItem[];
  accountOpen: boolean;
  onAccountOpenChange: (open: boolean) => void;
  account: (menu: { isOpen: boolean; onOpenChange: (open: boolean) => void }) => ReactNode;
}

function MenuRow({ item, pathname }: { item: StudioMenuItem; pathname: string }) {
  const { label, icon: Icon, to, also, onClick } = item;
  const content = (
    <>
      <Icon size={20} className="shrink-0" />
      <span className="rail-label ml-4 flex-1">{label}</span>
    </>
  );
  if (!to) {
    return (
      <button type="button" onClick={onClick} className={`${ITEM} ${IDLE}`}>
        {content}
      </button>
    );
  }
  const active = pathname === to || pathname === also;
  return (
    <Link to={to} aria-current={active ? 'page' : undefined} className={`${ITEM} ${active ? 'bg-accent text-ink' : IDLE}`}>
      {content}
    </Link>
  );
}

export function StudioMenu({ pathname, nav, actions, accountOpen, onAccountOpenChange, account }: StudioMenuProps) {
  return (
    <>
      <nav aria-label="Studio" className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-1">
        {nav.map((item) => <MenuRow key={item.label} item={item} pathname={pathname} />)}
      </nav>
      <div className="shrink-0 space-y-1 pt-2">
        {actions.map((item) => <MenuRow key={item.label} item={item} pathname={pathname} />)}
        {account({ isOpen: accountOpen, onOpenChange: onAccountOpenChange })}
      </div>
    </>
  );
}

// Short pauses keep the rail still when the pointer only brushes past it.
const OPEN_DELAY = 40;
const CLOSE_DELAY = 100;

/**
 * The studio menu on wide screens: a floating rail of icons. It opens over the content
 * under the pointer or keyboard focus, and stays open for as long as the pointer is on it.
 */
export function StudioRail({
  home,
  className,
  heldOpen = false,
  ...menu
}: Omit<StudioMenuProps, 'accountOpen' | 'onAccountOpenChange'> & {
  /** Where the logo leads. */
  home: { to: string; label: string };
  /** Vertical position, and from which width the rail is shown. */
  className: string;
  /** Open without a pointer on it. */
  heldOpen?: boolean;
}) {
  const { pathname } = menu;
  const [hovered, setHovered] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const timer = useRef(0);
  const pointerInside = useRef(false);
  const open = hovered || accountOpen || heldOpen;

  const hoverSoon = (next: boolean) => {
    pointerInside.current = next;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setHovered(next), next ? OPEN_DELAY : CLOSE_DELAY);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const collapse = useCallback(() => {
    window.clearTimeout(timer.current);
    setHovered(false);
    setAccountOpen(false);
  }, []);

  const shownPath = useRef(pathname);
  useEffect(() => {
    if (shownPath.current === pathname) return;
    shownPath.current = pathname;
    if (pointerInside.current) setAccountOpen(false);
    else collapse();
  }, [pathname, collapse]);

  useEffect(() => {
    if (!open) return;
    const from = window.scrollY;
    const onScroll = () => !pointerInside.current && Math.abs(window.scrollY - from) > 8 && collapse();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [collapse, open]);

  return (
    <aside
      data-open={open}
      onMouseEnter={() => hoverSoon(true)}
      onMouseLeave={() => hoverSoon(false)}
      onFocus={(e) => e.target.matches(':focus-visible') && setHovered(true)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setHovered(false)}
      className={`rail fixed left-3 z-40 flex-col p-2.5 rounded-card bg-ink border border-line-soft ${
        open ? 'w-64' : 'w-[72px]'
      } ${className}`}
    >
      <Link to={home.to} aria-label={home.label} className="shrink-0 h-[50px] mb-4 flex items-center pl-[3px] overflow-hidden">
        <LogoMark height={44} />
        <span className="rail-label ml-2.5 text-2xl font-medium font-heading tracking-[-0.03em] leading-none text-white">Youpload</span>
      </Link>
      <StudioMenu
        {...menu}
        actions={menu.actions.map((action) => ({ ...action, onClick: action.onClick && (() => { collapse(); action.onClick?.(); }) }))}
        accountOpen={accountOpen}
        onAccountOpenChange={setAccountOpen}
      />
    </aside>
  );
}
