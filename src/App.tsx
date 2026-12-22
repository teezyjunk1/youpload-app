import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { Outlet, useLocation, Navigate } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { useSettingsStore } from './store/settingsStore';
import { MandatoryUpdateModal } from './components/MandatoryUpdateModal';
import { BootScreen, type BootStepState } from './components/BootScreen';
import { prefetchDashboard } from '@youpload/shared/client/components/Menu/dashboardCache';
import { checkForUpdatesShared, markBootDone } from './utils/updateCheck';
import { clearToken, getYouTubeSession } from './utils/youtubeAuth';
import { setActiveChannelId } from '@youpload/shared/client/utils/activeChannel';
import { useAccountStore, type SessionChannel } from '@youpload/shared/client/store/accountStore';

const BOOT_MIN_MS = 1200;
const BOOT_MAX_MS = 6000;
const WARM_UP_MAX_MS = 2500;
const SESSION_CHECK_MS = 60_000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([promise, new Promise<null>((resolve) => window.setTimeout(() => resolve(null), ms))]);
}

/** Makes a channel the one this window works with. */
function openChannel(channel: SessionChannel) {
  const { isAuthenticated, userId, setAuth, setUserId } = useSettingsStore.getState();
  setActiveChannelId(channel.id);
  setAuth(true, channel.title, channel.thumbnail);
  if (!isAuthenticated || userId !== channel.id) setUserId(channel.id);
}

/** Reads the connected channels from the local server. Returns whether the active one can be used. */
async function loadSession(): Promise<boolean> {
  const session = await getYouTubeSession();
  useAccountStore.getState().setSession({ channels: session.channels, activeChannelId: session.channel?.id ?? null });
  if (session.channel) openChannel(session.channel);
  return session.connected;
}

function AppContent() {
  const isAuthenticated = useSettingsStore((state) => state.isAuthenticated);
  const { pathname } = useLocation();
  const [booting, setBooting] = useState(true);
  const [bootSteps, setBootSteps] = useState<Record<'channel' | 'updates' | 'data', BootStepState>>({
    channel: 'active',
    updates: 'active',
    data: 'pending',
  });
  const bootStarted = useRef(false);
  /** The interface is drawn behind the boot screen, see `useWarmUp` in AppShell. */
  const [warmingUp, setWarmingUp] = useState(false);
  const warmUpDone = useRef<(() => void) | null>(null);
  const onWarm = useCallback(() => warmUpDone.current?.(), []);

  // Read the channel, look for updates and warm the dashboard before showing
  // the interface, so Studio opens fully loaded.
  useEffect(() => {
    if (bootStarted.current) return;
    bootStarted.current = true;
    const startedAt = Date.now();
    const finish = () => {
      setBooting(false);
      markBootDone();
    };
    window.setTimeout(finish, BOOT_MAX_MS);

    const updates = withTimeout(checkForUpdatesShared(), 4000).then(() => setBootSteps((prev) => ({ ...prev, updates: 'done' })));
    void (async () => {
      const connected = await loadSession().catch((err) => {
        console.error('[Youpload] The channel could not be read:', err);
        return false;
      });
      setBootSteps((prev) => ({ ...prev, channel: 'done', data: 'active' }));
      const { userId } = useSettingsStore.getState();
      if (connected && userId) await withTimeout(prefetchDashboard(userId).catch(() => {}), 4000);
      setBootSteps((prev) => ({ ...prev, data: 'done' }));
      if (useSettingsStore.getState().isAuthenticated) {
        const warm = new Promise<void>((resolve) => { warmUpDone.current = resolve; });
        setWarmingUp(true);
        await withTimeout(warm, WARM_UP_MAX_MS);
      }
      await updates;
      window.setTimeout(finish, Math.max(0, BOOT_MIN_MS - (Date.now() - startedAt)));
    })();
  }, []);

  useEffect(() => window.electronAPI?.onChannelConnected((channel) => {
    clearToken();
    openChannel(channel);
    void loadSession().catch(() => {});
  }), []);

  // Google can end the access at any time: notice it while the app stays open.
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (useSettingsStore.getState().isAuthenticated) void loadSession().catch(() => {});
    }, SESSION_CHECK_MS);
    return () => window.clearInterval(timer);
  }, []);

  const page = () => {
    if (pathname === '/connect') return <Outlet />;
    if (!isAuthenticated) return <Navigate to="/connect" replace />;
    if (pathname === '/') return <Navigate to="/menu" replace />;
    return (
      <AppShell onWarm={booting ? onWarm : undefined}>
        <Outlet />
      </AppShell>
    );
  };

  if (!booting) return <Fragment key="live">{page()}</Fragment>;

  return (
    <Fragment key="boot">
      {/* @ts-expect-error React 18 does not know `inert` yet */}
      {warmingUp && <div inert="" aria-hidden="true">{page()}</div>}
      {/* Not fully opaque: the browser would skip drawing what is behind it. */}
      <div className="fixed inset-0 z-50 opacity-[0.999]">
        <BootScreen
          steps={[
            { label: 'Opening your channel', state: bootSteps.channel },
            { label: 'Checking for updates', state: bootSteps.updates },
            { label: 'Loading your releases', state: bootSteps.data },
          ]}
        />
      </div>
    </Fragment>
  );
}

/** The update modal sits outside the routed content so it keeps its state across the boot screen. */
export default function App() {
  return (
    <>
      <AppContent />
      <MandatoryUpdateModal />
    </>
  );
}
