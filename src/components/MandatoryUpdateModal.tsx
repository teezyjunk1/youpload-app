import React, { useEffect, useState } from 'react';
import { checkForUpdatesShared, onBootDone } from '../utils/updateCheck';
import { motion, AnimatePresence } from 'framer-motion';

interface UpdateInfo {
  currentVersion: string;
  version: string;
  releaseNotes?: string;
  releaseDate?: string;
  downloadUrl?: string;
}

interface ProgressInfo {
  percent: number;
  transferred: number;
  total: number;
  bytesPerSecond: number;
}

export function MandatoryUpdateModal() {
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [progress, setProgress] = useState<ProgressInfo | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isDownloaded, setIsDownloaded] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [installing, setInstalling] = useState(false);
  const [bootDone, setBootDone] = useState(false);

  useEffect(() => onBootDone(() => setBootDone(true)), []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.electronAPI) return;

    const unsubAvailable = window.electronAPI.onUpdateAvailable?.((data) => {
      setUpdateInfo(data);
      setErrorMessage(null);
    });

    const unsubProgress = window.electronAPI.onUpdateProgress?.((data) => {
      setIsDownloading(true);
      setProgress(data);
    });

    const unsubDownloaded = window.electronAPI.onUpdateDownloaded?.((data) => {
      setIsDownloading(false);
      setIsDownloaded(true);
      setProgress(null);
      if (data?.version) {
        setUpdateInfo((prev) => prev ? { ...prev, version: data.version } : prev);
      }
    });

    const unsubError = window.electronAPI.onUpdateError?.((data) => {
      setIsDownloading(false);
      setErrorMessage(data.message || 'Failed to download update');
    });

    // Immediately trigger an update check on startup without waiting
    void checkForUpdatesShared();

    return () => {
      unsubAvailable?.();
      unsubProgress?.();
      unsubDownloaded?.();
      unsubError?.();
    };
  }, []);

  if (!updateInfo || !bootDone) return null;

  const handleStartDownload = async () => {
    setErrorMessage(null);
    setIsDownloading(true);
    try {
      if (window.electronAPI?.startDownloadUpdate) {
        await window.electronAPI.startDownloadUpdate();
      } else if (window.electronAPI?.openReleasePage) {
        window.electronAPI.openReleasePage();
      }
    } catch (err: any) {
      setIsDownloading(false);
      setErrorMessage(err?.message || 'Download failed');
    }
  };

  const handleRestart = () => {
    setInstalling(true);
    if (window.electronAPI?.quitAndInstall) {
      window.electronAPI.quitAndInstall();
    }
    // Still here after a while: the app was kept open, so let the user try again.
    window.setTimeout(() => setInstalling(false), 15_000);
  };

  const handleOpenReleaseFallback = () => {
    if (window.electronAPI?.openReleasePage) {
      window.electronAPI.openReleasePage();
    } else if (updateInfo.downloadUrl) {
      window.open(updateInfo.downloadUrl, '_blank');
    }
  };

  const formatBytes = (bytes: number) => {
    if (!bytes || bytes === 0) return '0 MB';
    const mb = bytes / (1024 * 1024);
    return `${mb.toFixed(1)} MB`;
  };

  const formatSpeed = (bytesPerSec: number) => {
    if (!bytesPerSec || bytesPerSec === 0) return '';
    const mb = bytesPerSec / (1024 * 1024);
    return `${mb.toFixed(1)} MB/s`;
  };

  return (
    <AnimatePresence>
      <div 
        className="fixed inset-0 z-[999999] bg-ink/80 flex items-center justify-center p-4 select-none overflow-y-auto"
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.94, y: 16 }}
          transition={{ type: 'spring', damping: 26, stiffness: 320 }}
          className="relative max-w-md w-full bg-surface border border-line rounded-card p-7 sm:p-8 text-center overflow-hidden text-white"
        >
          {/* Header Icon */}
          <div className="w-14 h-14 mx-auto mb-5 rounded-control bg-accent border border-ink flex items-center justify-center text-ink">
            {isDownloaded ? (
              <svg className="w-7 h-7 fill-none stroke-current" viewBox="0 0 24 24" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            ) : isDownloading ? (
              <svg className="w-7 h-7 fill-none stroke-current animate-spin" viewBox="0 0 24 24" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 12a9 9 0 1 1-6.219-8.56" />
              </svg>
            ) : (
              <svg className="w-7 h-7 fill-none stroke-current" viewBox="0 0 24 24" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
            )}
          </div>

          {/* Title & Version Pills */}
          <h2 className="text-2xl font-medium text-white tracking-tight mb-2 font-heading">
            {isDownloaded ? 'Update ready to install' : 'Update available'}
          </h2>
          <div className="flex items-center justify-center gap-2.5 text-xs font-medium mb-4 tabular-nums">
            <span className="text-white bg-inset px-2.5 py-0.5 rounded-control">
              v{updateInfo.currentVersion}
            </span>
            <svg className="w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M14 5l7 7m0 0l-7 7m7-7H3" />
            </svg>
            <span className="text-ink bg-white px-2.5 py-0.5 rounded-control border border-white">
              v{updateInfo.version}
            </span>
          </div>

          {/* Description */}
          <p className="text-sm text-muted font-normal leading-relaxed mb-6 font-sans">
            {isDownloaded
              ? 'The new version is downloaded. Restart the app to finish.'
              : 'A new version of Youpload is out.'}
          </p>

          {/* Progress Bar */}
          {isDownloading && progress && (
            <div className="bg-inset rounded-control p-4 mb-6 text-left">
              <div className="flex justify-between items-center text-xs font-medium mb-2">
                <span className="text-white">Downloading update</span>
                <span className="text-accent tabular-nums font-medium">{progress.percent}%</span>
              </div>
              <div className="w-full h-3 bg-ink border border-line rounded-full overflow-hidden">
                <div 
                  className="h-full bg-accent transition-all duration-200"
                  style={{ width: `${Math.min(100, Math.max(3, progress.percent))}%` }}
                />
              </div>
              <div className="flex justify-between items-center text-xs text-muted font-medium mt-2 tabular-nums">
                <span>{formatBytes(progress.transferred)} / {formatBytes(progress.total)}</span>
                {progress.bytesPerSecond > 0 && <span>{formatSpeed(progress.bytesPerSecond)}</span>}
              </div>
            </div>
          )}

          {/* Error Message */}
          {errorMessage && (
            <div className="p-3 mb-5 bg-accent border border-ink rounded-control text-xs text-ink font-medium text-left leading-relaxed">
              <span className="font-medium">Error:</span> {errorMessage}
            </div>
          )}

          {/* Action Buttons */}
          <div className="space-y-2.5">
            {isDownloaded ? (
              <button
                type="button"
                onClick={handleRestart}
                disabled={installing}
                className="w-full py-3.5 px-6 rounded-control bg-white hover:bg-accent text-ink border border-white font-medium text-sm transition-all cursor-pointer disabled:opacity-50"
              >
                {installing ? 'Restarting…' : 'Restart and install'}
              </button>
            ) : isDownloading ? (
              <button
                type="button"
                disabled
                className="w-full py-3.5 px-6 rounded-control bg-inset text-muted font-medium text-sm cursor-not-allowed flex items-center justify-center gap-2"
              >
                <span className="w-4 h-4 border-2 border-line border-t-accent rounded-full animate-spin" />
                Downloading ({progress?.percent || 0}%)
              </button>
            ) : errorMessage ? (
              <>
                <button
                  type="button"
                  onClick={handleStartDownload}
                  className="w-full py-3.5 px-6 rounded-control bg-accent hover:bg-accent-hover text-ink border border-ink font-medium text-sm btn-lift transition-all cursor-pointer"
                >
                  Try again
                </button>
                <button
                  type="button"
                  onClick={handleOpenReleaseFallback}
                  className="w-full py-2.5 text-xs font-medium text-muted hover:text-white transition-colors cursor-pointer"
                >
                  Download from GitHub instead
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={handleStartDownload}
                className="w-full py-3.5 px-6 rounded-control bg-accent hover:bg-accent-hover text-ink border border-ink font-medium text-sm btn-lift transition-all cursor-pointer"
              >
                Update now
              </button>
            )}
            {!isDownloading && !installing && (
              <button
                type="button"
                onClick={() => setUpdateInfo(null)}
                className="w-full py-2.5 text-sm font-medium text-muted hover:text-white transition-colors cursor-pointer"
              >
                Not now
              </button>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
