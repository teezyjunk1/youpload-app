import type { SmartTagsConfig, NicknameAtOption, TextCasingOption } from '@youpload/shared/types';

export type { SmartTagsConfig, NicknameAtOption, TextCasingOption };

export interface Template {
  id: string;
  name: string;
  title: string;
  description: string;
  tags: string[];
}

export type Resolution = '1280x720' | '1920x1080';
export type Quality = 4 | 6;
export type AudioQuality = '128k' | '192k';
export type Frequency = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type Visibility = 'private' | 'scheduled' | 'public' | 'unlisted';

export interface PinterestProfile {
  username?: string;
  fullName?: string;
  thumbnail?: string;
}

export interface SettingsState {
  resolution: Resolution;
  frequency: Frequency;
  templates: Template[];
  smartTagsConfig: SmartTagsConfig;
  channelTitle: string | null;
  channelThumbnail: string | null;
  isAuthenticated: boolean;
  isPinterestConnected?: boolean;
  pinterestProfile?: PinterestProfile | null;
  lastUploadDate: string | null;
  scheduledHour: number;
  scheduledMinute: number;
  timezone: string;
  quality: Quality;
  audioQuality: AudioQuality;
  userId: string | null;
  /** Why the latest settings or templates are not saved to disk, or null. */
  settingsSyncError: string | null;
}

export interface SettingsActions {
  setResolution: (resolution: Resolution) => void;
  setFrequency: (frequency: Frequency) => void;
  setUserId: (userId: string | null) => void;
  setPinterestAuth: (isPinterestConnected: boolean, profile?: PinterestProfile | null) => void;
  setAuth: (
    isAuthenticated: boolean,
    channelTitle?: string | null,
    channelThumbnail?: string | null
  ) => void;
  setLastUploadDate: (date: string | null) => void;
  setScheduledHour: (hour: number) => void;
  setScheduledMinute: (minute: number) => void;
  setTimezone: (timezone: string) => void;
  setQuality: (quality: Quality) => void;
  setAudioQuality: (quality: AudioQuality) => void;
  addTemplate: (template: Omit<Template, 'id'>) => void;
  updateTemplate: (id: string, updates: Partial<Omit<Template, 'id'>>) => void;
  deleteTemplate: (id: string) => void;
  setSmartTagsConfig: (config: Partial<SmartTagsConfig>) => void;
}
