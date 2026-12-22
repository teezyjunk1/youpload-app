// Wires the user's keys and channels to Electron: storage folder, system keychain, browser, IPC.
const { ipcMain, dialog, safeStorage, app, net } = require('electron');
const fs = require('fs');
const { state, userDataPath, sendToWindow } = require('./context.cjs');
const { createStore } = require('./store.cjs');
const { GoogleError, createGoogle } = require('./google.cjs');
const { createAccounts } = require('./accounts.cjs');
const { openExternalSafely } = require('./links.cjs');

const MAX_KEY_FILE_BYTES = 64 * 1024;
const PLAIN = 'plain:';

// Secrets are encrypted with the system keychain. A computer without one still
// works: the file is readable by the current user only.
const vault = {
  encrypt: (text) => (safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(text).toString('base64') : PLAIN + text),
  decrypt: (value) => (value.startsWith(PLAIN) ? value.slice(PLAIN.length) : safeStorage.decryptString(Buffer.from(value, 'base64'))),
};

let accounts = null;
let store = null;

/** Call once the app is ready: the keychain is not available earlier. */
function openAccounts() {
  store = createStore({ dir: userDataPath, vault });
  accounts = createAccounts({
    store,
    google: createGoogle({ fetch: (url, options) => net.fetch(url, options) }),
    openExternal: openExternalSafely,
    redirectUri: () => `http://127.0.0.1:${state.localPort}/oauth/callback`,
    onStatus: (status) => sendToWindow('desktop:sign-in-status', status),
    onConnected: (channel) => sendToWindow('desktop:channel-connected', channel),
  });
}

/** Errors reach the page as data: Electron would strip their code and prefix their text. */
function handle(channel, action) {
  ipcMain.handle(channel, async (_event, ...args) => {
    try {
      return { ok: true, ...(await action(...args)) };
    } catch (err) {
      if (!(err instanceof GoogleError)) console.error(`[${channel}]`, err);
      const known = err instanceof GoogleError ? err : new GoogleError('GOOGLE');
      return { ok: false, code: known.code, message: known.message };
    }
  });
}

ipcMain.handle('desktop:keys', () => accounts.keys());
ipcMain.handle('desktop:sign-in-status', () => accounts.status());
handle('desktop:add-key', (input) => ({ key: accounts.addKey(input) }));
handle('desktop:remove-key', (keyId) => accounts.removeKey(String(keyId)));
handle('desktop:choose-key-file', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog(state.mainWindow, {
    title: 'Choose the key file from Google',
    defaultPath: app.getPath('downloads'),
    properties: ['openFile'],
    filters: [{ name: 'Google key file', extensions: ['json'] }],
  });
  if (canceled || !filePaths[0]) return { cancelled: true };
  if (fs.statSync(filePaths[0]).size > MAX_KEY_FILE_BYTES) throw new GoogleError('KEY_UNREADABLE');
  return { key: accounts.addKey(fs.readFileSync(filePaths[0], 'utf8')) };
});
handle('desktop:sign-in', (keyId) => { accounts.startSignIn(keyId ? String(keyId) : undefined); });
handle('desktop:cancel-sign-in', () => accounts.cancelSignIn());
handle('desktop:check-api', async () => ({ status: await accounts.checkApi() }));

module.exports = {
  openAccounts,
  getAccounts: () => accounts,
  getStore: () => store,
};
