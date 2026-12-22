/// <reference types="vite/client" />

export interface ElectronAPICreateVideoPayload {
  jobId?: string;
  imageName?: string;
  imageBuffer: ArrayBuffer;
  audioName?: string;
  audioBuffer: ArrayBuffer;
  width?: number;
  height?: number;
  quality?: number;
  audioBitrate?: string;
}

export interface ElectronAPICreateVideoResult {
  success: boolean;
  jobId?: string;
  videoUrl?: string;
  cachedPath?: string;
  buffer?: Uint8Array | ArrayBuffer;
  size: number;
}

export interface PinterestProfile {
  username?: string;
  fullName?: string;
  thumbnail?: string;
}

export interface PinterestPin {
  id: string;
  title: string;
  origUrl: string;
  previewUrl: string;
  width: number;
  height: number;
  resolution: string | null;
  isHighQuality: boolean;
  isMediumQuality: boolean;
  isLowQuality: boolean;
}

export interface PinterestFeedResult {
  success?: boolean;
  error?: string;
  pins?: PinterestPin[];
  nextBookmark?: string | null;
  isSensitive?: boolean;
  fallbackQuery?: string | null;
  originalQuery?: string | null;
  suggestions?: string[];
}

/** A Google key (OAuth client) the user added. */
export interface GoogleKey {
  id: string;
  projectId: string | null;
  projectNumber: string | null;
  usable: boolean;
  enableApiUrl: string;
  /** Titles of the channels connected with this key. */
  channels: string[];
}

export type SignInStatus =
  | { phase: 'idle' }
  | { phase: 'waiting' | 'checking'; keyId: string }
  | { phase: 'api-disabled'; keyId: string; code: string; message: string; enableApiUrl: string }
  | { phase: 'error'; keyId?: string; code: string; message: string }
  | { phase: 'done'; keyId: string; channel: import('@youpload/shared/client/store/accountStore').SessionChannel };

type Result<T = unknown> = ({ ok: true } & T) | { ok: false; code: string; message: string };

export interface ElectronAPI {
  isDesktop: boolean;
  platform: string;
  getDesktopInfo: () => Promise<{
    isDesktop: boolean;
    platform: string;
    arch: string;
    version: string;
    /** Google's pages follow the system theme, so the tutorial does too. */
    systemUsesDarkColors: boolean;
    hasFfmpeg: boolean;
  }>;

  // Google keys and sign-in
  keys: () => Promise<GoogleKey[]>;
  addKey: (input: string | { clientId: string; clientSecret: string }) => Promise<Result<{ key: GoogleKey }>>;
  chooseKeyFile: () => Promise<Result<{ key?: GoogleKey; cancelled?: boolean }>>;
  removeKey: (keyId: string) => Promise<Result>;
  signIn: (keyId?: string) => Promise<Result>;
  cancelSignIn: () => Promise<Result>;
  checkApi: () => Promise<Result<{ status: SignInStatus }>>;
  signInStatus: () => Promise<SignInStatus>;
  onSignInStatus: (callback: (status: SignInStatus) => void) => () => void;
  onChannelConnected: (callback: (channel: import('@youpload/shared/client/store/accountStore').SessionChannel) => void) => () => void;

  createVideo: (payload: ElectronAPICreateVideoPayload) => Promise<ElectronAPICreateVideoResult>;
  cancelVideo: (jobId?: string) => Promise<{ cancelled: boolean }>;
  onProgress: (callback: (data: { jobId: string; progress: number }) => void) => () => void;
  saveVideoDialog: (payload: { jobId?: string; buffer?: ArrayBuffer | Uint8Array; defaultName?: string }) => Promise<{
    success: boolean;
    filePath?: string;
    cancelled?: boolean;
  }>;
  showInFolder: (filePath: string) => Promise<boolean>;
  selectFolder: () => Promise<string | null>;
  openExternal: (url: string) => Promise<boolean>;
  suggestTags: (query: string) => Promise<{ success: boolean; tags: string[]; error?: string }>;
  clipboardReadText?: () => Promise<string>;
  clipboardWriteText?: (text: string) => Promise<boolean>;

  // Pinterest API
  pinterestConnect: () => Promise<{ success: boolean; profile?: PinterestProfile; reason?: string; browserOpened?: boolean; message?: string; error?: string }>;
  pinterestConnectCookie: (cookieStr: string) => Promise<{ success: boolean; profile?: PinterestProfile; error?: string }>;
  /** Asks before reading the browser's Pinterest cookies; `declined` when the user said no. */
  pinterestOpenBrowser: () => Promise<{ success: boolean; declined?: boolean }>;
  pinterestDisconnect: () => Promise<{ success: boolean }>;
  pinterestGetStatus: () => Promise<{ connected: boolean; profile?: PinterestProfile | null }>;
  pinterestGetFeed: (options?: { bookmark?: string; limit?: number; query?: string }) => Promise<PinterestFeedResult>;
  pinterestDownloadImage: (url: string) => Promise<{ success: boolean; base64?: string; contentType?: string; error?: string }>;
  onPinterestStatusChange: (callback: (data: { connected: boolean; profile?: PinterestProfile | null }) => void) => () => void;

  // Auto-updates
  /** Tells the app that work is in progress, so updates wait (newer builds). */
  setBusy?: (busy: boolean) => void;
  checkForUpdates: () => Promise<{ success: boolean; updateAvailable?: boolean; version?: string }>;
  startDownloadUpdate: () => Promise<{ success: boolean; filePath?: string; error?: string }>;
  quitAndInstall: () => Promise<void>;
  openReleasePage: () => Promise<void>;
  onUpdateAvailable: (callback: (data: { currentVersion: string; version: string; releaseNotes?: string; releaseDate?: string; mandatory?: boolean; downloadUrl?: string }) => void) => () => void;
  onUpdateProgress: (callback: (data: { percent: number; transferred: number; total: number; bytesPerSecond: number }) => void) => () => void;
  onUpdateDownloaded: (callback: (data: { version: string; releaseNotes?: string }) => void) => () => void;
  onUpdateError: (callback: (data: { message: string }) => void) => () => void;
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}

export {};
