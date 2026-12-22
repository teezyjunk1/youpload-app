import { create } from 'zustand';
import type { SettingsState, SettingsActions } from '../types';
import type { PersistedSettings } from '@youpload/shared/client/utils/userSettingsApi';
import {
  connectSettingsSync,
  loadSettings,
  queueSettingsSave,
  stopSettingsSync,
} from '@youpload/shared/client/store/settingsSync';
import { DEFAULT_SMART_TAGS_CONFIG } from '@youpload/shared/client/utils/smartTags';

const MULTI_USER_KEY = 'upload-user-data';
const CURRENT_USER_KEY = 'upload-current-user';

function readAllUsers(): Record<string, Record<string, unknown>> {
  try {
    const raw = localStorage.getItem(MULTI_USER_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeAllUsers(data: Record<string, Record<string, unknown>>): void {
  try {
    localStorage.setItem(MULTI_USER_KEY, JSON.stringify(data));
  } catch {
    /* ignore */
  }
}

function getCurrentUserId(): string | null {
  try {
    return localStorage.getItem(CURRENT_USER_KEY);
  } catch {
    return null;
  }
}

function setCurrentUserId(id: string | null): void {
  try {
    if (id) {
      localStorage.setItem(CURRENT_USER_KEY, id);
    } else {
      localStorage.removeItem(CURRENT_USER_KEY);
    }
  } catch {
    /* ignore */
  }
}

const defaultTimezone = (() => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return 'UTC';
  }
})();

function toPersistedSettings(state: SettingsState): PersistedSettings {
  return {
    resolution: state.resolution,
    frequency: state.frequency,
    templates: state.templates,
    smartTagsConfig: state.smartTagsConfig,
    channelTitle: state.channelTitle,
    channelThumbnail: state.channelThumbnail,
    lastUploadDate: state.lastUploadDate,
    scheduledHour: state.scheduledHour,
    scheduledMinute: state.scheduledMinute,
    timezone: state.timezone,
    quality: state.quality,
    audioQuality: state.audioQuality,
  };
}

function migrateCollabTags(str: string): string {
  if (!str) return str;
  return str
    .replace(/\{collaborator1\}/gi, '{coprod1}')
    .replace(/\{collaborator2\}/gi, '{coprod2}')
    .replace(/\{collaborator3\}/gi, '{coprod3}')
    .replace(/\{collab1\}/gi, '{coprod1}')
    .replace(/\{collab2\}/gi, '{coprod2}')
    .replace(/\{collab3\}/gi, '{coprod3}');
}

function normalizeSaved(saved: Record<string, unknown> | PersistedSettings): PersistedSettings {
  const quality = (saved.quality === 4 || saved.quality === 6) ? saved.quality : 6;
  const audioQuality = (saved.audioQuality === '128k' || saved.audioQuality === '192k') ? saved.audioQuality : '192k';
  const rawResolution = (saved.resolution === '1920x1080' || saved.resolution === '1280x720') ? saved.resolution : '1920x1080';
  const rawSmartTags = (saved.smartTagsConfig && typeof saved.smartTagsConfig === 'object')
    ? (saved.smartTagsConfig as Partial<SettingsState['smartTagsConfig']>)
    : {};

  const rawTemplates = (saved.templates as SettingsState['templates']) || [];
  const migratedTemplates = rawTemplates.map((t) => ({
    ...t,
    title: migrateCollabTags(t.title),
    description: migrateCollabTags(t.description),
    tags: Array.isArray(t.tags) ? t.tags.map(migrateCollabTags) : [],
  }));

  const smartTagsConfig = {
    ...DEFAULT_SMART_TAGS_CONFIG,
    ...rawSmartTags,
  };
  if (smartTagsConfig.pattern) {
    smartTagsConfig.pattern = migrateCollabTags(smartTagsConfig.pattern);
  }

  return {
    resolution: rawResolution,
    frequency: (saved.frequency as SettingsState['frequency']) || 1,
    templates: migratedTemplates,
    smartTagsConfig,
    channelTitle: (saved.channelTitle as string) || null,
    channelThumbnail: (saved.channelThumbnail as string) || null,
    lastUploadDate: (saved.lastUploadDate as string) || null,
    scheduledHour: (saved.scheduledHour as number) ?? 16,
    scheduledMinute: (saved.scheduledMinute as number) ?? 0,
    timezone: (saved.timezone as string) || defaultTimezone,
    quality,
    audioQuality,
  };
}

function getInitialState() {
  const userId = getCurrentUserId();
  if (userId) {
    const all = readAllUsers();
    const saved = all[userId];
    if (saved) {
      const normalized = normalizeSaved(saved);
      return {
        ...normalized,
        isAuthenticated: false,
        isPinterestConnected: false,
        pinterestProfile: null,
        userId,
        settingsSyncError: null as string | null,
      };
    }
  }

  return {
    resolution: '1920x1080' as const,
    frequency: 1 as const,
    templates: [] as SettingsState['templates'],
    smartTagsConfig: { ...DEFAULT_SMART_TAGS_CONFIG },
    channelTitle: null,
    channelThumbnail: null,
    isAuthenticated: false,
    isPinterestConnected: false,
    pinterestProfile: null,
    lastUploadDate: null,
    scheduledHour: 16,
    scheduledMinute: 0,
    timezone: defaultTimezone,
    quality: 6 as const,
    audioQuality: '192k' as const,
    userId: null,
    settingsSyncError: null as string | null,
  };
}

function cacheSettings(userId: string, settings: PersistedSettings): void {
  const all = readAllUsers();
  all[userId] = settings as unknown as Record<string, unknown>;
  writeAllUsers(all);
}

/** Keeps the change on this device right away and saves it to disk shortly after. */
function syncCurrentUser(state: SettingsState): void {
  if (!state.userId) return;
  cacheSettings(state.userId, toPersistedSettings(state));
  queueSettingsSave(state.userId);
}

export const useSettingsStore = create<SettingsState & SettingsActions>()(
  (set, get) => ({
    ...getInitialState(),

    setResolution: (resolution) => {
      set({ resolution });
      syncCurrentUser(get());
    },
    setFrequency: (frequency) => {
      set({ frequency });
      syncCurrentUser(get());
    },
    setUserId: (userId) => {
      const previous = get().userId;
      if (previous && previous !== userId) stopSettingsSync(previous);
      setCurrentUserId(userId);
      if (userId) {
        const all = readAllUsers();
        const saved = all[userId];
        const savedSettings = saved ? normalizeSaved(saved) : null;
        if (savedSettings) {
          set((state) => ({
            userId,
            ...savedSettings,
            channelTitle: state.channelTitle ?? savedSettings.channelTitle,
            channelThumbnail: state.channelThumbnail ?? savedSettings.channelThumbnail,
          }));
        } else {
          set({
            userId,
            resolution: '1920x1080',
            frequency: 1,
            templates: [],
            smartTagsConfig: { ...DEFAULT_SMART_TAGS_CONFIG },
            lastUploadDate: null,
            scheduledHour: 16,
            scheduledMinute: 0,
            timezone: defaultTimezone,
            quality: 6,
            audioQuality: '192k',
          });
        }
        loadSettings(userId);
        return;
      }
      set({
        userId: null,
        resolution: '1920x1080',
        frequency: 1,
        channelTitle: null,
        channelThumbnail: null,
        templates: [],
        smartTagsConfig: { ...DEFAULT_SMART_TAGS_CONFIG },
        lastUploadDate: null,
        scheduledHour: 16,
        scheduledMinute: 0,
        timezone: defaultTimezone,
        quality: 6,
        audioQuality: '192k',
      });
    },
    setPinterestAuth: (isPinterestConnected, profile = null) => {
      set({ isPinterestConnected, pinterestProfile: profile || null });
    },
    setAuth: (isAuthenticated, channelTitle = null, channelThumbnail = null) => {
      if (!isAuthenticated) {
        set({
          isAuthenticated: false,
          channelTitle: null,
          channelThumbnail: null,
        });
        return;
      }
      if (!channelTitle) {
        set({
          isAuthenticated: true,
          channelTitle: null,
          channelThumbnail: null,
        });
        return;
      }
      set({ isAuthenticated, channelTitle, channelThumbnail });
    },
    setLastUploadDate: (lastUploadDate) => {
      set({ lastUploadDate });
      syncCurrentUser(get());
    },
    setScheduledHour: (scheduledHour) => {
      set({ scheduledHour });
      syncCurrentUser(get());
    },
    setScheduledMinute: (scheduledMinute) => {
      set({ scheduledMinute });
      syncCurrentUser(get());
    },
    setTimezone: (timezone) => {
      set({ timezone });
      syncCurrentUser(get());
    },
    setQuality: (quality) => {
      set({ quality });
      syncCurrentUser(get());
    },
    setAudioQuality: (audioQuality) => {
      set({ audioQuality });
      syncCurrentUser(get());
    },
    addTemplate: (template) => {
      if (!get().userId) return;
      set((state) => ({
        templates: [
          ...state.templates,
          { ...template, id: crypto.randomUUID() },
        ],
      }));
      syncCurrentUser(get());
    },
    updateTemplate: (id, updates) => {
      if (!get().userId) return;
      set((state) => ({
        templates: state.templates.map((t) =>
          t.id === id ? { ...t, ...updates } : t
        ),
      }));
      syncCurrentUser(get());
    },
    deleteTemplate: (id) => {
      if (!get().userId) return;
      set((state) => ({
        templates: state.templates.filter((t) => t.id !== id),
      }));
      syncCurrentUser(get());
    },
    setSmartTagsConfig: (updates) => {
      set((state) => ({
        smartTagsConfig: {
          ...state.smartTagsConfig,
          ...updates,
        },
      }));
      syncCurrentUser(get());
    },
  })
);

connectSettingsSync({
  normalize: normalizeSaved,
  read: (userId) => {
    const state = useSettingsStore.getState();
    return state.userId === userId ? toPersistedSettings(state) : null;
  },
  apply: (userId, settings) => {
    cacheSettings(userId, settings);
    useSettingsStore.setState((state) => ({
      ...settings,
      channelTitle: state.channelTitle ?? settings.channelTitle,
      channelThumbnail: state.channelThumbnail ?? settings.channelThumbnail,
    }));
  },
  status: (settingsSyncError) => useSettingsStore.setState({ settingsSyncError }),
});

if (typeof window !== 'undefined' && window.electronAPI?.pinterestGetStatus) {
  window.electronAPI.pinterestGetStatus().then((res) => {
    if (res?.connected) {
      useSettingsStore.getState().setPinterestAuth(true, res.profile);
    }
  }).catch(() => {});

  window.electronAPI.onPinterestStatusChange?.((data) => {
    useSettingsStore.getState().setPinterestAuth(Boolean(data?.connected), data?.profile || null);
  });
}
