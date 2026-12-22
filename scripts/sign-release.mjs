#!/usr/bin/env node
/**
 * Writes release/update-manifest.json: version, size and SHA-512 of every
 * installer, signed with the Ed25519 key in ~/.youpload-ota-private.pem
 * (or YOUPLOAD_OTA_PRIVATE_KEY).
 *
 * The app installs an update only when the downloaded file matches this
 * manifest, so upload it with every release.
 *
 * Usage, after dist:mac and dist:win:  npm run dist:sign
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RELEASE_DIR = path.join(ROOT, 'release');
const { RELEASE_KIND, sha512File } = createRequire(import.meta.url)('../electron/update-files.cjs');
const { version } = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));

const INSTALLERS = [
  { name: 'Youpload-Setup.exe', updateInfo: 'latest.yml' },
  { name: 'Youpload-mac-arm64.dmg', updateInfo: 'latest-mac.yml' },
  { name: 'Youpload-mac-x64.dmg', updateInfo: 'latest-mac.yml' },
];

function privateKey() {
  if (process.env.YOUPLOAD_OTA_PRIVATE_KEY) return process.env.YOUPLOAD_OTA_PRIVATE_KEY.replace(/\\n/g, '\n');
  const file = path.join(os.homedir(), '.youpload-ota-private.pem');
  if (!fs.existsSync(file)) throw new Error(`Private key not found at ${file}. Set YOUPLOAD_OTA_PRIVATE_KEY or create it.`);
  return fs.readFileSync(file, 'utf8');
}

const files = INSTALLERS.map(({ name, updateInfo }) => {
  const filePath = path.join(RELEASE_DIR, name);
  if (!fs.existsSync(filePath)) throw new Error(`release/${name} is missing. Build it first.`);
  const sha512 = sha512File(filePath);
  // electron-builder wrote the version and hash of what it just built: refuse leftovers of another build.
  const info = fs.readFileSync(path.join(RELEASE_DIR, updateInfo), 'utf8');
  if (!info.includes(`version: ${version}\n`) || !info.includes(sha512)) {
    throw new Error(`${name} does not belong to the ${version} build described in ${updateInfo}. Rebuild it.`);
  }
  return { name, size: fs.statSync(filePath).size, sha512 };
});

const payload = JSON.stringify({ kind: RELEASE_KIND, version, files });
const signature = crypto.sign(null, Buffer.from(payload, 'utf8'), privateKey()).toString('base64');
fs.writeFileSync(path.join(RELEASE_DIR, 'update-manifest.json'), `${JSON.stringify({ payload, signature }, null, 2)}\n`);
console.log(`[sign] Signed ${files.map((file) => file.name).join(', ')} for v${version}`);
