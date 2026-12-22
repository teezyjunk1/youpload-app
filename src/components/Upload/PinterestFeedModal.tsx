import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useSettingsStore } from '../../store/settingsStore';
import type { PinterestPin } from '../../vite-env';

interface PinterestFeedModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddFiles: (files: File[]) => void;
}

export function PinterestFeedModal({ isOpen, onClose, onAddFiles }: PinterestFeedModalProps) {
  const { isPinterestConnected, pinterestProfile, setPinterestAuth } = useSettingsStore();

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [pins, setPins] = useState<PinterestPin[]>([]);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState({ current: 0, total: 0 });
  const [nextBookmark, setNextBookmark] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeSearchQuery, setActiveSearchQuery] = useState('');
  const [sensitiveNotice, setSensitiveNotice] = useState<{
    isSensitive: boolean;
    originalQuery?: string;
    fallbackQuery?: string;
    suggestions?: string[];
  } | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [filterHighResOnly, setFilterHighResOnly] = useState(false);
  const [filterOrientation, setFilterOrientation] = useState<'all' | 'landscape' | 'portrait'>('all');
  const [browserWaiting, setBrowserWaiting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showCookieInput, setShowCookieInput] = useState(false);
  const [cookieValue, setCookieValue] = useState('');
  const [cookieLoading, setCookieLoading] = useState(false);
  const [cookieError, setCookieError] = useState<string | null>(null);

  const handleConnectWithCookie = async () => {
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
        fetchFeed(true);
      } else {
        setCookieError(res?.error || 'Failed to authenticate with cookie. Please check the value.');
      }
    } catch (err: any) {
      setCookieError(err?.message || 'Connection failed');
    } finally {
      setCookieLoading(false);
    }
  };

  // Load feed on open if connected
  useEffect(() => {
    if (isOpen && isPinterestConnected) {
      setBrowserWaiting(false);
      if (pins.length === 0) {
        fetchFeed(false);
      }
    }
  }, [isOpen, isPinterestConnected]);

  // Lock body scroll and listen for Escape key when modal is open
  useEffect(() => {
    if (isOpen) {
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      const handleEsc = (e: KeyboardEvent) => {
        if (e.key === 'Escape') onClose();
      };
      window.addEventListener('keydown', handleEsc);
      return () => {
        document.body.style.overflow = prevOverflow;
        window.removeEventListener('keydown', handleEsc);
      };
    }
  }, [isOpen, onClose]);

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

  const fetchFeed = async (isReload = false, customQuery?: string) => {
    if (typeof window === 'undefined' || !window.electronAPI?.pinterestGetFeed) return;

    setLoading(true);
    setError(null);

    const queryToUse = customQuery !== undefined ? customQuery : activeSearchQuery;
    const isSearch = Boolean(queryToUse && queryToUse.trim());
    const limit = isSearch ? 50 : 100;

    try {
      const bookmarkToUse = isReload && nextBookmark && nextBookmark !== '-end-' ? nextBookmark : undefined;
      let res = await window.electronAPI.pinterestGetFeed({
        limit,
        bookmark: bookmarkToUse,
        query: isSearch ? queryToUse.trim() : undefined,
      });

      if (isReload && bookmarkToUse && (res?.error || !res?.pins || res.pins.length === 0)) {
        res = await window.electronAPI.pinterestGetFeed({
          limit,
          query: isSearch ? queryToUse.trim() : undefined,
        });
      }

      if (res?.error) {
        setError(res.error);
      } else if (res?.pins) {
        // Enforce photo-only pins (no GIFs)
        const photoOnlyPins = res.pins.filter((pin) => {
          const orig = (pin.origUrl || '').toLowerCase();
          const prev = (pin.previewUrl || '').toLowerCase();
          return !orig.includes('.gif') && !prev.includes('.gif');
        });
        setPins(photoOnlyPins);
        setNextBookmark(res.nextBookmark || null);

        if (res.fallbackQuery) {
          setSensitiveNotice({
            isSensitive: true,
            originalQuery: res.originalQuery || queryToUse,
            fallbackQuery: res.fallbackQuery,
            suggestions: res.suggestions || [],
          });
        } else if (res.isSensitive && res.pins.length === 0) {
          setSensitiveNotice({
            isSensitive: true,
            originalQuery: queryToUse,
            suggestions: res.suggestions || [],
          });
        } else {
          setSensitiveNotice(null);
        }

        if (isReload) {
          setSelectedIds(new Set());
          scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch Pinterest feed');
    } finally {
      setLoading(false);
    }
  };

  const handleSearchSubmit = () => {
    const trimmed = searchQuery.trim();
    setActiveSearchQuery(trimmed);
    setSelectedIds(new Set());
    setNextBookmark(null);
    setSensitiveNotice(null);
    fetchFeed(false, trimmed);
  };

  const handleClearSearch = () => {
    setSearchQuery('');
    setActiveSearchQuery('');
    setSelectedIds(new Set());
    setNextBookmark(null);
    setSensitiveNotice(null);
    fetchFeed(false, '');
  };

  const handleConnect = async () => {
    if (typeof window === 'undefined' || !window.electronAPI?.pinterestConnect) return;
    setLoading(true);
    setError(null);
    try {
      const res = await window.electronAPI.pinterestConnect();
      if (res?.success && res.profile) {
        setPinterestAuth(true, res.profile);
        setBrowserWaiting(false);
        fetchFeed(true);
      } else if (res?.browserOpened) {
        setBrowserWaiting(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Connection failed');
    } finally {
      setLoading(false);
    }
  };

  const toggleSelect = (pin: PinterestPin) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(pin.id)) {
        next.delete(pin.id);
      } else {
        next.add(pin.id);
      }
      return next;
    });
  };

  const clearSelection = () => {
    setSelectedIds(new Set());
  };

  const handleImport = async () => {
    const selectedPins = pins.filter((p) => selectedIds.has(p.id));
    if (selectedPins.length === 0) return;

    setDownloading(true);
    setDownloadProgress({ current: 0, total: selectedPins.length });

    const downloadedFiles: File[] = [];

    for (let i = 0; i < selectedPins.length; i++) {
      const pin = selectedPins[i];
      setDownloadProgress({ current: i + 1, total: selectedPins.length });

      try {
        if (window.electronAPI?.pinterestDownloadImage) {
          const res = await window.electronAPI.pinterestDownloadImage(pin.origUrl);
          if (res.success && res.base64) {
            const byteCharacters = atob(res.base64);
            const byteArray = Uint8Array.from(byteCharacters, (c) => c.charCodeAt(0));
            const mimeType = res.contentType || 'image/jpeg';
            const ext = mimeType.includes('png') ? 'png' : mimeType.includes('webp') ? 'webp' : 'jpg';
            const blob = new Blob([byteArray], { type: mimeType });
            const file = new File([blob], `pinterest-${pin.id}.${ext}`, { type: mimeType });
            downloadedFiles.push(file);
          }
        }
      } catch (err) {
        console.error(`Failed to download pin ${pin.id}:`, err);
      }
    }

    setDownloading(false);

    if (downloadedFiles.length > 0) {
      onAddFiles(downloadedFiles);
      clearSelection();
      onClose();
    }
  };

  if (!isOpen) return null;

  const displayedPins = pins.filter((p) => {
    if (filterHighResOnly && !p.isHighQuality) return false;
    if (filterOrientation === 'landscape' && !(p.width > p.height * 1.15)) return false;
    if (filterOrientation === 'portrait' && !(p.height > p.width * 1.15)) return false;
    return true;
  });

  return createPortal(
    <div 
      className="fixed inset-0 z-[110] flex items-center justify-center p-4 sm:p-6 bg-black/75 animate-fade-in select-none font-sans"
      onClick={onClose}
    >
      <div 
        className="relative w-full max-w-5xl h-[88vh] bg-surface border border-line rounded-card flex flex-col overflow-hidden text-white"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-6 py-4 sm:py-5 border-b border-line flex items-center justify-between gap-4 bg-inset">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-control bg-[#E60023] border border-line flex-shrink-0 flex items-center justify-center">
              <svg className="w-6 h-6 text-white fill-current" viewBox="0 0 24 24">
                <path d="M12 0C5.373 0 0 5.372 0 12c0 5.084 3.163 9.426 7.627 11.174-.105-.949-.2-2.405.042-3.441.218-.937 1.407-5.965 1.407-5.965s-.359-.719-.359-1.782c0-1.668.967-2.914 2.171-2.914 1.023 0 1.518.769 1.518 1.69 0 1.029-.655 2.568-.994 3.995-.283 1.194.599 2.169 1.777 2.169 2.133 0 3.772-2.249 3.772-5.495 0-2.873-2.064-4.882-5.012-4.882-3.414 0-5.418 2.561-5.418 5.207 0 1.031.397 2.138.893 2.738a.36.36 0 0 1 .083.345l-.333 1.36c-.053.22-.174.267-.402.161-1.499-.698-2.436-2.889-2.436-4.649 0-3.785 2.75-7.262 7.929-7.262 4.163 0 7.398 2.967 7.398 6.931 0 4.136-2.607 7.464-6.227 7.464-1.216 0-2.359-.631-2.75-1.378l-.748 2.853c-.271 1.043-1.002 2.35-1.492 3.146C9.57 23.812 10.763 24 12 24c6.627 0 12-5.373 12-12 0-6.628-5.373-12-12-12z" />
              </svg>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-medium tracking-tight text-white truncate font-heading">
                  {activeSearchQuery ? `Search: "${activeSearchQuery}"` : 'Pinterest Recommendations'}
                </h2>
                <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-accent text-ink border border-ink flex-shrink-0">
                  {activeSearchQuery ? '50 Photos' : '100 Photos'}
                </span>
              </div>
              <p className="text-xs text-muted truncate mt-0.5">
                {activeSearchQuery
                  ? `Showing top 50 photos for "${activeSearchQuery}"`
                  : isPinterestConnected 
                    ? (pinterestProfile?.username ? `Personalized feed for @${pinterestProfile.username}` : 'Personalized feed from your profile')
                    : 'Connect your account to access your recommendations'
                }
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {isPinterestConnected && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSearchSubmit();
                }}
                className="relative flex items-center"
              >
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search pins (e.g. wallpapers)..."
                  className="w-44 sm:w-64 md:w-72 pl-9 pr-8 py-2 bg-inset border border-line rounded-control text-xs font-medium text-white placeholder:text-muted/60 focus:outline-none transition-all"
                />
                <svg className="w-4 h-4 text-muted absolute left-3 pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                {searchQuery && (
                  <button
                    type="button"
                    onClick={handleClearSearch}
                    className="absolute right-2.5 w-4 h-4 text-muted hover:text-white flex items-center justify-center text-xs cursor-pointer"
                    title="Clear search"
                  >
                    ✕
                  </button>
                )}
              </form>
            )}

            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-control bg-inset border border-line flex items-center justify-center text-white hover:bg-accent hover:text-ink transition-all cursor-pointer flex-shrink-0 hover:border-white"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Toolbar */}
        {isPinterestConnected && (
          <div className="px-6 py-3 border-b border-line bg-inset flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              {/* Orientation Pills */}
              <div className="flex items-center bg-surface p-1 rounded-tray border border-line">
                <button
                  type="button"
                  onClick={() => setFilterOrientation('all')}
                  className={`px-3 py-1 rounded-control font-medium transition-all cursor-pointer ${
                    filterOrientation === 'all'
                      ? 'bg-white text-ink font-medium'
                      : 'text-muted hover:text-white'
                  }`}
                >
                  All Proportions
                </button>
                <button
                  type="button"
                  onClick={() => setFilterOrientation('landscape')}
                  className={`px-3 py-1 rounded-control font-medium transition-all cursor-pointer flex items-center gap-1.5 ${
                    filterOrientation === 'landscape'
                      ? 'bg-white text-ink font-medium'
                      : 'text-muted hover:text-white'
                  }`}
                >
                  <span>16:9 Landscape</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFilterOrientation('portrait')}
                  className={`px-3 py-1 rounded-control font-medium transition-all cursor-pointer flex items-center gap-1.5 ${
                    filterOrientation === 'portrait'
                      ? 'bg-white text-ink font-medium'
                      : 'text-muted hover:text-white'
                  }`}
                >
                  <span>9:16 Portrait</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setFilterHighResOnly(!filterHighResOnly)}
                className={`px-3 py-1.5 rounded-control border border-line font-medium transition-all cursor-pointer flex items-center gap-1.5  hover:border-white ${
                  filterHighResOnly
                    ? 'bg-white text-ink '
                    : 'bg-surface text-muted hover:text-white '
                }`}
              >
                <span>HD / 1080p+ Only</span>
                {filterHighResOnly && <span className="text-ink font-medium">✓</span>}
              </button>

              {selectedIds.size > 0 && (
                <button
                  type="button"
                  onClick={clearSelection}
                  className="px-3 py-1.5 rounded-control bg-surface border border-line text-muted hover:text-white hover:bg-accent transition-all cursor-pointer hover:border-white"
                >
                  Clear Selection
                </button>
              )}
            </div>

            <div className="flex items-center gap-3">
              <span className="text-muted font-normal">
                Selected: <strong className="text-white font-medium">{selectedIds.size}</strong> photo{selectedIds.size !== 1 ? 's' : ''}
              </span>

              <button
                type="button"
                onClick={() => fetchFeed(true)}
                disabled={loading}
                className="px-3.5 py-1.5 rounded-control bg-surface border border-line text-white font-medium transition-all cursor-pointer disabled:opacity-50 flex items-center gap-2 hover:border-white"
                title={activeSearchQuery ? 'Reload other 50 photos for this search' : 'Reload other 100 photos'}
              >
                <svg className={`w-3.5 h-3.5 text-muted ${loading ? 'animate-spin text-white' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
                <span>{loading ? 'Refreshing...' : activeSearchQuery ? 'Reload 50 Photos' : 'Reload 100 Photos'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Modal Body */}
        <div ref={scrollContainerRef} className="flex-1 overflow-y-auto p-6 custom-scrollbar">
          {!isPinterestConnected ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-8 max-w-md mx-auto">
              <div className="w-16 h-16 rounded-card bg-white border border-white flex items-center justify-center mb-6">
                <svg className="w-9 h-9 text-[#E60023] fill-current" viewBox="0 0 24 24">
                  <path d="M12 0C5.373 0 0 5.372 0 12c0 5.084 3.163 9.426 7.627 11.174-.105-.949-.2-2.405.042-3.441.218-.937 1.407-5.965 1.407-5.965s-.359-.719-.359-1.782c0-1.668.967-2.914 2.171-2.914 1.023 0 1.518.769 1.518 1.69 0 1.029-.655 2.568-.994 3.995-.283 1.194.599 2.169 1.777 2.169 2.133 0 3.772-2.249 3.772-5.495 0-2.873-2.064-4.882-5.012-4.882-3.414 0-5.418 2.561-5.418 5.207 0 1.031.397 2.138.893 2.738a.36.36 0 0 1 .083.345l-.333 1.36c-.053.22-.174.267-.402.161-1.499-.698-2.436-2.889-2.436-4.649 0-3.785 2.75-7.262 7.929-7.262 4.163 0 7.398 2.967 7.398 6.931 0 4.136-2.607 7.464-6.227 7.464-1.216 0-2.359-.631-2.75-1.378l-.748 2.853c-.271 1.043-1.002 2.35-1.492 3.146C9.57 23.812 10.763 24 12 24c6.627 0 12-5.373 12-12 0-6.628-5.373-12-12-12z" />
                </svg>
              </div>
              <h3 className="text-xl font-medium text-white mb-2 font-heading">Connect Pinterest</h3>
              <p className="text-sm text-muted font-normal mb-6 leading-relaxed">
                {browserWaiting
                  ? 'Login is open. Sign in to your Pinterest account — Youpload connects automatically.'
                  : 'Connect your Pinterest account once to browse your personalized recommendations and select original quality photos with one click.'}
              </p>
              <div className="w-full flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={handleConnect}
                  disabled={loading}
                  className="w-full py-3.5 px-6 rounded-control bg-[#E60023] border border-line text-white font-medium text-sm transition-all cursor-pointer disabled:opacity-50 hover:border-white"
                >
                  {loading
                    ? 'Connecting...'
                    : browserWaiting
                    ? 'Waiting for browser login...'
                    : 'Log in with Pinterest'}
                </button>

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setShowCookieInput(!showCookieInput)}
                    className="text-xs font-medium text-muted hover:text-accent transition-colors cursor-pointer underline underline-offset-2"
                  >
                    {showCookieInput ? 'Hide manual cookie option' : 'Alternative: Connect via Session Cookie'}
                  </button>
                </div>

                {showCookieInput && (
                  <div className="mt-3 p-4 bg-inset rounded-control text-left">
                    <p className="text-xs text-muted mb-2 font-normal">
                      Enter your <code className="text-white tabular-nums font-medium bg-surface px-1.5 py-0.5 rounded-[4px] border border-line">_pinterest_sess</code> cookie value:
                    </p>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={cookieValue}
                        onChange={(e) => {
                          setCookieValue(e.target.value);
                          setCookieError(null);
                        }}
                        placeholder="_pinterest_sess=... or full cookie string"
                        className="flex-1 px-3 py-2 bg-surface border border-line rounded-control text-white text-xs font-medium outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleConnectWithCookie}
                        disabled={cookieLoading}
                        className="px-4 py-2 bg-[#E60023] border border-line text-white font-medium rounded-control text-sm transition-all disabled:opacity-50 cursor-pointer hover:border-white"
                      >
                        {cookieLoading ? 'Connecting...' : 'Connect'}
                      </button>
                    </div>
                    {cookieError && (
                      <div className="mt-2 text-danger text-xs font-medium">{cookieError}</div>
                    )}
                    <div className="mt-3 pt-2.5 border-t border-line text-xs text-muted leading-normal space-y-1">
                      <div className="font-medium text-white">Where to get your cookie in 10 seconds:</div>
                      <div>1. Open <strong className="text-white">pinterest.com</strong> in your browser where you are logged in</div>
                      <div>2. Press <kbd className="bg-surface px-1 py-0.5 rounded-[4px] border border-line text-white tabular-nums">F12</kbd> → Tab <strong className="text-white">Application</strong> (or Storage) → Cookies → <strong className="text-white">https://www.pinterest.com</strong></div>
                      <div>3. Double-click the Value of <strong className="text-white">_pinterest_sess</strong>, copy and paste it above.</div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : loading ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-8">
              <div className="w-12 h-12 border-4 border-inset border-t-accent rounded-full animate-spin mb-4" />
              <p className="text-base font-medium text-white font-heading">
                {pins.length === 0
                  ? activeSearchQuery
                    ? `Searching 50 photos for "${activeSearchQuery}"...`
                    : 'Loading 100 Pinterest recommendations...'
                  : activeSearchQuery
                    ? `Refreshing 50 photos for "${activeSearchQuery}"...`
                    : 'Refreshing 100 recommendations...'}
              </p>
              <p className="text-xs font-normal text-muted mt-1">
                {activeSearchQuery
                  ? 'Fetching high-resolution originals from search results'
                  : 'Fetching high-resolution originals from your home feed'}
              </p>
            </div>
          ) : error ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-8">
              <p className="text-danger font-medium mb-4 text-sm">{error}</p>
              <button
                type="button"
                onClick={() => fetchFeed(pins.length > 0)}
                className="px-5 py-2.5 rounded-control bg-surface border border-line text-white text-xs font-medium cursor-pointer transition-all hover:border-white"
              >
                Try Again
              </button>
            </div>
          ) : displayedPins.length === 0 ? (
            sensitiveNotice?.isSensitive ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-8 max-w-lg mx-auto text-white">
                <div className="w-14 h-14 rounded-control bg-accent border border-ink text-ink flex items-center justify-center mb-4">
                  <svg className="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                </div>
                <h3 className="text-lg font-medium text-white mb-2 font-heading">
                  Search for "{activeSearchQuery}" is restricted
                </h3>
                <p className="text-xs text-muted font-normal mb-6 leading-relaxed">
                  Pinterest blocks standalone searches for "{activeSearchQuery}" under its content safety policy. Try one of these popular alternatives:
                </p>
                {sensitiveNotice.suggestions && sensitiveNotice.suggestions.length > 0 && (
                  <div className="flex flex-wrap items-center justify-center gap-2 mb-6">
                    {sensitiveNotice.suggestions.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => {
                          setSearchQuery(s);
                          setActiveSearchQuery(s);
                          setSelectedIds(new Set());
                          setNextBookmark(null);
                          setSensitiveNotice(null);
                          fetchFeed(false, s);
                        }}
                        className="px-4 py-2 rounded-control bg-surface border border-line text-white font-medium text-xs transition-all cursor-pointer flex items-center gap-1.5 hover:border-white"
                      >
                        <span>🔎</span>
                        <span>{s}</span>
                      </button>
                    ))}
                  </div>
                )}
                <button
                  type="button"
                  onClick={handleClearSearch}
                  className="px-5 py-2.5 rounded-control bg-surface border border-line text-white text-sm font-medium transition-all cursor-pointer hover:border-white"
                >
                  Clear search & return to recommendations
                </button>
              </div>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center p-8 text-muted">
                <p className="text-base font-medium">
                  {activeSearchQuery ? `No pins found for "${activeSearchQuery}"` : 'No pins found in this view'}
                </p>
                {activeSearchQuery && (
                  <button
                    type="button"
                    onClick={handleClearSearch}
                    className="mt-3 px-4 py-2 rounded-control bg-surface border border-line text-white text-sm font-medium transition-all cursor-pointer hover:border-white"
                  >
                    Clear search & return to recommendations
                  </button>
                )}
                {filterHighResOnly && (
                  <button
                    type="button"
                    onClick={() => setFilterHighResOnly(false)}
                    className="mt-3 text-xs font-medium text-accent hover:underline cursor-pointer"
                  >
                    Show all resolutions
                  </button>
                )}
                {filterOrientation !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setFilterOrientation('all')}
                    className="mt-2 text-xs font-medium text-accent hover:underline cursor-pointer"
                  >
                    Show all proportions
                  </button>
                )}
              </div>
            )
          ) : (
            <div className="space-y-6">
              {/* Fallback notification for sensitive queries */}
              {sensitiveNotice?.fallbackQuery && (
                <div className="p-3.5 rounded-control bg-accent border border-ink text-ink text-xs font-medium flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="text-base">⚠️</span>
                    <span>
                      Pinterest restricted <strong>"{sensitiveNotice.originalQuery}"</strong>. Showing results for <strong>"{sensitiveNotice.fallbackQuery}"</strong>.
                    </span>
                  </div>
                  {sensitiveNotice.suggestions && sensitiveNotice.suggestions.length > 0 && (
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-ink/70 text-xs">Try also:</span>
                      {sensitiveNotice.suggestions.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => {
                            setSearchQuery(s);
                            setActiveSearchQuery(s);
                            setSelectedIds(new Set());
                            setNextBookmark(null);
                            setSensitiveNotice(null);
                            fetchFeed(false, s);
                          }}
                          className="px-2.5 py-1 rounded-control bg-surface border border-line text-white font-medium text-xs transition-all cursor-pointer hover:border-white"
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Pinterest Masonry Gallery */}
              <div className="columns-2 sm:columns-3 md:columns-4 lg:columns-5 gap-4 [column-fill:_balance]">
                {displayedPins.map((pin) => {
                  const isSelected = selectedIds.has(pin.id);
                  const hasDimensions = pin.width > 0 && pin.height > 0;
                  const aspectRatio = hasDimensions ? `${pin.width} / ${pin.height}` : undefined;

                  return (
                    <div key={pin.id} className="break-inside-avoid mb-4">
                      {/* Plain CSS hover/press (no per-pin framer-motion listeners): 100 pins stay smooth on weak GPUs. */}
                      <div
                        onClick={() => toggleSelect(pin)}
                        className={`group relative rounded-control overflow-hidden bg-inset border transition-[border-color,transform] duration-150 hover:scale-[1.02] active:scale-[0.98] cursor-pointer select-none ${
                          isSelected
                            ? 'border-[#E60023] shadow-[4px_4px_0_0_#E60023]'
                            : 'border-line hover:border-white'
                        }`}
                      >
                        {/* Image with exact native aspect-ratio */}
                        <div
                          className="w-full relative bg-inset overflow-hidden"
                          style={{
                            aspectRatio,
                            minHeight: hasDimensions ? undefined : '140px',
                          }}
                        >
                          <img
                            src={pin.previewUrl}
                            alt={pin.title || 'Pinterest photo'}
                            loading="lazy"
                            decoding="async"
                            className="w-full h-full object-cover pointer-events-none block"
                          />

                          {/* Top Bar with Checkbox */}
                          <div className="absolute top-2.5 right-2.5 z-10">
                            <div
                              className={`w-6 h-6 rounded-full border border-line flex items-center justify-center transition-all ${
                                isSelected
                                  ? 'bg-[#E60023] text-white scale-110'
                                  : 'bg-black/60 text-transparent group-hover:bg-accent group-hover:text-ink'
                              }`}
                            >
                              <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 20 20">
                                <path
                                  fillRule="evenodd"
                                  d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                                  clipRule="evenodd"
                                />
                              </svg>
                            </div>
                          </div>

                          {/* Resolution Badge on Bottom Left */}
                          {pin.resolution && (
                            <div className="absolute bottom-2.5 left-2.5 z-10 pointer-events-none">
                              <span
                                className={`text-xs font-medium tabular-nums tracking-wider px-2 py-0.5 rounded-control border border-line ${
                                  pin.isHighQuality
                                    ? 'bg-white text-ink'
                                    : pin.isMediumQuality
                                    ? 'bg-accent text-ink'
                                    : 'bg-accent text-ink'
                                }`}
                              >
                                {pin.resolution}
                                {pin.isHighQuality && ' HD'}
                                {pin.isLowQuality && ' Low'}
                              </span>
                            </div>
                          )}

                          {/* Selected Overlay Dim */}
                          {isSelected && (
                            <div className="absolute inset-0 bg-[#E60023]/10 pointer-events-none" />
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Modal Sticky Footer */}
        {isPinterestConnected && (
          <div className="px-6 py-4 border-t border-line bg-inset flex items-center justify-between gap-4">
            <div className="text-xs text-muted">
              {downloading ? (
                <div className="flex items-center gap-2 text-white font-medium">
                  <div className="w-3.5 h-3.5 border-2 border-inset border-t-accent rounded-full animate-spin" />
                  <span>
                    Downloading original photo {downloadProgress.current} of {downloadProgress.total}...
                  </span>
                </div>
              ) : (
                <div className="space-y-0.5">
                  <div>
                    {selectedIds.size === 0
                      ? 'Click any photo to select it'
                      : `${selectedIds.size} photo${selectedIds.size !== 1 ? 's' : ''} selected for import`}
                  </div>
                  <div className="text-xs text-muted/70">
                    Images on Pinterest may be subject to third-party copyright. Ensure you have rights before publishing.
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onClose}
                disabled={downloading}
                className="px-5 py-2.5 rounded-control bg-surface border border-line text-white font-medium text-sm transition-all cursor-pointer disabled:opacity-50 hover:border-white"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleImport}
                disabled={selectedIds.size === 0 || downloading}
                className="px-6 py-2.5 rounded-control bg-[#E60023] border border-line text-white font-medium text-sm transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-2 hover:border-white"
              >
                <span>
                  {downloading
                    ? 'Importing...'
                    : `Add Selected (${selectedIds.size})`}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
