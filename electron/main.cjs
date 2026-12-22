const { app, BrowserWindow, ipcMain, dialog, shell, session, Menu, MenuItem, nativeTheme, clipboard } = require('electron');
const path = require('path');
const fs = require('fs');
const { state, isDev, bringAppToFront } = require('./context.cjs');
const { isAppUrl, openExternalSafely } = require('./links.cjs');
const { openAccounts, getAccounts, getStore } = require('./connect.cjs');
const { cleanOldTempRenders, ffmpegPath, videoCacheDir } = require('./render.cjs');
const { initAutoUpdater } = require('./updater.cjs');
const { createServer, listen } = require('./server.cjs');
require('./pinterest.cjs'); // registers its IPC handlers
require('./tags.cjs'); // registers its IPC handlers

// Two instances would share the session, the settings and the render folders.
const isOnlyInstance = app.requestSingleInstanceLock();
if (!isOnlyInstance) app.quit();
app.on('second-instance', () => bringAppToFront());

/** Google's pages follow the system theme, so the tutorial draws them in the same one. */
let systemUsesDarkColors = true;

// Build standard application menu so copy, cut, paste, select-all work across macOS & keyboard shortcuts operate properly
function createApplicationMenu() {
  const isMac = process.platform === 'darwin';

  const template = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: 'about' },
              { type: 'separator' },
              { role: 'services' },
              { type: 'separator' },
              { role: 'hide' },
              { role: 'hideOthers' },
              { role: 'unhide' },
              { type: 'separator' },
              { role: 'quit' },
            ],
          },
        ]
      : []),
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        ...(isMac
          ? [
              { role: 'pasteAndMatchStyle' },
              { role: 'delete' },
              { role: 'selectAll' },
              { type: 'separator' },
              {
                label: 'Speech',
                submenu: [{ role: 'startSpeaking' }, { role: 'stopSpeaking' }],
              },
            ]
          : [
              { role: 'delete' },
              { type: 'separator' },
              { role: 'selectAll' },
            ]),
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
    {
      label: 'Window',
      submenu: [
        { role: 'minimize' },
        { role: 'zoom' },
        ...(isMac
          ? [
              { type: 'separator' },
              { role: 'front' },
              { type: 'separator' },
              { role: 'window' },
            ]
          : [{ role: 'close' }]),
      ],
    },
  ];

  return Menu.buildFromTemplate(template);
}

Menu.setApplicationMenu(createApplicationMenu());

function createWindow() {
  const iconPath = path.join(__dirname, '../public/icon.png');
  if (process.platform === 'darwin' && app.dock) {
    try {
      app.dock.setIcon(iconPath);
    } catch {}
  }

  state.mainWindow = new BrowserWindow({
    width: 1400,
    height: 920,
    minWidth: 1080,
    minHeight: 720,
    title: 'Youpload',
    icon: iconPath,
    backgroundColor: '#000000',
    autoHideMenuBar: true,
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    trafficLightPosition: { x: 18, y: 18 },
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: false,
    },
  });

  if (process.platform !== 'darwin') {
    state.mainWindow.setMenuBarVisibility(false);
    state.mainWindow.autoHideMenuBar = true;
  }

  // Right-click context menu for cut, copy, paste, select all
  state.mainWindow.webContents.on('context-menu', (_event, params) => {
    const { editFlags, isEditable, selectionText, linkURL } = params;
    const contextMenu = new Menu();

    if (isEditable) {
      contextMenu.append(new MenuItem({ role: 'undo', enabled: editFlags.canUndo }));
      contextMenu.append(new MenuItem({ role: 'redo', enabled: editFlags.canRedo }));
      contextMenu.append(new MenuItem({ type: 'separator' }));
      contextMenu.append(new MenuItem({ role: 'cut', enabled: editFlags.canCut }));
      contextMenu.append(new MenuItem({ role: 'copy', enabled: editFlags.canCopy }));
      contextMenu.append(new MenuItem({ role: 'paste', enabled: editFlags.canPaste }));
      contextMenu.append(
        new MenuItem({
          role: 'pasteAndMatchStyle',
          label: 'Paste as Plain Text',
          enabled: editFlags.canPaste,
        })
      );
      contextMenu.append(new MenuItem({ type: 'separator' }));
      contextMenu.append(new MenuItem({ role: 'selectAll', enabled: editFlags.canSelectAll }));
      contextMenu.popup({ window: state.mainWindow });
      return;
    }

    if (selectionText && selectionText.trim().length > 0) {
      contextMenu.append(new MenuItem({ role: 'copy', enabled: editFlags.canCopy }));
      contextMenu.append(new MenuItem({ type: 'separator' }));
      contextMenu.append(new MenuItem({ role: 'selectAll', enabled: editFlags.canSelectAll }));
      if (linkURL) {
        contextMenu.append(new MenuItem({ type: 'separator' }));
        contextMenu.append(
          new MenuItem({
            label: 'Copy Link Address',
            click: () => clipboard.writeText(linkURL),
          })
        );
      }
      contextMenu.popup({ window: state.mainWindow });
      return;
    }

    if (linkURL) {
      contextMenu.append(
        new MenuItem({
          label: 'Copy Link Address',
          click: () => clipboard.writeText(linkURL),
        })
      );
      contextMenu.popup({ window: state.mainWindow });
      return;
    }
  });

  // Block DevTools shortcuts (F12, Cmd+Alt+I, Ctrl+Shift+I, etc.) and browser reloads (Cmd+R, Ctrl+R, F5)
  state.mainWindow.webContents.on('before-input-event', (event, input) => {
    if (
      input.key === 'F12' ||
      input.key === 'F5' ||
      ((input.control || input.meta) && input.key.toLowerCase() === 'r') ||
      ((input.control || input.meta) && input.alt && input.key.toLowerCase() === 'i') ||
      ((input.control || input.meta) && input.shift && input.key.toLowerCase() === 'i') ||
      ((input.control || input.meta) && input.shift && input.key.toLowerCase() === 'c') ||
      ((input.control || input.meta) && input.shift && input.key.toLowerCase() === 'j')
    ) {
      event.preventDefault();
    }
  });

  state.mainWindow.loadURL(isDev ? 'http://127.0.0.1:5173' : `http://127.0.0.1:${state.localPort}`);

  // New windows never open inside the app: http(s) links go to the system
  // browser, anything else (file:, custom schemes, javascript:) is dropped.
  state.mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    openExternalSafely(url);
    return { action: 'deny' };
  });

  // The window may only show the app itself; any other site opens in the browser.
  state.mainWindow.webContents.on('will-navigate', (event, url) => {
    if (isAppUrl(url)) return;
    event.preventDefault();
    openExternalSafely(url);
  });
  state.mainWindow.webContents.on('will-redirect', (event, url) => {
    if (!isAppUrl(url)) event.preventDefault();
  });

  // The page asked not to be closed (`beforeunload`). Without a question here
  // Electron would silently refuse to close or quit.
  state.mainWindow.webContents.on('will-prevent-unload', (event) => {
    const choice = dialog.showMessageBoxSync(state.mainWindow, {
      type: 'question',
      buttons: ['Stay', 'Leave'],
      defaultId: 0,
      cancelId: 0,
      message: 'Your work is not finished',
      detail: 'Videos that are not on YouTube yet will be lost if you leave now.',
    });
    if (choice === 1) event.preventDefault(); // preventDefault means: unload anyway
  });

  // A reloaded page starts without unsaved work and reports again when it has some.
  state.mainWindow.webContents.on('did-navigate', () => { state.rendererBusy = false; });
  state.mainWindow.webContents.on('render-process-gone', () => { state.rendererBusy = false; });

  state.mainWindow.on('closed', () => {
    state.mainWindow = null;
    state.rendererBusy = false;
    if (state.pinterestAuthWindow && !state.pinterestAuthWindow.isDestroyed()) {
      state.pinterestAuthWindow.close();
      state.pinterestAuthWindow = null;
    }
  });
}

// ─── Native Clipboard Handlers ──────────────────────────────────────────────

ipcMain.handle('desktop:clipboard-read-text', () => {
  return clipboard.readText();
});

ipcMain.handle('desktop:clipboard-write-text', (_event, text) => {
  clipboard.writeText(String(text || ''));
  return true;
});

ipcMain.handle('desktop:get-desktop-info', async () => {
  return {
    isDesktop: true,
    platform: process.platform,
    arch: process.arch,
    version: app.getVersion(),
    systemUsesDarkColors,
    hasFfmpeg: Boolean(ffmpegPath && fs.existsSync(ffmpegPath)),
  };
});

ipcMain.handle('desktop:show-in-folder', async (_event, filePath) => {
  shell.showItemInFolder(filePath);
  return true;
});

ipcMain.handle('desktop:select-folder', async () => {
  const result = await dialog.showOpenDialog(state.mainWindow, {
    properties: ['openDirectory', 'createDirectory'],
  });
  if (!result.canceled && result.filePaths.length > 0) {
    return result.filePaths[0];
  }
  return null;
});

ipcMain.handle('desktop:open-external', async (_event, url) => openExternalSafely(url));

// App Lifecycle
app.whenReady().then(async () => {
  if (!isOnlyInstance) return;
  systemUsesDarkColors = nativeTheme.shouldUseDarkColors;
  nativeTheme.themeSource = 'dark'; // dark title bars on Windows and macOS
  cleanOldTempRenders();
  openAccounts();

  // Grant only what the app uses, and only to its own pages. Camera, microphone,
  // geolocation, notifications, MIDI and the rest stay denied.
  const ALLOWED_PERMISSIONS = new Set(['clipboard-read', 'clipboard-sanitized-write', 'fullscreen']);
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
    callback(ALLOWED_PERMISSIONS.has(permission) && isAppUrl(webContents.getURL()));
  });
  session.defaultSession.setPermissionCheckHandler((_webContents, permission, requestingOrigin) => {
    return ALLOWED_PERMISSIONS.has(permission) && isAppUrl(requestingOrigin);
  });

  state.localServer = createServer({
    getPort: () => state.localPort,
    isDev,
    distDir: path.join(__dirname, '../dist'),
    videoCacheDir,
    getAccounts,
    getStore,
    bringAppToFront,
  });
  await listen(state.localServer, state.localPort, (port) => { state.localPort = port; });
  createWindow();
  initAutoUpdater();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
}).catch((err) => {
  console.error('[Youpload] Could not start:', err);
  dialog.showErrorBox('Youpload could not start', String(err?.message || err));
  app.quit();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// Not `before-quit`: the user may still decide to stay, and the window needs the server.
app.on('will-quit', () => {
  if (state.localServer) {
    state.localServer.close();
  }
});
