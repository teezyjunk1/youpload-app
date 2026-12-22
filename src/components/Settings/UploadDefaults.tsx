import { useSettingsStore } from '../../store/settingsStore';
import { addLog } from '@youpload/shared/client/store/logStore';
import { SelectPill, Segmented, SettingRow, SettingsCard } from '@youpload/shared/client/components/Settings/settingsUi';
import { TimezoneRow, formatUtcOffset, timezoneCityName, timezoneOffsetMinutes } from '@youpload/shared/client/components/Settings/TimezonePicker';

const hours = Array.from({ length: 24 }, (_, i) => i);
const minutes = Array.from({ length: 12 }, (_, i) => i * 5);
const pad = (n: number) => n.toString().padStart(2, '0');

/** Release schedule and video quality for every new batch. */
export function UploadDefaults() {
  const {
    resolution, frequency, channelTitle, scheduledHour, scheduledMinute, timezone, quality, audioQuality,
    setResolution, setFrequency, setScheduledHour, setScheduledMinute, setTimezone, setQuality, setAudioQuality,
  } = useSettingsStore();

  const showMaxQualityWarning = resolution === '1920x1080' && quality === 4 && audioQuality === '192k';
  const logSettingChange = (details: string) => {
    addLog('settings', details, channelTitle || 'Unknown', channelTitle || undefined, 'success');
  };
  const releaseSummary = `New batches go live every ${frequency === 1 ? 'day' : frequency === 7 ? 'week' : `${frequency} days`} at ${pad(scheduledHour)}:${pad(scheduledMinute)} ${timezoneCityName(timezone)} time (${formatUtcOffset(timezoneOffsetMinutes(timezone))}).`;

  return (
    <div>
      <SettingsCard title="Release schedule" description={releaseSummary}>
        <SettingRow label="Release time">
          <div className="flex items-center gap-1.5">
            <SelectPill
              label="Hour"
              value={scheduledHour}
              onChange={(v) => {
                const value = Number(v);
                setScheduledHour(value);
                logSettingChange(`Scheduled hour changed to ${value}`);
              }}
            >
              {hours.map((h) => (
                <option key={h} value={h}>
                  {pad(h)}
                </option>
              ))}
            </SelectPill>
            <span className="text-white font-medium">:</span>
            <SelectPill
              label="Minute"
              value={scheduledMinute}
              onChange={(v) => {
                const value = Number(v);
                setScheduledMinute(value);
                logSettingChange(`Scheduled minute changed to ${value}`);
              }}
            >
              {minutes.map((m) => (
                <option key={m} value={m}>
                  {pad(m)}
                </option>
              ))}
            </SelectPill>
          </div>
        </SettingRow>
        <SettingRow label="How often">
          <SelectPill
            label="How often"
            value={frequency}
            onChange={(v) => {
              const f = Number(v) as typeof frequency;
              setFrequency(f);
              logSettingChange(`Upload frequency changed to every ${f} day${f > 1 ? 's' : ''}`);
            }}
          >
            {([1, 2, 3, 4, 5, 6, 7] as const).map((f) => (
              <option key={f} value={f}>
                {f === 1 ? 'Every day' : f === 7 ? 'Every week' : `Every ${f} days`}
              </option>
            ))}
          </SelectPill>
        </SettingRow>
        <TimezoneRow
          value={timezone}
          onChange={(tz) => {
            setTimezone(tz);
            logSettingChange(`Timezone changed to ${tz}`);
          }}
        />
      </SettingsCard>

      <SettingsCard title="Video quality" description="Videos render on your device, so higher settings take longer.">
        <SettingRow label="Resolution">
          <Segmented
            label="Resolution"
            value={resolution}
            onChange={(r) => {
              setResolution(r);
              logSettingChange(`Resolution changed to ${r}`);
            }}
            options={[
              { value: '1280x720', label: '720p HD' },
              { value: '1920x1080', label: '1080p Full HD' },
            ]}
          />
        </SettingRow>
        <SettingRow label="Picture">
          <Segmented
            label="Video quality"
            value={quality}
            onChange={(q) => {
              setQuality(q);
              logSettingChange(`Video quality changed to ${q}`);
            }}
            options={[
              { value: 6, label: 'Standard' },
              { value: 4, label: 'High' },
            ]}
          />
        </SettingRow>
        <SettingRow label="Sound">
          <Segmented
            label="Audio quality"
            value={audioQuality}
            onChange={(a) => {
              setAudioQuality(a);
              logSettingChange(`Audio quality changed to ${a}`);
            }}
            options={[
              { value: '128k', label: '128 kbps' },
              { value: '192k', label: '192 kbps' },
            ]}
          />
        </SettingRow>
        {showMaxQualityWarning && (
          <p className="mt-4 text-sm text-accent">
            Maximum quality makes rendering noticeably slower.
          </p>
        )}
      </SettingsCard>
    </div>
  );
}
