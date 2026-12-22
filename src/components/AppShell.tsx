import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { StudioRail, type StudioMenuItem } from '@youpload/shared/client/components/StudioRail';
import { SettingsSyncNotice } from '@youpload/shared/client/components/SettingsSyncNotice';
import { useAccountStore } from '@youpload/shared/client/store/accountStore';
import { UserMenu } from './UserMenu';
import { Calendar, HelpCircle, Settings, UploadCloud } from './ui/icons';

const NAV: StudioMenuItem[] = [
  { to: '/menu', label: 'Studio', icon: Calendar },
  { to: '/upload', label: 'Upload beats', icon: UploadCloud },
  { to: '/settings', label: 'Settings', icon: Settings },
];

// macOS draws the window buttons over the page: they get a strip of their own above the rail.
const isMac = window.electronAPI?.platform === 'darwin';

// @ts-expect-error WebkitAppRegion is Electron-only and missing from CSSProperties
const drag: CSSProperties = { WebkitAppRegion: 'drag' };

/** Google ended the access to the channel on screen. */
function AccessEndedNotice() {
  const channel = useAccountStore((state) => state.channels.find((c) => c.id === state.activeChannelId));
  if (!channel || channel.connected) return null;
  const to = channel.keyId ? `/connect?key=${encodeURIComponent(channel.keyId)}` : '/connect';
  return (
    <div role="alert" className="mt-8 -mb-2 flex items-center justify-between gap-4 rounded-card border border-danger bg-surface px-5 py-4">
      <p className="text-base text-white">Google ended the access to {channel.title}. Sign in again to upload and see your releases.</p>
      <Link to={to} className="shrink-0 inline-flex items-center h-10 px-5 rounded-control bg-accent hover:bg-accent-hover text-ink text-sm font-medium">
        Sign in again
      </Link>
    </div>
  );
}

const WARM_UP_MIN_MS = 400;
const SMOOTH_FRAME_MS = 25;
const SMOOTH_FRAMES = 12;

/**
 * The GPU builds its shaders the first time something is drawn, which freezes the first
 * animations after an install or update. With `onDone` the menu opens by itself (behind the
 * boot screen) and `onDone` is called once frames arrive smoothly. Returns whether it is open.
 */
function useWarmUp(onDone?: () => void): boolean {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!onDone) return;
    const startedAt = performance.now();
    let last = startedAt;
    let smooth = 0;
    let frame = requestAnimationFrame(function tick(now) {
      setOpen(true);
      smooth = now - last < SMOOTH_FRAME_MS ? smooth + 1 : 0;
      last = now;
      if (now - startedAt >= WARM_UP_MIN_MS && smooth >= SMOOTH_FRAMES) onDone();
      else frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [onDone]);

  return open;
}

/** Every page that belongs to a channel: the sidebar and the content beside it. */
export function AppShell({ children, onWarm }: { children: ReactNode; onWarm?: () => void }) {
  const { pathname } = useLocation();
  const warmUpOpen = useWarmUp(onWarm);

  return (
    <div className={`min-h-screen bg-inset text-white font-sans pl-[84px] ${isMac ? 'pt-5' : ''}`}>
      {isMac && <div aria-hidden="true" style={drag} className="fixed top-0 inset-x-0 h-11 z-30 bg-inset" />}
      <StudioRail
        pathname={pathname}
        nav={NAV}
        actions={[{ label: 'Help', icon: HelpCircle, to: '/help' }]}
        account={(props) => <UserMenu {...props} />}
        home={{ to: '/menu', label: 'Studio' }}
        className={`flex bottom-3 ${isMac ? 'top-11' : 'top-3'}`}
        heldOpen={warmUpOpen}
      />

      <main className="relative">
        <div key={pathname} className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 pb-16">
          <AccessEndedNotice />
          {children}
        </div>
      </main>
      <SettingsSyncNotice />
    </div>
  );
}
