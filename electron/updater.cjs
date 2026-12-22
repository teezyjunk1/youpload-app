// App updates from GitHub Releases. The installer must match a manifest signed with our key.
const { app, ipcMain, shell, net } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn, execFileSync } = require('child_process');
const { state, sendToWindow } = require('./context.cjs');
const { assertReleaseFile, downloadFile, readSignedRelease } = require('./update-files.cjs');

const REPO = 'teezyjunk1/youpload-app';
const UPDATE_RELEASE_PAGE = `https://github.com/${REPO}/releases/latest`;
const RELEASE_MANIFEST_URL = `${UPDATE_RELEASE_PAGE}/download/update-manifest.json`;
const PUBLIC_KEY_PEM = `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAEXMRP/Tldo6FYb4NfFw3j+2dlU1S7nYO4ef0CLX07Fo=
-----END PUBLIC KEY-----`;
const CHECK_EVERY_MS = 4 * 60 * 60 * 1000;

// While the user renders, uploads or edits, nothing may cover the window. The
// check is repeated as soon as that work is done.
let updateWaiting = false;
function postponeWhileBusy() {
  if (state.rendererBusy) updateWaiting = true;
  return state.rendererBusy;
}

/** A verified installer: { filePath, fileName, dir, release }. */
let downloadedUpdate = null;
let isDownloadingUpdate = false;

function platformAsset() {
  const fileName = { win32: 'Youpload-Setup.exe', darwin: `Youpload-mac-${process.arch}.dmg` }[process.platform];
  return fileName ? { fileName, url: `${UPDATE_RELEASE_PAGE}/download/${fileName}` } : null;
}

function isNewerVersion(current, latest) {
  const parts = (version) => String(version || '').replace(/^v/, '').split('.').map((n) => parseInt(n, 10) || 0);
  const [c, l] = [parts(current), parts(latest)];
  for (let i = 0; i < 3; i++) {
    if ((l[i] || 0) !== (c[i] || 0)) return (l[i] || 0) > (c[i] || 0);
  }
  return false;
}

/** The newest version comes from where /releases/latest redirects to: no API, no rate limit. */
async function checkForUpdates() {
  const currentVersion = app.getVersion();
  try {
    const res = await fetch(UPDATE_RELEASE_PAGE, { method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(10_000) });
    const latest = /\/tag\/v?(\d+\.\d+\.\d+)$/.exec(res.headers.get('location') || '')?.[1];
    if (!latest || !isNewerVersion(currentVersion, latest)) return { success: true, updateAvailable: false };
    if (!isDownloadingUpdate && !postponeWhileBusy()) {
      sendToWindow('desktop:update-available', { currentVersion, version: latest, downloadUrl: UPDATE_RELEASE_PAGE });
    }
    return { success: true, updateAvailable: true, version: latest };
  } catch (err) {
    console.warn('[updater] Check failed:', err.message);
    return { success: false };
  }
}

async function startInAppDownload() {
  if (isDownloadingUpdate) return { success: false, reason: 'Already downloading' };

  const asset = platformAsset();
  if (!asset) throw new Error(`Unsupported platform for in-app update: ${process.platform}`);

  isDownloadingUpdate = true;
  downloadedUpdate = null;
  // A private folder with a random name: no other program can guess the path.
  const dir = fs.mkdtempSync(path.join(app.getPath('temp'), 'youpload-update-'));
  try {
    const manifestRes = await net.fetch(RELEASE_MANIFEST_URL, {
      headers: { 'User-Agent': 'Youpload-Updater', 'Cache-Control': 'no-cache' },
    });
    if (!manifestRes.ok) throw new Error('The signature of this update could not be loaded');
    const release = readSignedRelease(await manifestRes.json(), PUBLIC_KEY_PEM);
    if (!isNewerVersion(app.getVersion(), release.version)) throw new Error('The signed update is not newer than this version');

    const filePath = path.join(dir, asset.fileName);
    console.log('[updater] Starting in-app download:', asset.url, '->', filePath);
    await downloadFile(asset.url, filePath, (prog) => sendToWindow('desktop:update-progress', prog));
    assertReleaseFile(release, asset.fileName, filePath);

    downloadedUpdate = { filePath, fileName: asset.fileName, dir, release };
    console.log('[updater] Download verified:', filePath);
    sendToWindow('desktop:update-downloaded', { filePath });
    return { success: true, filePath };
  } catch (err) {
    fs.rmSync(dir, { recursive: true, force: true });
    console.error('[updater] Download error:', err);
    sendToWindow('desktop:update-error', { message: err.message || 'Failed to download update' });
    throw err;
  } finally {
    isDownloadingUpdate = false;
  }
}

/**
 * Starts a shell helper that outlives the app. It waits for this process to
 * exit and does nothing when the user decided to keep the app open. Values are
 * passed as arguments, never pasted into the script text.
 */
function runAfterExit(script, args) {
  const waitForExit = `
pid="$1"; shift
for _ in $(seq 1 300); do kill -0 "$pid" 2>/dev/null || break; sleep 0.2; done
`;
  spawn('/bin/bash', ['-c', waitForExit + script, 'youpload-update', String(process.pid), ...args], {
    detached: true,
    stdio: 'ignore',
  }).unref();
}

function executeInstallAndRelaunch() {
  const update = downloadedUpdate;
  console.log('[updater] Executing install and relaunch. Downloaded path:', update?.filePath);

  try {
    if (!update) throw new Error('No verified update has been downloaded');
    // The file sat on disk since the download: make sure it is still the same one.
    assertReleaseFile(update.release, update.fileName, update.filePath);
  } catch (err) {
    console.error('[updater] Not installing:', err.message);
    downloadedUpdate = null;
    shell.openExternal(UPDATE_RELEASE_PAGE);
    return;
  }

  if (process.platform === 'win32') {
    // Start the installer only once the app really quits: it closes running copies.
    if (!update.scheduled) {
      update.scheduled = true;
      app.once('will-quit', () => {
        spawn(update.filePath, ['--updated', '/S', '--force-run'], { detached: true, stdio: 'ignore' }).unref();
      });
    }
    app.quit();
    return;
  }

  if (process.platform === 'darwin') {
    const mountDir = path.join(update.dir, 'volume');
    fs.mkdirSync(mountDir, { recursive: true });
    try {
      execFileSync('hdiutil', ['attach', update.filePath, '-mountpoint', mountDir, '-nobrowse', '-quiet']);
      const appName = fs.readdirSync(mountDir).find((name) => name.endsWith('.app'));
      if (!appName) throw new Error('The disk image contains no app');

      let targetApp = '/Applications/Youpload.app';
      const match = process.execPath.match(/(.*\.app)\/Contents\/MacOS\//);
      if (match && match[1] && fs.existsSync(match[1])) targetApp = match[1];

      // Copy first and swap afterwards, so a failed copy never leaves the user without the app.
      runAfterExit(`
source="$1"; target="$2"; volume="$3"; folder="$4"
if ! kill -0 "$pid" 2>/dev/null; then
  rm -rf "$target.new"
  if cp -R "$source" "$target.new"; then
    rm -rf "$target" && mv "$target.new" "$target"
  else
    rm -rf "$target.new"
  fi
  reopen=1
fi
hdiutil detach "$volume" -quiet || hdiutil detach "$volume" -force -quiet
rm -rf "$folder"
[ -n "$reopen" ] && open "$target"
`, [path.join(mountDir, appName), targetApp, mountDir, update.dir]);
    } catch (err) {
      console.error('[updater] Mac auto-replacement error, opening DMG directly:', err);
      spawn('open', [update.filePath], { detached: true, stdio: 'ignore' }).unref();
    }
    app.quit();
    return;
  }

  shell.openExternal(UPDATE_RELEASE_PAGE);
}

function initAutoUpdater() {
  setInterval(checkForUpdates, CHECK_EVERY_MS).unref();
}

ipcMain.on('desktop:set-busy', (event, busy) => {
  if (!state.mainWindow || event.sender !== state.mainWindow.webContents) return;
  state.rendererBusy = busy === true;
  if (state.rendererBusy || !updateWaiting) return;
  updateWaiting = false;
  void checkForUpdates();
});
ipcMain.handle('desktop:check-for-updates', checkForUpdates);
ipcMain.handle('desktop:start-download-update', startInAppDownload);
ipcMain.handle('desktop:quit-and-install', executeInstallAndRelaunch);
ipcMain.handle('desktop:open-release-page', () => { void shell.openExternal(UPDATE_RELEASE_PAGE); });

module.exports = { initAutoUpdater };
