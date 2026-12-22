import { useState, useEffect } from 'react';
import { useSettingsStore } from '../../store/settingsStore';
import { addLog } from '@youpload/shared/client/store/logStore';
import { Button } from '@youpload/shared/client/components/ui/Button';
import { SettingsCard } from '@youpload/shared/client/components/Settings/settingsUi';

/** Signing in to Pinterest: a login window, the Firefox session, or a pasted cookie. */
export function PinterestCard() {
  const { isPinterestConnected, pinterestProfile, setPinterestAuth } = useSettingsStore();
  const [connectingPinterest, setConnectingPinterest] = useState(false);
  const [browserWaiting, setBrowserWaiting] = useState(false);
  const [showCookieInput, setShowCookieInput] = useState(false);
  const [cookieValue, setCookieValue] = useState('');
  const [cookieLoading, setCookieLoading] = useState(false);
  const [cookieError, setCookieError] = useState<string | null>(null);

  const handleConnectPinterestWithCookie = async () => {
    if (!cookieValue.trim()) {
      setCookieError('Please enter a valid cookie or _pinterest_sess value');
      return;
    }
    if (typeof window === 'undefined' || !window.electronAPI?.pinterestConnectCookie) return;
    setCookieLoading(true);
    setCookieError(null);
    try {
      const res = await window.electronAPI.pinterestConnectCookie(cookieValue.trim());
      if (res?.success && res.profile) {
        setPinterestAuth(true, res.profile);
        setShowCookieInput(false);
        setCookieValue('');
        addLog('auth', `Pinterest account connected via cookie: @${res.profile.username || 'User'}`, 'User');
      } else {
        setCookieError(res?.error || 'Failed to authenticate with cookie. Please check the value.');
      }
    } catch (err: any) {
      setCookieError(err?.message || 'Connection failed');
    } finally {
      setCookieLoading(false);
    }
  };

  useEffect(() => {
    if (isPinterestConnected) {
      setBrowserWaiting(false);
    }
  }, [isPinterestConnected]);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.electronAPI?.onPinterestStatusChange) {
      const unsub = window.electronAPI.onPinterestStatusChange((data: any) => {
        if (data?.windowClosed) {
          setBrowserWaiting(false);
        }
      });
      return unsub;
    }
  }, []);

  const handleConnectPinterest = async () => {
    if (typeof window !== 'undefined' && window.electronAPI?.pinterestConnect) {
      setConnectingPinterest(true);
      try {
        const res = await window.electronAPI.pinterestConnect();
        if (res?.success && res.profile) {
          setPinterestAuth(true, res.profile);
          setBrowserWaiting(false);
          addLog('auth', `Pinterest account connected: ${res.profile.username || 'User'}`, 'User');
        } else if (res?.browserOpened) {
          setBrowserWaiting(true);
        }
      } catch (err) {
        console.error('Failed to connect Pinterest:', err);
      } finally {
        setConnectingPinterest(false);
      }
    }
  };

  const handleOpenPinterestBrowser = async () => {
    if (typeof window !== 'undefined' && window.electronAPI?.pinterestOpenBrowser) {
      setBrowserWaiting(true);
      const res = await window.electronAPI.pinterestOpenBrowser();
      if (res?.declined) setBrowserWaiting(false);
    }
  };

  const handleDisconnectPinterest = async () => {
    if (typeof window !== 'undefined' && window.electronAPI?.pinterestDisconnect) {
      try {
        await window.electronAPI.pinterestDisconnect();
        setPinterestAuth(false, null);
        addLog('auth', 'Pinterest account disconnected', 'User');
      } catch (err) {
        console.error('Failed to disconnect Pinterest:', err);
      }
    }
  };

  const pinterestName = pinterestProfile?.username
    ? `@${pinterestProfile.username}`
    : pinterestProfile?.fullName || 'Pinterest account';

  return (
    <SettingsCard
      title="Pinterest"
      description="Pick covers from your feed while you upload."
    >
      <div className="flex flex-col sm:flex-row sm:items-center gap-4">
        <div className="flex items-center gap-4 flex-1 min-w-0">
          {isPinterestConnected && pinterestProfile?.thumbnail ? (
            <img src={pinterestProfile.thumbnail} alt="" className="w-12 h-12 rounded-full object-cover shrink-0" />
          ) : (
            <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${isPinterestConnected ? 'bg-[#E60023] text-white' : 'bg-raised text-subtle'}`}>
              <svg className="w-6 h-6 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 0C5.373 0 0 5.372 0 12c0 5.084 3.163 9.426 7.627 11.174-.105-.949-.2-2.405.042-3.441.218-.937 1.407-5.965 1.407-5.965s-.359-.719-.359-1.782c0-1.668.967-2.914 2.171-2.914 1.023 0 1.518.769 1.518 1.69 0 1.029-.655 2.568-.994 3.995-.283 1.194.599 2.169 1.777 2.169 2.133 0 3.772-2.249 3.772-5.495 0-2.873-2.064-4.882-5.012-4.882-3.414 0-5.418 2.561-5.418 5.207 0 1.031.397 2.138.893 2.738a.36.36 0 0 1 .083.345l-.333 1.36c-.053.22-.174.267-.402.161-1.499-.698-2.436-2.889-2.436-4.649 0-3.785 2.75-7.262 7.929-7.262 4.163 0 7.398 2.967 7.398 6.931 0 4.136-2.607 7.464-6.227 7.464-1.216 0-2.359-.631-2.75-1.378l-.748 2.853c-.271 1.043-1.002 2.35-1.492 3.146C9.57 23.812 10.763 24 12 24c6.627 0 12-5.373 12-12 0-6.628-5.373-12-12-12z" />
              </svg>
            </span>
          )}
          <div className="min-w-0">
            <p className="text-base font-medium text-white truncate">
              {isPinterestConnected ? pinterestName : 'Not connected'}
            </p>
            {isPinterestConnected ? (
              <p className="mt-0.5 text-xs font-medium text-block-mint flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-current" />
                Connected
                {pinterestProfile?.fullName && pinterestProfile?.username && pinterestProfile.fullName !== pinterestProfile.username && (
                  <span className="text-muted font-normal">· {pinterestProfile.fullName}</span>
                )}
              </p>
            ) : browserWaiting ? (
              <p className="mt-0.5 text-xs font-medium text-accent">Login window is open — sign in and Youpload connects automatically.</p>
            ) : (
              <p className="mt-0.5 text-xs text-muted">Sign in through a login window or your browser.</p>
            )}
          </div>
        </div>
        {isPinterestConnected ? (
          <Button size="sm" variant="quiet" onClick={handleDisconnectPinterest} className="!text-danger">
            Disconnect
          </Button>
        ) : (
          <Button size="sm" onClick={handleConnectPinterest} disabled={connectingPinterest}>
            {connectingPinterest ? 'Connecting…' : browserWaiting ? 'Waiting for login…' : 'Connect Pinterest'}
          </Button>
        )}
      </div>

      {!isPinterestConnected && (
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
          <span>Other ways to sign in:</span>
          <button
            type="button"
            onClick={handleOpenPinterestBrowser}
            className="font-medium text-white underline underline-offset-2 hover:text-accent cursor-pointer"
            title="Auto-detects an active session if you use Firefox"
          >
            Firefox session
          </button>
          <button
            type="button"
            onClick={() => setShowCookieInput(!showCookieInput)}
            aria-expanded={showCookieInput}
            className="font-medium text-white underline underline-offset-2 hover:text-accent cursor-pointer"
          >
            Paste a cookie
          </button>
        </div>
      )}

      {!isPinterestConnected && showCookieInput && (
        <div className="mt-3 p-4 bg-surface rounded-control text-xs animate-slide-up">
          <p className="text-muted mb-2 leading-relaxed">
            Paste your <code className="text-accent bg-raised px-1 py-0.5 rounded">_pinterest_sess</code> value or the whole cookie string.
          </p>
          <div className="flex gap-2">
            <input
              type="text"
              value={cookieValue}
              onChange={(e) => {
                setCookieValue(e.target.value);
                setCookieError(null);
              }}
              placeholder="_pinterest_sess=…"
              aria-label="Pinterest cookie"
              className="flex-1 px-3 py-2 bg-inset border border-line-soft rounded-control text-white text-xs outline-none focus:border-accent"
            />
            <Button size="sm" onClick={handleConnectPinterestWithCookie} disabled={cookieLoading}>
              {cookieLoading ? 'Connecting…' : 'Connect'}
            </Button>
          </div>
          {cookieError && <p role="alert" className="mt-2 text-danger font-medium">{cookieError}</p>}
          <ol className="mt-3 pt-3 border-t border-line-soft text-xs text-muted leading-relaxed list-decimal list-inside space-y-0.5">
            <li>Open <strong className="text-white">pinterest.com</strong> in a browser where you’re signed in.</li>
            <li>
              Press <kbd className="bg-surface px-1 rounded border border-line-soft text-white">F12</kbd> → <strong className="text-white">Application</strong> → <strong className="text-white">Cookies</strong> → <strong className="text-white">pinterest.com</strong>.
            </li>
            <li>Copy the value of <strong className="text-white">_pinterest_sess</strong> and paste it above.</li>
          </ol>
        </div>
      )}
    </SettingsCard>
  );
}
