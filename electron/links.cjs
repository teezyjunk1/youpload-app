// Which addresses belong to the app itself, and how every other link is opened.
const { shell } = require('electron');
const { state, isDev } = require('./context.cjs');

/** True for the app's own pages (the local server, or Vite in development). */
function isAppUrl(rawUrl) {
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1') return false;
    return url.port === String(state.localPort) || (isDev && url.port === '5173');
  } catch {
    return false;
  }
}

/** Opens http(s) links in the system browser and refuses everything else. */
function openExternalSafely(rawUrl) {
  try {
    const url = new URL(String(rawUrl).trim());
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return false;
    void shell.openExternal(url.toString());
    return true;
  } catch {
    return false;
  }
}

module.exports = { isAppUrl, openExternalSafely };
