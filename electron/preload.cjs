const { contextBridge, ipcRenderer } = require('electron');

/** Calls back on every message; returns the function that stops it. */
function subscribe(channel, callback) {
  const handler = (_event, data) => callback(data);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

contextBridge.exposeInMainWorld('electronAPI', {
  isDesktop: true,
  platform: process.platform,

  getDesktopInfo: () => ipcRenderer.invoke('desktop:get-desktop-info'),

  // Google key and channels
  keys: () => ipcRenderer.invoke('desktop:keys'),
  addKey: (input) => ipcRenderer.invoke('desktop:add-key', input),
  chooseKeyFile: () => ipcRenderer.invoke('desktop:choose-key-file'),
  removeKey: (keyId) => ipcRenderer.invoke('desktop:remove-key', keyId),
  signIn: (keyId) => ipcRenderer.invoke('desktop:sign-in', keyId),
  cancelSignIn: () => ipcRenderer.invoke('desktop:cancel-sign-in'),
  checkApi: () => ipcRenderer.invoke('desktop:check-api'),
  signInStatus: () => ipcRenderer.invoke('desktop:sign-in-status'),
  onSignInStatus: (callback) => subscribe('desktop:sign-in-status', callback),
  onChannelConnected: (callback) => subscribe('desktop:channel-connected', callback),

  createVideo: (payload) => ipcRenderer.invoke('desktop:create-video', payload),

  cancelVideo: (id) => ipcRenderer.invoke('desktop:cancel-video', id),

  onProgress: (callback) => subscribe('desktop:video-progress', callback),

  saveVideoDialog: (payload) => ipcRenderer.invoke('desktop:save-video-dialog', payload),

  showInFolder: (filePath) => ipcRenderer.invoke('desktop:show-in-folder', filePath),

  selectFolder: () => ipcRenderer.invoke('desktop:select-folder'),

  openExternal: (url) => ipcRenderer.invoke('desktop:open-external', url),

  suggestTags: (query) => ipcRenderer.invoke('desktop:suggest-tags', query),

  // Clipboard
  clipboardReadText: () => ipcRenderer.invoke('desktop:clipboard-read-text'),
  clipboardWriteText: (text) => ipcRenderer.invoke('desktop:clipboard-write-text', text),

  // Pinterest
  pinterestConnect: () => ipcRenderer.invoke('desktop:pinterest-connect'),
  pinterestConnectCookie: (cookieStr) => ipcRenderer.invoke('desktop:pinterest-connect-cookie', cookieStr),
  pinterestOpenBrowser: () => ipcRenderer.invoke('desktop:pinterest-open-browser'),
  pinterestDisconnect: () => ipcRenderer.invoke('desktop:pinterest-disconnect'),
  pinterestGetStatus: () => ipcRenderer.invoke('desktop:pinterest-get-status'),
  pinterestGetFeed: (options) => ipcRenderer.invoke('desktop:pinterest-get-feed', options),
  pinterestDownloadImage: (url) => ipcRenderer.invoke('desktop:pinterest-download-image', url),
  onPinterestStatusChange: (callback) => subscribe('desktop:pinterest-status-change', callback),

  // Auto-updates
  setBusy: (busy) => ipcRenderer.send('desktop:set-busy', Boolean(busy)),
  checkForUpdates: () => ipcRenderer.invoke('desktop:check-for-updates'),
  startDownloadUpdate: () => ipcRenderer.invoke('desktop:start-download-update'),
  quitAndInstall: () => ipcRenderer.invoke('desktop:quit-and-install'),
  openReleasePage: () => ipcRenderer.invoke('desktop:open-release-page'),
  onUpdateAvailable: (callback) => subscribe('desktop:update-available', callback),
  onUpdateProgress: (callback) => subscribe('desktop:update-progress', callback),
  onUpdateDownloaded: (callback) => subscribe('desktop:update-downloaded', callback),
  onUpdateError: (callback) => subscribe('desktop:update-error', callback),
});
