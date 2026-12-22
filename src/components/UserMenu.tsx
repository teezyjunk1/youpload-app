import { useNavigate } from 'react-router-dom';
import { useSettingsStore } from '../store/settingsStore';
import { switchChannel } from '../utils/youtubeAuth';
import { ChannelAvatar, MENU_ITEM } from '@youpload/shared/client/components/ChannelAvatar';
import { StudioAccountMenu } from '@youpload/shared/client/components/StudioAccountMenu';
import { useAccountStore } from '@youpload/shared/client/store/accountStore';

/** The channel in use, the others to switch to, and "Add channel". */
export function UserMenu({ isOpen, onOpenChange }: { isOpen: boolean; onOpenChange: (open: boolean) => void }) {
  const navigate = useNavigate();
  const { channelThumbnail, channelTitle } = useSettingsStore();
  const channels = useAccountStore((s) => s.channels);
  const activeChannelId = useAccountStore((s) => s.activeChannelId);
  const name = channelTitle || 'Your channel';

  const go = (path: string) => {
    onOpenChange(false);
    navigate(path);
  };

  return (
    <StudioAccountMenu isOpen={isOpen} onOpenChange={onOpenChange} name={name} thumbnail={channelThumbnail}>
      {channels.filter((c) => c.id !== activeChannelId).map((c) => (
        <button key={c.id} type="button" onClick={() => { onOpenChange(false); switchChannel(c.id); }} className={MENU_ITEM}>
          <ChannelAvatar src={c.thumbnail} name={c.title} className="w-7 h-7 text-sm" />
          <span className="truncate flex-1">{c.title}</span>
          {!c.connected && <span className="text-sm text-muted">Sign in</span>}
        </button>
      ))}
      <button type="button" onClick={() => go('/connect')} className={MENU_ITEM}>
        <span aria-hidden="true" className="w-7 h-7 rounded-full border border-dashed border-current flex items-center justify-center shrink-0">
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M6 1.5V10.5M1.5 6H10.5" />
          </svg>
        </span>
        Add channel
      </button>
      <div className="mt-1.5 pt-1.5 border-t border-line-soft">
        <button type="button" onClick={() => go('/settings?tab=channels')} className={MENU_ITEM}>
          Manage channels
        </button>
      </div>
    </StudioAccountMenu>
  );
}
