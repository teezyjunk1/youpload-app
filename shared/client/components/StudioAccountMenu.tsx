import { useEffect, useRef, type ReactNode } from 'react';
import { ChannelAvatar } from './ChannelAvatar';
import { ChevronDown } from '@app/components/ui/icons';

/** Account row at the bottom of the studio sidebar. Its menu (`children`) opens upward. */
export function StudioAccountMenu({
  isOpen,
  onOpenChange,
  name,
  thumbnail,
  children,
}: {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  name: string;
  thumbnail: string | null;
  children: ReactNode;
}) {
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onPointer = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) onOpenChange(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onOpenChange(false);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [isOpen, onOpenChange]);

  return (
    <div className="relative" ref={menuRef}>
      {isOpen && (
        <div className="absolute bottom-full inset-x-0 mb-2 z-50 rounded-card border border-line bg-surface p-2.5 max-h-[calc(100dvh-7rem)] overflow-y-auto no-scrollbar animate-fade-in">
          {children}
        </div>
      )}

      <button
        type="button"
        onClick={() => onOpenChange(!isOpen)}
        aria-expanded={isOpen}
        aria-label={`Account: ${name}`}
        className="flex items-center w-full h-[50px] pl-[9px] pr-3 rounded-control text-[15px] text-white hover:bg-surface transition-colors cursor-pointer whitespace-nowrap overflow-hidden"
      >
        <ChannelAvatar src={thumbnail} name={name} className="w-8 h-8 text-sm" />
        <span className="rail-label ml-3 flex-1 min-w-0 truncate text-left">{name}</span>
        <ChevronDown size={18} className={`rail-label shrink-0 text-muted transition-transform ${isOpen ? '' : 'rotate-180'}`} />
      </button>
    </div>
  );
}
