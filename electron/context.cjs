// Shared state and small helpers used across the main-process modules.
const { app } = require('electron');
const path = require('path');

/** Mutable state shared by the main-process modules. */
const state = {
  mainWindow: null,
  localServer: null,
  localPort: 38521,
  pinterestAuthWindow: null,
  /** The UI renders, uploads or holds unsaved work: no updates or reloads now. */
  rendererBusy: false,
};

const isDev = !app.isPackaged && process.argv.includes('--dev');
const userDataPath = app.getPath('userData');
const pinterestSessionFilePath = path.join(userDataPath, 'pinterest-session.json');

function sendToWindow(channel, payload) {
  if (state.mainWindow && !state.mainWindow.isDestroyed()) state.mainWindow.webContents.send(channel, payload);
}

function bringAppToFront() {
  if (!state.mainWindow) return;
  if (state.mainWindow.isMinimized()) state.mainWindow.restore();
  state.mainWindow.setAlwaysOnTop(true);
  state.mainWindow.show();
  state.mainWindow.focus();
  if (process.platform === 'darwin') app.focus({ steal: true });
  state.mainWindow.setAlwaysOnTop(false);
}

module.exports = { state, isDev, userDataPath, pinterestSessionFilePath, sendToWindow, bringAppToFront };
