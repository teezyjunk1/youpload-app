import { useEffect, useState } from 'react';
import { PageHeader } from '@youpload/shared/client/components/ui/PageHeader';
import { Button } from '@youpload/shared/client/components/ui/Button';
import { SettingRow, SettingsCard } from '@youpload/shared/client/components/Settings/settingsUi';
import { getRecentLogs } from '@youpload/shared/client/store/logStore';
import { openExternalLink } from '@youpload/shared/client/components/Menu/releaseFormat';

const REPO = 'https://github.com/teezyjunk1/youpload-app';

const LINKS = [
  { label: 'Privacy policy', url: `${REPO}/blob/main/PRIVACY.md` },
  { label: 'YouTube Terms of Service', url: 'https://www.youtube.com/t/terms' },
  { label: 'Google Privacy Policy', url: 'https://policies.google.com/privacy' },
];

/** What happened lately, without e-mail addresses, keys or tokens. */
function buildLog(version: string, system: string) {
  const lines = getRecentLogs(60).map((log) => `${log.timestamp}  ${log.status.padEnd(7)}  ${log.action}: ${log.details}`);
  return [`Youpload ${version} on ${system}`, '', ...lines].join('\n');
}

export function HelpPage() {
  const [app, setApp] = useState({ version: '', system: '' });
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    void window.electronAPI?.getDesktopInfo().then((info) =>
      setApp({ version: info.version, system: `${info.platform === 'darwin' ? 'macOS' : 'Windows'} ${info.arch}` })
    );
  }, []);

  const copyLog = async () => {
    await window.electronAPI?.clipboardWriteText?.(buildLog(app.version, app.system));
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="w-full font-sans">
      <PageHeader title="Help" description={app.version ? `Youpload ${app.version}` : undefined} />

      <div>
        <SettingsCard title="Something is broken" description="Copy the log first, then paste it into the report.">
          <SettingRow label="Log of recent actions" hint="Titles of your videos can be in it. Keys and passwords are not.">
            <Button size="sm" variant="quiet" onClick={copyLog}>{copied ? 'Copied' : 'Copy log'}</Button>
          </SettingRow>
          <SettingRow label="Report on GitHub">
            <Button size="sm" onClick={() => openExternalLink(`${REPO}/issues/new`)}>Open report</Button>
          </SettingRow>
        </SettingsCard>

        <SettingsCard title="Google’s limits" description="They come from Google and apply to your own project.">
          <SettingRow label="100 uploads a day" hint="Counted per Google project. The count starts again at midnight Pacific time." />
          <SettingRow label="YouTube’s own limit" hint="New channels can post fewer videos a day until the phone number is verified.">
            <Button size="sm" variant="quiet" onClick={() => openExternalLink('https://www.youtube.com/verify')}>Verify on YouTube</Button>
          </SettingRow>
        </SettingsCard>

        <SettingsCard title="Your data" description="Files, templates and keys stay on this computer. Videos go straight to YouTube.">
          <SettingRow label="Access you gave to apps" hint="See it or take it back in your Google account.">
            <Button size="sm" variant="quiet" onClick={() => openExternalLink('https://myaccount.google.com/permissions')}>Open Google account</Button>
          </SettingRow>
          <div className="flex flex-wrap gap-x-6 gap-y-2 pt-4">
            {LINKS.map((link) => (
              <button key={link.url} type="button" onClick={() => openExternalLink(link.url)} className="text-sm text-muted underline underline-offset-4 hover:text-white cursor-pointer">
                {link.label}
              </button>
            ))}
          </div>
        </SettingsCard>
      </div>
    </div>
  );
}
