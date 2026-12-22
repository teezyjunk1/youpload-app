#!/usr/bin/env node
/**
 * Downloads the FFmpeg binaries the app renders with into vendor/ffmpeg/<platform>-<arch>
 * and checks each one against its SHA-256.
 *
 *   npm run ffmpeg             the binary for this computer
 *   npm run ffmpeg -- darwin   everything a macOS build needs
 *   npm run ffmpeg -- win32    everything a Windows build needs
 *
 * Only builds under the GPL belong here: one made with --enable-nonfree must not be shared.
 */
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STATIC = 'https://github.com/eugeneware/ffmpeg-static/releases/download/b6.1.1';
const BUILDS = {
  'darwin-arm64': {
    version: '9.0',
    from: 'https://pypi.org/project/imageio-ffmpeg/0.8.2/',
    url: 'https://files.pythonhosted.org/packages/dc/4d/6dd3d55215c69761ffcdd5042ac761cc8b70f2777f363e0e7850336523d0/imageio_ffmpeg-0.8.2-py3-none-macosx_12_0_arm64.whl',
    // A Python package is a zip archive, and tar on macOS opens those.
    member: 'imageio_ffmpeg/binaries/ffmpeg-macos-aarch64-v9.0',
    sha256: '591260c945d0eef150e3bf82b0ef988bd36a9cecc18ff05d6679617159f0a95e',
  },
  'darwin-x64': {
    version: '6.0',
    from: 'https://github.com/eugeneware/ffmpeg-static/releases/tag/b6.1.1',
    url: `${STATIC}/ffmpeg-darwin-x64.gz`,
    sha256: 'ebdddc936f61e14049a2d4b549a412b8a40deeff6540e58a9f2a2da9e6b18894',
  },
  'win32-x64': {
    version: '6.0',
    from: 'https://github.com/eugeneware/ffmpeg-static/releases/tag/b6.1.1',
    url: `${STATIC}/ffmpeg-win32-x64.gz`,
    sha256: '04e1307997530f9cf2fe35cba2ca7e8875ca91da02f89d6c7243df819c94ad00',
  },
};

const wanted = process.argv[2]
  ? Object.keys(BUILDS).filter((target) => target.startsWith(`${process.argv[2]}-`))
  : Object.keys(BUILDS).filter((target) => target === `${process.platform}-${process.arch}`);
if (wanted.length === 0) {
  console.error(`No FFmpeg build for ${process.argv[2] || `${process.platform}-${process.arch}`}. Known: ${Object.keys(BUILDS).join(', ')}`);
  process.exit(1);
}

const sha256 = (data) => crypto.createHash('sha256').update(data).digest('hex');

async function download({ url, member }) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  const archive = Buffer.from(await res.arrayBuffer());
  if (!member) return zlib.gunzipSync(archive);
  const dir = fs.mkdtempSync(path.join(ROOT, 'vendor', 'download-'));
  try {
    const file = path.join(dir, 'archive.zip');
    fs.writeFileSync(file, archive);
    return execFileSync('tar', ['-xOf', file, member], { maxBuffer: 200_000_000 });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

for (const target of wanted) {
  const build = BUILDS[target];
  const dir = path.join(ROOT, 'vendor', 'ffmpeg', target);
  const binary = path.join(dir, target.startsWith('win32') ? 'ffmpeg.exe' : 'ffmpeg');
  fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(binary) || sha256(fs.readFileSync(binary)) !== build.sha256) {
    console.log(`[ffmpeg] Downloading ${target}`);
    const data = await download(build);
    if (sha256(data) !== build.sha256) throw new Error(`The FFmpeg for ${target} is not the expected file`);
    fs.writeFileSync(`${binary}.part`, data, { mode: 0o755 });
    fs.renameSync(`${binary}.part`, binary);
  }
  // FFmpeg is GPL software: its license and the way to its source ship next to it.
  fs.copyFileSync(path.join(ROOT, 'LICENSE'), path.join(dir, 'LICENSE'));
  fs.writeFileSync(
    path.join(dir, 'SOURCE.txt'),
    `This is an unmodified build of FFmpeg ${build.version} (https://ffmpeg.org), a separate program that Youpload runs.
It is licensed under the GNU General Public License, see LICENSE.

Source code: https://ffmpeg.org/releases/ffmpeg-${build.version}.tar.xz
This build comes from: ${build.from}
To see the libraries and options in it, run it with -version.
`,
  );
}
console.log(`[ffmpeg] Ready: ${wanted.join(', ')}`);
