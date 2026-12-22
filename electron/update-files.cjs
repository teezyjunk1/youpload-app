// Downloading and checking update files. No Electron here, so it is unit-tested directly.
const crypto = require('crypto');
const fs = require('fs');
const https = require('https');
const { Transform } = require('stream');
const { pipeline } = require('stream/promises');

const IDLE_TIMEOUT_MS = 45_000;
const MAX_REDIRECTS = 10;
/** Part of the signed text, so nothing else signed with the same key passes for a release of this app. */
const RELEASE_KIND = 'youpload-app-release';

/** Opens an https download, following redirects only to other https addresses. */
function openDownload(url, { get = https.get, idleTimeoutMs = IDLE_TIMEOUT_MS } = {}, redirects = 0) {
  return new Promise((resolve, reject) => {
    if (new URL(url).protocol !== 'https:') {
      reject(new Error('Updates are only downloaded over https'));
      return;
    }
    if (redirects > MAX_REDIRECTS) {
      reject(new Error('Too many redirects while downloading the update'));
      return;
    }
    const req = get(url, { headers: { 'User-Agent': 'Youpload-Updater' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        resolve(openDownload(new URL(res.headers.location, url).href, { get, idleTimeoutMs }, redirects + 1));
        return;
      }
      if (res.statusCode !== 200) {
        res.resume();
        reject(new Error(`Download failed with status ${res.statusCode}`));
        return;
      }
      resolve(res);
    });
    // Counts silence on the socket, also in the middle of the body.
    req.setTimeout(idleTimeoutMs, () => req.destroy(new Error('The download stopped responding')));
    req.on('error', reject);
  });
}

/** Downloads to `destPath`; a dropped, stalled or short download rejects and leaves no file behind. */
async function downloadFile(url, destPath, onProgress = () => {}, options = {}) {
  try {
    const res = await openDownload(url, options);
    const total = parseInt(res.headers['content-length'] || '0', 10) || 0;
    let transferred = 0;
    let lastTime = Date.now();
    let lastTransferred = 0;
    const meter = new Transform({
      transform(chunk, _encoding, done) {
        transferred += chunk.length;
        const now = Date.now();
        if (now - lastTime >= 200) {
          onProgress({
            percent: total > 0 ? Math.round((transferred / total) * 100) : 0,
            transferred,
            total,
            bytesPerSecond: Math.round(((transferred - lastTransferred) / (now - lastTime)) * 1000),
          });
          lastTime = now;
          lastTransferred = transferred;
        }
        done(null, chunk);
      },
    });
    await pipeline(res, meter, fs.createWriteStream(destPath));
    if (total > 0 && transferred !== total) throw new Error('The download is incomplete');
    onProgress({ percent: 100, transferred, total: total || transferred, bytesPerSecond: 0 });
    return destPath;
  } catch (err) {
    fs.rmSync(destPath, { force: true });
    throw err;
  }
}

function sha512File(filePath) {
  const hash = crypto.createHash('sha512');
  const fd = fs.openSync(filePath, 'r');
  try {
    const buffer = Buffer.alloc(1024 * 1024);
    let read;
    while ((read = fs.readSync(fd, buffer, 0, buffer.length, null)) > 0) hash.update(buffer.subarray(0, read));
  } finally {
    fs.closeSync(fd);
  }
  return hash.digest('base64');
}

/**
 * Checks update-manifest.json of a release (written by
 * scripts/sign-release.mjs) and returns its version and file hashes.
 * The signature covers the exact payload text.
 */
function readSignedRelease(manifest, publicKeyPem) {
  const payload = manifest && typeof manifest.payload === 'string' ? manifest.payload : '';
  const signature = manifest && typeof manifest.signature === 'string' ? manifest.signature : '';
  const valid = payload && signature
    && crypto.verify(null, Buffer.from(payload, 'utf8'), publicKeyPem, Buffer.from(signature, 'base64'));
  if (!valid) throw new Error('The update is not signed by Youpload');
  const release = JSON.parse(payload);
  if (release.kind !== RELEASE_KIND || typeof release.version !== 'string' || !Array.isArray(release.files)) {
    throw new Error('The update manifest is not valid');
  }
  return release;
}

/** Throws unless the file is exactly the one listed in the signed release. */
function assertReleaseFile(release, fileName, filePath) {
  const expected = release.files.find((file) => file.name === fileName);
  if (!expected) throw new Error(`The signed release does not contain ${fileName}`);
  if (fs.statSync(filePath).size !== expected.size || sha512File(filePath) !== expected.sha512) {
    throw new Error('The downloaded update does not match the signed release');
  }
}

module.exports = { RELEASE_KIND, assertReleaseFile, downloadFile, readSignedRelease, sha512File };
