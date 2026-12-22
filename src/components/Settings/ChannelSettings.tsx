import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@youpload/shared/client/components/ui/Button';
import { Modal } from '@youpload/shared/client/components/ui/Modal';
import { ChannelAvatar } from '@youpload/shared/client/components/ChannelAvatar';
import { SettingsCard } from '@youpload/shared/client/components/Settings/settingsUi';
import { useAccountStore, type SessionChannel } from '@youpload/shared/client/store/accountStore';
import { addLog } from '@youpload/shared/client/store/logStore';
import { openExternalLink } from '@youpload/shared/client/components/Menu/releaseFormat';
import { cloudPage } from '../../utils/googleCloud';
import { disconnectChannel, switchChannel } from '../../utils/youtubeAuth';
import type { GoogleKey } from '../../vite-env';
import { PinterestCard } from './PinterestCard';

const ROW = 'flex items-center gap-4 py-4 first:pt-0 last:pb-0';

function keyLabel(key: GoogleKey) {
  return key.projectId || `Project ${key.projectNumber}`;
}

function keyHint(key: GoogleKey) {
  return key.channels.length ? `Used by ${key.channels.join(', ')}` : 'Not used yet';
}

/** The connected channels, the Google keys they use, and Pinterest. */
export function ChannelSettings() {
  const navigate = useNavigate();
  const channels = useAccountStore((s) => s.channels);
  const activeChannelId = useAccountStore((s) => s.activeChannelId);
  const [keys, setKeys] = useState<GoogleKey[]>([]);
  const [leaving, setLeaving] = useState<SessionChannel | null>(null);
  const [removing, setRemoving] = useState<GoogleKey | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadKeys = useCallback(async () => setKeys((await window.electronAPI?.keys()) ?? []), []);
  useEffect(() => void loadKeys(), [loadKeys]);

  const disconnect = async () => {
    if (!leaving) return;
    setBusy(true);
    setError(null);
    try {
      await disconnectChannel(leaving.id);
      addLog('auth', `Channel disconnected: ${leaving.title}`, 'User');
      // Everything on screen may belong to the channel that just left.
      window.location.assign('/');
    } catch {
      setError('The channel could not be disconnected. Try again.');
      setBusy(false);
    }
  };

  const removeKey = async () => {
    if (!removing) return;
    setBusy(true);
    const result = await window.electronAPI?.removeKey(removing.id);
    setBusy(false);
    if (result && !result.ok) {
      setError(result.message);
      return;
    }
    window.location.reload();
  };

  return (
    <div>
      <SettingsCard title="YouTube channels" description="Each channel has its own templates and release schedule.">
        <ul className="divide-y divide-line-soft">
          {channels.map((channel) => (
            <li key={channel.id} className={ROW}>
              <ChannelAvatar src={channel.thumbnail} name={channel.title} className="w-12 h-12 text-lg" />
              <div className="min-w-0 flex-1">
                <p className="text-base font-medium text-white truncate">{channel.title}</p>
                <p className={`mt-0.5 text-sm ${channel.connected ? 'text-muted' : 'text-danger'}`}>
                  {!channel.connected ? 'Google ended the access' : channel.id === activeChannelId ? 'In use now' : 'Connected'}
                </p>
              </div>
              {!channel.connected ? (
                <Button size="sm" onClick={() => navigate(channel.keyId ? `/connect?key=${encodeURIComponent(channel.keyId)}` : '/connect')}>
                  Sign in again
                </Button>
              ) : channel.id !== activeChannelId && (
                <Button size="sm" variant="quiet" onClick={() => switchChannel(channel.id)}>Use</Button>
              )}
              <Button size="sm" variant="quiet" onClick={() => { setError(null); setLeaving(channel); }}>Disconnect</Button>
            </li>
          ))}
        </ul>
        <Button size="sm" className="mt-6" onClick={() => navigate('/connect')}>Add channel</Button>
      </SettingsCard>

      <SettingsCard title="Google keys" description="Your own keys from Google Cloud, encrypted on this computer.">
        {keys.length === 0 && <p className="text-base text-muted">No keys yet.</p>}
        <ul className="divide-y divide-line-soft">
          {keys.map((key) => (
            <li key={key.id} className={ROW}>
              <div className="min-w-0 flex-1">
                <p className="text-base font-medium text-white truncate">{keyLabel(key)}</p>
                <p className="mt-0.5 text-sm text-muted">{keyHint(key)}</p>
              </div>
              <Button size="sm" variant="quiet" onClick={() => openExternalLink(cloudPage(`/auth/clients?project=${key.projectNumber}`))}>
                Open in Google
              </Button>
              <Button size="sm" variant="quiet" onClick={() => { setError(null); setRemoving(key); }}>Remove</Button>
            </li>
          ))}
        </ul>
      </SettingsCard>

      <PinterestCard />

      <Modal isOpen={Boolean(leaving)} onClose={() => !busy && setLeaving(null)} title={`Disconnect ${leaving?.title ?? ''}?`} size="sm">
        <p className="text-sm text-muted leading-relaxed">
          Youpload loses its access to the channel. Videos on YouTube stay as they are, and the channel’s templates stay on this computer.
        </p>
        {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
        <div className="flex justify-end gap-2 pt-5">
          <Button variant="ghost" disabled={busy} onClick={() => setLeaving(null)}>Keep</Button>
          <Button variant="danger" loading={busy} onClick={disconnect}>Disconnect</Button>
        </div>
      </Modal>

      <Modal isOpen={Boolean(removing)} onClose={() => !busy && setRemoving(null)} title="Remove this key?" size="sm">
        <p className="text-sm text-muted leading-relaxed">
          {removing?.channels.length
            ? `${removing.channels.join(', ')} will need a new sign-in with another key.`
            : 'No channel uses it.'}{' '}
          The key also stays in your Google Cloud project until you delete it there.
        </p>
        {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
        <div className="flex justify-end gap-2 pt-5">
          <Button variant="ghost" disabled={busy} onClick={() => setRemoving(null)}>Keep</Button>
          <Button variant="danger" loading={busy} onClick={removeKey}>Remove</Button>
        </div>
      </Modal>
    </div>
  );
}
