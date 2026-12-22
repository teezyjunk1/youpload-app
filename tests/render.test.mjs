import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const { soundArgs, videoArgs, writtenSeconds } = createRequire(import.meta.url)('../electron/render-args.cjs');
const name = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';
const ffmpeg = fileURLToPath(new URL(`../vendor/ffmpeg/${process.platform}-${process.arch}/${name}`, import.meta.url));
const run = (args) => {
  const { status, stderr } = spawnSync(ffmpeg, args, { encoding: 'utf8' });
  assert.equal(status, 0, stderr);
  return stderr;
};

test('the length of the sound is read from the last progress line', () => {
  assert.equal(writtenSeconds('size=1 time=00:00:05.00 x\rsize=2 time=01:02:03.50 x'), 3723.5);
  assert.equal(writtenSeconds('nothing here'), 0);
});

// A newer FFmpeg once turned a 20 second beat into a 34 second video.
test('a video is as long as its beat', { skip: !fs.existsSync(ffmpeg) && 'run "npm run ffmpeg" first' }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'youpload-render-test-'));
  const file = (n) => path.join(dir, n);
  try {
    run(['-y', '-f', 'lavfi', '-i', 'testsrc=s=400x300:d=1', '-frames:v', '1', file('cover.jpg')]);
    for (const [audio, seconds] of [['beat.mp3', 20], ['beat.wav', 7.4]]) {
      run(['-y', '-f', 'lavfi', '-i', `sine=440:d=${seconds}`, file(audio)]);
      const log = run(soundArgs({ audio: file(audio), bitrate: '192k', output: file('sound.m4a') }));
      run(videoArgs({ image: file('cover.jpg'), sound: file('sound.m4a'), seconds: writtenSeconds(log), width: 1280, height: 720, crf: 23, output: file('video.mp4') }));
      const length = (stream) => writtenSeconds(run(['-i', file('video.mp4'), '-map', stream, '-c', 'copy', '-f', 'matroska', '-y', file('one.mkv')]));
      assert.ok(Math.abs(length('0:a') - seconds) < 0.15, `sound of ${audio}: ${length('0:a')}`);
      const info = spawnSync(ffmpeg, ['-i', file('video.mp4')], { encoding: 'utf8' }).stderr;
      const [, m, s] = info.match(/Duration: 00:(\d\d):([\d.]+)/);
      const total = Number(m) * 60 + Number(s);
      assert.ok(total >= seconds - 0.05 && total <= seconds + 1.1, `${audio} of ${seconds}s became ${total}s`);
      assert.match(info, /1280x720/);
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
