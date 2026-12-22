// Pinterest connection (login window, browser cookie import) and the photo feed.
const { app, BrowserWindow, dialog, ipcMain, shell, session, safeStorage, net } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { state, pinterestSessionFilePath } = require('./context.cjs');

function loadPinterestSession() {
  try {
    if (fs.existsSync(pinterestSessionFilePath)) {
      const data = JSON.parse(fs.readFileSync(pinterestSessionFilePath, 'utf8'));
      if (data && data.cookiesEncrypted) {
        data.cookieMap = JSON.parse(safeStorage.decryptString(Buffer.from(data.cookiesEncrypted, 'base64')));
        delete data.cookiesEncrypted;
      } else if (data && data.cookieMap) {
        savePinterestSession(data); // encrypt a file written by an older version
      }
      return data;
    }
  } catch (err) {
    console.error('[Youpload] Failed to load pinterest session:', err);
  }
  return null;
}

// The cookies open the user's Pinterest account: keep them encrypted with the
// OS keychain and readable by the current user only.
function savePinterestSession(data) {
  try {
    const { cookieMap, ...rest } = data;
    const record = cookieMap && safeStorage.isEncryptionAvailable()
      ? { ...rest, cookiesEncrypted: safeStorage.encryptString(JSON.stringify(cookieMap)).toString('base64') }
      : data;
    fs.writeFileSync(pinterestSessionFilePath, JSON.stringify(record, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.chmodSync(pinterestSessionFilePath, 0o600);
    console.log('[Youpload] Saved Pinterest session for user:', data?.profile?.username || 'User');
  } catch (err) {
    console.error('[Youpload] Failed to save pinterest session:', err);
  }
}

function clearPinterestSession() {
  try {
    if (fs.existsSync(pinterestSessionFilePath)) {
      fs.unlinkSync(pinterestSessionFilePath);
      console.log('[Youpload] Cleared Pinterest session');
    }
  } catch (err) {
    console.error('[Youpload] Failed to clear pinterest session file:', err);
  }
}

// ─── Pinterest Integration Handlers ──────────────────────────────────────────

const CHROME_DESKTOP_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36';

const PINTEREST_AUTH_UA = process.platform === 'win32'
  ? 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0'
  : 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:133.0) Gecko/20100101 Firefox/133.0';

let pinterestCheckInterval = null;

let SQLPromise = null;
function getSql() {
  if (!SQLPromise) {
    try {
      const initSqlJs = require('sql.js/dist/sql-wasm-inline.js');
      SQLPromise = initSqlJs();
    } catch (err) {
      console.error('[Youpload] Failed to load sql.js:', err);
      return Promise.reject(err);
    }
  }
  return SQLPromise;
}

/**
 * Reads the Pinterest cookies of Firefox-based browsers on this computer. Only
 * call this after the user agreed to it in `confirmBrowserCookieAccess`.
 */
async function getBrowserPinterestCookies() {
  const possibleDirs = process.platform === 'win32'
    ? [
        path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'Mozilla', 'Firefox', 'Profiles'),
        path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'zen', 'Profiles'),
        path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'Floorp', 'Profiles'),
        path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'Waterfox', 'Profiles'),
        path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'LibreWolf', 'Profiles'),
      ]
    : process.platform === 'darwin'
    ? [
        path.join(os.homedir(), 'Library', 'Application Support', 'Firefox', 'Profiles'),
        path.join(os.homedir(), 'Library', 'Application Support', 'zen', 'Profiles'),
        path.join(os.homedir(), 'Library', 'Application Support', 'Floorp', 'Profiles'),
        path.join(os.homedir(), 'Library', 'Application Support', 'Waterfox', 'Profiles'),
        path.join(os.homedir(), 'Library', 'Application Support', 'librewolf', 'Profiles'),
      ]
    : [
        // Ubuntu Snap Firefox (standard on Ubuntu 22.04 / 24.04 / 26.04)
        path.join(os.homedir(), 'snap', 'firefox', 'common', '.mozilla', 'firefox'),
        path.join(os.homedir(), 'snap', 'firefox', 'current', '.mozilla', 'firefox'),
        // Flatpak Firefox / Zen
        path.join(os.homedir(), '.var', 'app', 'org.mozilla.firefox', '.mozilla', 'firefox'),
        path.join(os.homedir(), '.var', 'app', 'app.zen_browser.zen', '.zen'),
        // Native Linux browsers (.deb, .tar, Arch, Fedora)
        path.join(os.homedir(), '.mozilla', 'firefox'),
        path.join(os.homedir(), '.zen'),
        path.join(os.homedir(), '.floorp'),
        path.join(os.homedir(), '.waterfox'),
        path.join(os.homedir(), '.librewolf'),
      ];

  let SQL;
  try {
    SQL = await getSql();
  } catch (err) {
    console.error('[Youpload] sql.js not available:', err);
    return null;
  }

  for (const baseDir of possibleDirs) {
    if (!fs.existsSync(baseDir)) continue;
    let profiles = [];
    try {
      profiles = fs.readdirSync(baseDir);
    } catch {
      continue;
    }

    for (const p of profiles) {
      const dbPath = path.join(baseDir, p, 'cookies.sqlite');
      if (!fs.existsSync(dbPath)) continue;

      let db = null;
      try {
        const buf = fs.readFileSync(dbPath);
        db = new SQL.Database(buf);
        const results = db.exec("SELECT name, value FROM moz_cookies WHERE host LIKE '%pinterest%';");
        if (results && results.length > 0 && results[0].values) {
          const cookieMap = {};
          for (const row of results[0].values) {
            cookieMap[String(row[0])] = String(row[1]);
          }

          if (cookieMap['_auth'] === '1' && cookieMap['_pinterest_sess']) {
            const cookieHeader = Object.entries(cookieMap)
              .map(([k, v]) => `${k}=${v}`)
              .join('; ');
            db.close();
            console.log('[Youpload] Found Pinterest cookies in browser profile:', p);
            return {
              cookieHeader,
              csrf: cookieMap['csrftoken'] || '',
              cookieMap,
            };
          }
        }
      } catch (err) {
        console.warn('[Youpload] Warning reading cookies from', dbPath, err.message);
      } finally {
        if (db) {
          try { db.close(); } catch {}
        }
      }
    }
  }
  return null;
}

async function fetchPinterestUserProfile(sessionData) {
  try {
    const fetchFn = typeof fetch === 'function' ? fetch : net.fetch;
    const res = await fetchFn('https://www.pinterest.com/', {
      headers: {
        'cookie': sessionData.cookieHeader,
        'user-agent': CHROME_DESKTOP_UA,
        'referer': 'https://www.pinterest.com/',
        'accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
    });
    if (res.ok) {
      const html = await res.text();
      const pwsMatch = html.match(/<script id="__PWS_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
      if (pwsMatch) {
        const data = JSON.parse(pwsMatch[1]);
        const user = data.context?.user || {};
        if (user.username || user.image_large_url) {
          return {
            username: user.username || 'Pinterest User',
            fullName: user.full_name || user.first_name || '',
            thumbnail: user.image_large_url || user.image_medium_url || user.image_small_url || '',
          };
        }
      }
    }
  } catch (err) {
    console.error('[Youpload] Error fetching Pinterest user profile:', err);
  }
  return { username: 'Pinterest User', fullName: '', thumbnail: '' };
}

async function confirmBrowserCookieAccess() {
  const { response } = await dialog.showMessageBox(state.mainWindow, {
    type: 'question',
    buttons: ['Cancel', 'Allow'],
    defaultId: 0,
    cancelId: 0,
    message: 'Use the Pinterest sign-in from your browser?',
    detail:
      'Youpload will open Pinterest in your browser and read the Pinterest cookies of Firefox-based browsers '
      + '(Firefox, Zen, Floorp, Waterfox, LibreWolf) on this computer, so it can load your feed. '
      + 'Cookies of other sites are not used. Pinterest cookies are stored on this computer only and removed when you disconnect Pinterest.',
  });
  return response === 1;
}

let checkingPinterest = false;
async function checkForLogin({ fromBrowser = false } = {}) {
  if (checkingPinterest) return null;
  checkingPinterest = true;
  try {
    let cookieMap = {};
    let source = 'window';

    // 1. Check cookies in the login window partition
    const pSession = session.fromPartition('persist:pinterest');
    const allCookies = await pSession.cookies.get({});
    for (const c of allCookies) {
      if (c.domain && c.domain.includes('pinterest.com')) {
        cookieMap[c.name] = c.value;
      }
    }

    // 2. The user's own browser, only when they chose that way to connect
    if (fromBrowser && !(cookieMap['_auth'] === '1' && cookieMap['_pinterest_sess'])) {
      const browserSess = await getBrowserPinterestCookies();
      if (browserSess && browserSess.cookieMap) {
        cookieMap = browserSess.cookieMap;
        source = 'browser';
      }
    }

    if (cookieMap['_auth'] === '1' && cookieMap['_pinterest_sess']) {
      const cookieHeader = Object.entries(cookieMap)
        .map(([k, v]) => `${k}=${v}`)
        .join('; ');

      const sessionData = {
        cookieHeader,
        csrf: cookieMap['csrftoken'] || '',
        cookieMap,
      };

      const profile = await fetchPinterestUserProfile(sessionData);

      savePinterestSession({
        connected: true,
        connectedAt: new Date().toISOString(),
        source,
        profile,
        cookieMap,
      });

      if (state.mainWindow && !state.mainWindow.isDestroyed()) {
        state.mainWindow.webContents.send('desktop:pinterest-status-change', {
          connected: true,
          profile,
        });
      }

      if (pinterestCheckInterval) {
        clearInterval(pinterestCheckInterval);
        pinterestCheckInterval = null;
      }

      if (state.pinterestAuthWindow && !state.pinterestAuthWindow.isDestroyed()) {
        state.pinterestAuthWindow.close();
        state.pinterestAuthWindow = null;
      }

      console.log('[Youpload] Pinterest successfully connected for', profile.username);
      return { connected: true, profile };
    }
  } catch (err) {
    console.error('[Youpload] Error checking Pinterest login:', err);
  } finally {
    checkingPinterest = false;
  }
  return { connected: false };
}

function openPinterestLoginWindow() {
  if (state.pinterestAuthWindow && !state.pinterestAuthWindow.isDestroyed()) {
    state.pinterestAuthWindow.show();
    state.pinterestAuthWindow.focus();
    return;
  }

  app.userAgentFallback = PINTEREST_AUTH_UA;

  const pSession = session.fromPartition('persist:pinterest');
  pSession.setUserAgent(PINTEREST_AUTH_UA);

  pSession.webRequest.onBeforeSendHeaders((details, callback) => {
    const headers = { ...details.requestHeaders };
    headers['User-Agent'] = PINTEREST_AUTH_UA;
    for (const key of Object.keys(headers)) {
      if (key.toLowerCase().startsWith('sec-ch-ua')) {
        delete headers[key];
      }
    }
    callback({ cancel: false, requestHeaders: headers });
  });

  state.pinterestAuthWindow = new BrowserWindow({
    width: 560,
    height: 760,
    parent: state.mainWindow && !state.mainWindow.isDestroyed() ? state.mainWindow : null,
    title: 'Pinterest login',
    modal: false,
    show: true,
    resizable: true,
    center: true,
    autoHideMenuBar: true,
    backgroundColor: '#121216',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      session: pSession,
    },
  });

  state.pinterestAuthWindow.removeMenu();

  state.pinterestAuthWindow.webContents.setUserAgent(PINTEREST_AUTH_UA);

  // Allow OAuth popups (e.g. Continue with Google, Facebook) to open cleanly
  state.pinterestAuthWindow.webContents.setWindowOpenHandler(() => {
    return {
      action: 'allow',
      overrideBrowserWindowOptions: {
        width: 520,
        height: 680,
        modal: false,
        resizable: true,
        autoHideMenuBar: true,
        webPreferences: {
          session: pSession,
          nodeIntegration: false,
          contextIsolation: true,
        },
      },
    };
  });

  state.pinterestAuthWindow.webContents.on('did-create-window', (childWindow) => {
    childWindow.webContents.setUserAgent(PINTEREST_AUTH_UA);
    childWindow.webContents.on('did-finish-load', () => checkForLogin());
    childWindow.webContents.on('did-navigate', () => checkForLogin());
  });

  state.pinterestAuthWindow.webContents.on('did-finish-load', () => checkForLogin());
  state.pinterestAuthWindow.webContents.on('did-navigate', () => checkForLogin());
  state.pinterestAuthWindow.webContents.on('did-navigate-in-page', () => checkForLogin());

  if (pinterestCheckInterval) clearInterval(pinterestCheckInterval);
  pinterestCheckInterval = setInterval(() => checkForLogin(), 1500);

  state.pinterestAuthWindow.on('closed', () => {
    state.pinterestAuthWindow = null;
    if (pinterestCheckInterval) {
      clearInterval(pinterestCheckInterval);
      pinterestCheckInterval = null;
    }
    const current = loadPinterestSession();
    if (!current || !current.connected) {
      if (state.mainWindow && !state.mainWindow.isDestroyed()) {
        state.mainWindow.webContents.send('desktop:pinterest-status-change', {
          connected: false,
          profile: null,
          windowClosed: true,
        });
      }
    }
  });

  state.pinterestAuthWindow.loadURL('https://www.pinterest.com/login/');
  state.pinterestAuthWindow.show();
  state.pinterestAuthWindow.focus();
}

ipcMain.handle('desktop:pinterest-open-browser', async () => {
  if (!(await confirmBrowserCookieAccess())) return { success: false, declined: true };
  shell.openExternal('https://www.pinterest.com/login/');
  
  // Start polling browser cookies every 1.5s for 2 minutes to auto-connect
  if (pinterestCheckInterval) clearInterval(pinterestCheckInterval);
  let attempts = 0;
  pinterestCheckInterval = setInterval(async () => {
    attempts++;
    const res = await checkForLogin({ fromBrowser: true });
    if (res && res.connected) {
      if (pinterestCheckInterval) {
        clearInterval(pinterestCheckInterval);
        pinterestCheckInterval = null;
      }
    } else if (attempts > 80) {
      if (pinterestCheckInterval) {
        clearInterval(pinterestCheckInterval);
        pinterestCheckInterval = null;
      }
    }
  }, 1500);

  return { success: true };
});

ipcMain.handle('desktop:pinterest-connect', async () => {
  try {
    const saved = loadPinterestSession();
    if (saved && saved.connected && saved.profile && saved.profile.username !== 'Pinterest User') {
      return { success: true, profile: saved.profile };
    }

    // The login window may still hold a valid Pinterest session
    const existing = await checkForLogin();
    if (existing && existing.connected && existing.profile && existing.profile.username !== 'Pinterest User') {
      return { success: true, profile: existing.profile };
    }

    openPinterestLoginWindow();

    return {
      success: false,
      browserOpened: true,
      message: 'Pinterest login window opened. Please log in.'
    };
  } catch (err) {
    console.error('[Youpload] Pinterest connect error:', err);
    return { success: false, error: err.message || 'Connection failed' };
  }
});

ipcMain.handle('desktop:pinterest-connect-cookie', async (_event, rawCookie) => {
  try {
    if (!rawCookie || typeof rawCookie !== 'string' || !rawCookie.trim()) {
      return { success: false, error: 'Cookie string is empty' };
    }
    const trimmed = rawCookie.trim();
    let cookieMap = {};

    if (trimmed.includes('=')) {
      const pairs = trimmed.split(';');
      for (const p of pairs) {
        const idx = p.indexOf('=');
        if (idx !== -1) {
          const k = p.slice(0, idx).trim();
          const v = p.slice(idx + 1).trim();
          if (k) cookieMap[k] = v;
        }
      }
    } else {
      cookieMap['_pinterest_sess'] = trimmed;
      cookieMap['_auth'] = '1';
    }

    if (!cookieMap['_auth']) cookieMap['_auth'] = '1';

    if (!cookieMap['_pinterest_sess']) {
      return { success: false, error: 'Could not find _pinterest_sess cookie' };
    }

    const cookieHeader = Object.entries(cookieMap)
      .map(([k, v]) => `${k}=${v}`)
      .join('; ');

    const sessionData = {
      cookieHeader,
      csrf: cookieMap['csrftoken'] || '',
      cookieMap,
    };

    const profile = await fetchPinterestUserProfile(sessionData);

    try {
      const pSession = session.fromPartition('persist:pinterest');
      for (const [name, value] of Object.entries(cookieMap)) {
        await pSession.cookies.set({
          url: 'https://www.pinterest.com',
          domain: '.pinterest.com',
          name,
          value,
          path: '/',
          secure: true,
        });
      }
    } catch (e) {
      console.warn('[Youpload] Warning setting partition cookies:', e.message);
    }

    savePinterestSession({
      connected: true,
      connectedAt: new Date().toISOString(),
      profile,
      cookieMap,
    });

    if (state.mainWindow && !state.mainWindow.isDestroyed()) {
      state.mainWindow.webContents.send('desktop:pinterest-status-change', {
        connected: true,
        profile,
      });
    }

    return { success: true, profile };
  } catch (err) {
    console.error('[Youpload] Pinterest cookie connect error:', err);
    return { success: false, error: err.message || 'Failed to authenticate with cookie' };
  }
});

ipcMain.handle('desktop:pinterest-disconnect', async () => {
  if (pinterestCheckInterval) {
    clearInterval(pinterestCheckInterval);
    pinterestCheckInterval = null;
  }
  if (state.pinterestAuthWindow && !state.pinterestAuthWindow.isDestroyed()) {
    state.pinterestAuthWindow.close();
    state.pinterestAuthWindow = null;
  }

  clearPinterestSession();

  try {
    const pSession = session.fromPartition('persist:pinterest');
    await pSession.clearStorageData();
  } catch (err) {
    console.error('[Youpload] Error clearing Pinterest partition storage:', err);
  }

  if (state.mainWindow && !state.mainWindow.isDestroyed()) {
    state.mainWindow.webContents.send('desktop:pinterest-status-change', {
      connected: false,
      profile: null,
    });
  }
  return { success: true };
});

async function getFreshPinterestSessionData(forceCheck = false) {
  let saved = loadPinterestSession();
  let cookieMap = saved?.cookieMap ? { ...saved.cookieMap } : {};

  // Refresh from the browser profile only when the user connected that way
  if (saved?.source === 'browser' && (!cookieMap['_auth'] || !cookieMap['_pinterest_sess'] || forceCheck)) {
    try {
      const browserSess = await getBrowserPinterestCookies();
      if (browserSess && browserSess.cookieMap && browserSess.cookieMap['_auth'] === '1') {
        cookieMap = { ...browserSess.cookieMap };
        if (saved && saved.profile) {
          saved.cookieMap = cookieMap;
          savePinterestSession(saved);
        }
      }
    } catch {}
  }

  // Only take partition cookies if the partition has an active authenticated session
  try {
    const pSession = session.fromPartition('persist:pinterest');
    const allCookies = await pSession.cookies.get({});
    const partitionMap = {};
    for (const c of allCookies) {
      if (c.domain && c.domain.includes('pinterest.com')) {
        partitionMap[c.name] = c.value;
      }
    }
    if (partitionMap['_auth'] === '1' && partitionMap['_pinterest_sess']) {
      cookieMap = { ...cookieMap, ...partitionMap };
    }
  } catch (err) {
    console.warn('[Youpload] Error checking partition cookies:', err);
  }

  if (cookieMap['_auth'] === '1' && cookieMap['_pinterest_sess']) {
    const cookieHeader = Object.entries(cookieMap)
      .map(([k, v]) => `${k}=${v}`)
      .join('; ');
    return {
      cookieHeader,
      csrf: cookieMap['csrftoken'] || '',
      cookieMap,
    };
  }

  return null;
}

ipcMain.handle('desktop:pinterest-get-status', async () => {
  const saved = loadPinterestSession();
  if (saved && saved.connected && saved.profile) {
    // If username is still placeholder, attempt live resolution once
    if (saved.profile.username === 'Pinterest User' && saved.cookieMap) {
      try {
        const cookieHeader = Object.entries(saved.cookieMap)
          .map(([k, v]) => `${k}=${v}`)
          .join('; ');
        const freshProfile = await fetchPinterestUserProfile({ cookieHeader });
        if (freshProfile && freshProfile.username && freshProfile.username !== 'Pinterest User') {
          saved.profile = freshProfile;
          savePinterestSession(saved);
        }
      } catch {}
    }
    return { connected: true, profile: saved.profile };
  }
  return { connected: false, profile: null };
});

ipcMain.handle('desktop:pinterest-get-feed', async (_event, options = {}) => {
  try {
    let sessionData = await getFreshPinterestSessionData(false);

    if (!sessionData) {
      return { error: 'Not authenticated with Pinterest. Please connect in Settings.' };
    }

    const query = options.query ? String(options.query).trim() : '';
    const isSearch = Boolean(query);
    let effectiveQuery = query;
    let fallbackQuery = null;
    let originalQuery = null;
    let isSensitive = false;
    let suggestions = [];

    const defaultLimit = isSearch ? 50 : 100;
    const targetCount = Math.max(1, Math.min(200, Number(options.limit) || defaultLimit));
    let currentBookmark = options.bookmark && options.bookmark !== '-end-' ? String(options.bookmark) : '';
    const allPins = [];
    const seenIds = new Set();
    let maxPages = isSearch ? 8 : 12;
    let nextBookmark = null;
    let retriedWithFreshFeed = false;
    let retriedWithSessionRefresh = false;

    while (allPins.length < targetCount && maxPages > 0) {
      maxPages--;

      let feedUrl;
      let referer;

      if (isSearch) {
        const dataObj = {
          options: {
            query: effectiveQuery,
            scope: 'pins',
            page_size: 25,
            bookmarks: currentBookmark ? [currentBookmark] : [],
          },
          context: {},
        };
        feedUrl =
          'https://www.pinterest.com/resource/BaseSearchResource/get/?source_url=' +
          encodeURIComponent('/search/pins/?q=' + effectiveQuery) +
          '&data=' +
          encodeURIComponent(JSON.stringify(dataObj));
        referer = 'https://www.pinterest.com/search/pins/?q=' + encodeURIComponent(effectiveQuery);
      } else {
        const dataObj = {
          options: {
            bookmarks: currentBookmark ? [currentBookmark] : [],
            field_set_key: 'hf_grid',
          },
          context: {},
        };
        feedUrl =
          'https://www.pinterest.com/resource/UserHomefeedResource/get/?source_url=%2F&data=' +
          encodeURIComponent(JSON.stringify(dataObj));
        referer = 'https://www.pinterest.com/';
      }

      const fetchFn = typeof fetch === 'function' ? fetch : net.fetch;
      const res = await fetchFn(feedUrl, {
        headers: {
          'cookie': sessionData.cookieHeader,
          'user-agent': CHROME_DESKTOP_UA,
          'referer': referer,
          'accept': 'application/json, text/javascript, */*, q=0.01',
          'x-requested-with': 'XMLHttpRequest',
          'x-pinterest-appstate': 'active',
          'x-pinterest-pws-handler': 'www/index.js',
          'x-csrftoken': sessionData.csrf,
        },
      });

      // Capture any updated cookies or rotated csrftoken from response headers
      try {
        const rawSetCookies = typeof res.headers.getSetCookie === 'function'
          ? res.headers.getSetCookie()
          : (res.headers.get('set-cookie') ? [res.headers.get('set-cookie')] : []);
        if (rawSetCookies && rawSetCookies.length > 0) {
          let updated = false;
          for (const sc of rawSetCookies) {
            const firstPart = sc.split(';')[0];
            const eqIdx = firstPart.indexOf('=');
            if (eqIdx !== -1) {
              const name = firstPart.slice(0, eqIdx).trim();
              const val = firstPart.slice(eqIdx + 1).trim();
              if (name && val && sessionData.cookieMap[name] !== val) {
                sessionData.cookieMap[name] = val;
                updated = true;
                if (name === 'csrftoken') {
                  sessionData.csrf = val;
                }
              }
            }
          }
          if (updated) {
            sessionData.cookieHeader = Object.entries(sessionData.cookieMap)
              .map(([k, v]) => `${k}=${v}`)
              .join('; ');
            const saved = loadPinterestSession() || {};
            savePinterestSession({ ...saved, cookieMap: sessionData.cookieMap });
          }
        }
      } catch (cookieErr) {
        console.warn('[Youpload] Error parsing Set-Cookie header:', cookieErr);
      }

      if (!res.ok) {
        // If we already collected some pins, finish gracefully with what we have
        if (allPins.length > 0) {
          break;
        }

        // 1. If 401 or 400 occurred when using a bookmark, the bookmark is invalid or expired (very common on reload).
        // Fallback to top of feed (no bookmark) and continue seamlessly
        if ((res.status === 401 || res.status === 400) && currentBookmark && !retriedWithFreshFeed) {
          console.warn(`[Youpload] Pinterest rejected bookmark with HTTP ${res.status}. Retrying without bookmark...`);
          retriedWithFreshFeed = true;
          currentBookmark = '';
          maxPages = isSearch ? 8 : 12;
          continue;
        }

        // 2. If 401 occurred without a bookmark, try live refreshing the session from partition / browser
        if (res.status === 401 && !retriedWithSessionRefresh) {
          console.warn('[Youpload] Pinterest returned 401. Refreshing active session cookies...');
          retriedWithSessionRefresh = true;
          const freshSession = await getFreshPinterestSessionData(true);
          if (freshSession) {
            sessionData = freshSession;
            maxPages = isSearch ? 8 : 12;
            continue;
          }
        }

        return { error: `Pinterest API error (HTTP ${res.status})` };
      }

      const json = await res.json();
      const rawData = json?.resource_response?.data;
      const items = Array.isArray(rawData) ? rawData : (rawData?.results || []);
      const rawBookmark = json?.resource_response?.bookmark;
      nextBookmark = rawBookmark && rawBookmark !== '-end-' ? rawBookmark : null;

      // Detect sensitive keywords censored by Pinterest (e.g. standalone "opium", substances, etc.)
      if (isSearch && items.length === 0 && !fallbackQuery && (rawData?.nag || rawData?.sensitivity)) {
        console.warn(`[Youpload] Pinterest flagged "${effectiveQuery}" as sensitive. Auto-retrying with "${effectiveQuery} aesthetic"...`);
        isSensitive = true;
        originalQuery = query;
        fallbackQuery = `${query} aesthetic`;
        effectiveQuery = fallbackQuery;
        suggestions = [`${query} style`, `${query} fashion`, `playboi carti`];
        currentBookmark = '';
        maxPages = 8;
        continue;
      }

      if (isSearch && (rawData?.nag || rawData?.sensitivity)) {
        isSensitive = true;
        if (suggestions.length === 0) {
          suggestions = [`${query} aesthetic`, `${query} style`, `${query} fashion`];
        }
      }

      for (const item of items) {
        if (!item || typeof item !== 'object') continue;

        // Exclude videos, animations, and GIFs (FFmpeg in desktop only renders static photos)
        if (
          item.is_video ||
          item.is_animated ||
          Boolean(item.videos) ||
          item.type === 'video' ||
          item.type === 'gif' ||
          item.domain === 'giphy.com' ||
          item.domain === 'tenor.com'
        ) {
          continue;
        }

        const images = item.images;
        if (!images) continue;

        const orig = images.orig || images['736x'] || images['474x'];
        if (!orig || !orig.url) continue;

        const preview = images['474x'] || images['736x'] || orig;

        // Strictly exclude GIF image formats
        const origUrlLower = String(orig.url || '').toLowerCase();
        const previewUrlLower = String(preview.url || '').toLowerCase();
        if (
          origUrlLower.includes('.gif') ||
          previewUrlLower.includes('.gif')
        ) {
          continue;
        }

        const pinId = String(item.id || Math.random().toString(36).slice(2));
        if (seenIds.has(pinId)) continue;
        seenIds.add(pinId);

        const width = orig.width || images['736x']?.width || 0;
        const height = orig.height || images['736x']?.height || 0;

        allPins.push({
          id: pinId,
          title: item.title || item.grid_title || item.auto_alt_text || '',
          origUrl: orig.url,
          previewUrl: preview.url,
          width,
          height,
          resolution: width > 0 && height > 0 ? `${width} × ${height}` : null,
          isHighQuality: height >= 1080 || width >= 1080,
          isMediumQuality: (height >= 720 && height < 1080) || (width >= 720 && width < 1080),
          isLowQuality: height > 0 && height < 720 && width > 0 && width < 720,
        });

        if (allPins.length >= targetCount) {
          break;
        }
      }

      if (!nextBookmark || items.length === 0) {
        break;
      }
      currentBookmark = nextBookmark;
    }

    return {
      success: true,
      pins: allPins.slice(0, targetCount),
      nextBookmark,
      isSensitive,
      fallbackQuery,
      originalQuery,
      suggestions: suggestions.length > 0 ? suggestions : undefined,
    };
  } catch (err) {
    console.error('[Youpload] Error getting Pinterest feed:', err);
    return { error: err.message || 'Failed to fetch Pinterest feed' };
  }
});

ipcMain.handle('desktop:pinterest-download-image', async (_event, url) => {
  try {
    if (!url || typeof url !== 'string') {
      return { success: false, error: 'URL must be a non-empty string' };
    }

    let parsedUrl;
    try {
      parsedUrl = new URL(url);
    } catch {
      return { success: false, error: 'Invalid URL format' };
    }

    // Enforce HTTPS
    if (parsedUrl.protocol !== 'https:') {
      return { success: false, error: 'Only HTTPS URLs are allowed' };
    }

    // Enforce Pinterest CDN hosts
    const hostname = parsedUrl.hostname.toLowerCase();
    const isPinterestCdn = hostname === 'pinimg.com' || hostname.endsWith('.pinimg.com');
    if (!isPinterestCdn) {
      return { success: false, error: 'Access denied: URL host is not an allowed Pinterest CDN domain' };
    }

    // Exclude GIFs
    if (parsedUrl.pathname.toLowerCase().endsWith('.gif') || String(url).toLowerCase().includes('.gif')) {
      return { success: false, error: 'GIFs are not supported. Only static photos can be used.' };
    }

    const MAX_IMAGE_BYTES = 25 * 1024 * 1024; // 25 MB limit

    const res = await net.fetch(url, {
      redirect: 'error',
      headers: {
        'Referer': 'https://www.pinterest.com/',
        'User-Agent': CHROME_DESKTOP_UA,
      },
    });

    if (!res.ok) {
      throw new Error(`Failed to download image (HTTP ${res.status})`);
    }

    const contentLength = Number(res.headers.get('content-length') || 0);
    if (contentLength > MAX_IMAGE_BYTES) {
      return { success: false, error: 'Image exceeds maximum allowed size (25MB)' };
    }

    const contentType = res.headers.get('content-type') || 'image/jpeg';
    if (!contentType.toLowerCase().startsWith('image/') || contentType.toLowerCase().includes('gif')) {
      return { success: false, error: 'Only static image formats are supported' };
    }

    const arrayBuffer = await res.arrayBuffer();
    if (arrayBuffer.byteLength > MAX_IMAGE_BYTES) {
      return { success: false, error: 'Image exceeds maximum allowed size (25MB)' };
    }

    const buffer = Buffer.from(arrayBuffer);

    return {
      success: true,
      base64: buffer.toString('base64'),
      contentType,
    };
  } catch (err) {
    console.error('[Youpload] Error downloading Pinterest image:', err);
    return { success: false, error: err.message || 'Download failed' };
  }
});
