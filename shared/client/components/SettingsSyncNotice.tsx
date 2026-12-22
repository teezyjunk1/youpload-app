import { useSettingsStore } from '@app/store/settingsStore';
import { retrySettingsSync } from '../store/settingsSync';

/** Tells the user when settings or templates could not be saved to disk. */
export function SettingsSyncNotice() {
  const message = useSettingsStore((state) => state.settingsSyncError);
  if (!message) return null;
  return (
    <div
      role="alert"
      className="fixed bottom-4 right-4 z-50 max-w-sm flex items-start gap-3 rounded-card border border-line-soft bg-surface p-4 text-sm text-white shadow-[0_12px_40px_rgba(0,0,0,0.45)]"
    >
      <p className="min-w-0 flex-1 font-normal">{message}</p>
      <button
        type="button"
        onClick={retrySettingsSync}
        className="shrink-0 rounded-control border border-line px-3 py-1 text-sm font-medium hover:border-white cursor-pointer"
      >
        Retry
      </button>
    </div>
  );
}
