import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const { build } = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

// electron-builder's ${platform} is the computer that builds, not the target:
// with it, the Windows installer made on a Mac carried the Mac FFmpeg.
test('each installer carries the FFmpeg of its own system', () => {
  assert.equal(build.extraResources, undefined);
  assert.deepEqual(build.win.extraResources, [{ from: 'vendor/ffmpeg/win32-${arch}', to: 'ffmpeg' }]);
  assert.deepEqual(build.mac.extraResources, [{ from: 'vendor/ffmpeg/darwin-${arch}', to: 'ffmpeg' }]);
});

// Without a valid signature macOS calls a downloaded arm64 app damaged and offers no way to open it.
test('Mac builds get an ad-hoc signature', () => {
  assert.equal(build.mac.identity, '-');
});

test('the installers carry the licenses of everything inside', () => {
  assert.ok(build.files.includes('LICENSE'));
  assert.ok(build.files.includes('THIRD_PARTY_LICENSES.txt'));
});
