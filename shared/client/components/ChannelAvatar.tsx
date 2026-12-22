export function ChannelAvatar({ src, name, className }: { src?: string | null; name?: string | null; className: string }) {
  return src ? (
    <img src={src} alt="" referrerPolicy="no-referrer" className={`rounded-full object-cover shrink-0 ${className}`} />
  ) : (
    <span className={`rounded-full bg-accent text-ink font-medium flex items-center justify-center shrink-0 ${className}`}>
      {name?.trim().charAt(0).toUpperCase() || 'Y'}
    </span>
  );
}

export const MENU_ITEM =
  'flex items-center gap-3 w-full min-h-10 px-3 py-1.5 rounded-control text-[15px] text-white hover:bg-raised transition-colors text-left cursor-pointer';
