// Native FFmpeg rendering and the rendered-video cache.
const { app, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn } = require('child_process');
const { state } = require('./context.cjs');
const { soundArgs, videoArgs, writtenSeconds } = require('./render-args.cjs');

function isValidBinaryForPlatform(filePath) {
  try {
    if (!fs.existsSync(filePath)) return false;
    const stat = fs.statSync(filePath);
    if (!stat.isFile()) return false;

    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(4);
    fs.readSync(fd, buf, 0, 4, 0);
    fs.closeSync(fd);

    if (process.platform === 'linux') {
      // ELF magic: 0x7F 'E' 'L' 'F'
      return buf[0] === 0x7f && buf[1] === 0x45 && buf[2] === 0x4c && buf[3] === 0x46;
    }
    if (process.platform === 'win32') {
      // DOS MZ header: 'M' 'Z'
      return buf[0] === 0x4d && buf[1] === 0x5a;
    }
    if (process.platform === 'darwin') {
      // Mach-O: 0xCF 0xFA 0xED 0xFE (64-bit) or 0xCA 0xFE 0xBA 0xBE (fat binary)
      return (
        (buf[0] === 0xcf && buf[1] === 0xfa && buf[2] === 0xed && buf[3] === 0xfe) ||
        (buf[0] === 0xca && buf[1] === 0xfe && buf[2] === 0xba && buf[3] === 0xbe)
      );
    }
    return true;
  } catch {
    return false;
  }
}

const ffmpegName = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';
let ffmpegPath = [
  path.join(process.resourcesPath, 'ffmpeg', ffmpegName), // the installed app
  path.join(__dirname, '..', 'vendor', 'ffmpeg', `${process.platform}-${process.arch}`, ffmpegName),
].find(isValidBinaryForPlatform) || null;

// Fallback to system ffmpeg if needed
if (!ffmpegPath) {
  const fallbacks = process.platform === 'win32'
    ? [
        'C:\\ffmpeg\\bin\\ffmpeg.exe',
        'C:\\Program Files\\ffmpeg\\bin\\ffmpeg.exe',
        path.join(os.homedir(), 'AppData', 'Local', 'Microsoft', 'WinGet', 'Links', 'ffmpeg.exe'),
        path.join(os.homedir(), 'AppData', 'Local', 'Programs', 'ffmpeg', 'bin', 'ffmpeg.exe'),
        path.join(os.homedir(), 'scoop', 'shims', 'ffmpeg.exe'),
      ]
    : [
        '/usr/bin/ffmpeg',
        '/usr/local/bin/ffmpeg',
        '/opt/homebrew/bin/ffmpeg',
        '/snap/bin/ffmpeg',
      ];
  for (const fb of fallbacks) {
    if (isValidBinaryForPlatform(fb)) {
      ffmpegPath = fb;
      break;
    }
  }
}

// Check PATH via where.exe / which
if (!ffmpegPath) {
  try {
    const { execSync } = require('child_process');
    const cmd = process.platform === 'win32' ? 'where ffmpeg.exe' : 'which ffmpeg';
    const out = execSync(cmd, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'] });
    const firstLine = out.trim().split(/\r?\n/)[0];
    if (firstLine && isValidBinaryForPlatform(firstLine)) {
      ffmpegPath = firstLine;
    }
  } catch {}
}

if (ffmpegPath && fs.existsSync(ffmpegPath)) {
  try {
    fs.chmodSync(ffmpegPath, 0o755);
  } catch {}
}

console.log('[Youpload] Resolved FFmpeg path:', ffmpegPath);

const activeJobs = new Map();

// Session video cache directory (streaming blobs without IPC OOM)
const videoCacheDir = path.join(app.getPath('temp'), 'youpload-app-video-cache');
try {
  fs.mkdirSync(videoCacheDir, { recursive: true });
} catch {}

// Removes what earlier runs left behind. Runs once this is known to be the only
// instance: another one could be rendering into these folders right now.
function cleanOldTempRenders() {
  try {
    const tmp = os.tmpdir();
    const files = fs.readdirSync(tmp);
    for (const f of files) {
      if (f.startsWith('youpload-app-render-')) {
        const full = path.join(tmp, f);
        try {
          fs.rmSync(full, { recursive: true, force: true });
        } catch {}
      }
    }
  } catch {}

  try {
    if (fs.existsSync(videoCacheDir)) {
      const cached = fs.readdirSync(videoCacheDir);
      for (const f of cached) {
        try {
          fs.rmSync(path.join(videoCacheDir, f), { force: true });
        } catch {}
      }
    }
  } catch {}
}

ipcMain.handle('desktop:cancel-video', async (_event, jobId) => {
  if (jobId) {
    const job = activeJobs.get(jobId);
    if (job) {
      try {
        job.proc.kill('SIGKILL');
      } catch {}
      if (job.tempDir) cleanupTemp(job.tempDir);
      activeJobs.delete(jobId);
      return { cancelled: true };
    }
    return { cancelled: false };
  }

  let anyCancelled = false;
  for (const [id, job] of Array.from(activeJobs.entries())) {
    try {
      job.proc.kill('SIGKILL');
    } catch {}
    if (job.tempDir) cleanupTemp(job.tempDir);
    activeJobs.delete(id);
    anyCancelled = true;
  }
  return { cancelled: anyCancelled };
});

/** Render job ids become file names in the video cache: no separators or dots allowed. */
function isSafeJobId(jobId) {
  return typeof jobId === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(jobId);
}

ipcMain.handle('desktop:create-video', async (event, payload) => {
  if (!ffmpegPath || !fs.existsSync(ffmpegPath)) {
    throw new Error('Native FFmpeg binary not found on this system');
  }

  const {
    jobId = `job-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    imageName = 'image.png',
    imageBuffer,
    audioName = 'audio.mp3',
    audioBuffer,
    width = 1280,
    height = 720,
    quality = 6,
    audioBitrate = '192k',
  } = payload;

  // Everything below ends up in file paths or in the FFmpeg filter graph, so the
  // renderer's values are checked strictly instead of trusted.
  if (!isSafeJobId(jobId)) throw new Error('Invalid render job id');
  const safeInt = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
  if (!safeInt(width, 16, 7680) || !safeInt(height, 16, 4320)) throw new Error('Invalid video size');
  if (typeof audioBitrate !== 'string' || !/^\d{2,3}k$/.test(audioBitrate)) throw new Error('Invalid audio bitrate');
  const safeExt = (name, fallback) => {
    const ext = path.extname(String(name)).slice(1).toLowerCase();
    return /^[a-z0-9]{1,5}$/.test(ext) ? ext : fallback;
  };

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'youpload-app-render-'));
  const imgExt = safeExt(imageName, 'png');
  const audExt = safeExt(audioName, 'mp3');

  const inputImagePath = path.join(tempDir, `input.${imgExt}`);
  const inputAudioPath = path.join(tempDir, `input.${audExt}`);
  const outputVideoPath = path.join(tempDir, 'output.mp4');

  fs.writeFileSync(inputImagePath, Buffer.from(imageBuffer));
  fs.writeFileSync(inputAudioPath, Buffer.from(audioBuffer));

  const runFfmpeg = (args, { progress = false } = {}) => {
    return new Promise((resolve, reject) => {
      const proc = spawn(ffmpegPath, args);
      activeJobs.set(jobId, { proc, tempDir });

      let totalDurationSec = 0;
      const stderrChunks = [];

      proc.stderr.on('data', (chunk) => {
        const text = chunk.toString();
        stderrChunks.push(text);
        if (stderrChunks.length > 50) stderrChunks.shift();

        // Parse Total Duration: "Duration: 00:03:15.20"
        if (!totalDurationSec) {
          const match = text.match(/Duration:\s*(\d{2}):(\d{2}):(\d{2})\.(\d{2})/);
          if (match) {
            const hours = parseInt(match[1], 10);
            const mins = parseInt(match[2], 10);
            const secs = parseInt(match[3], 10);
            totalDurationSec = hours * 3600 + mins * 60 + secs;
          }
        }

        // Parse Current Progress: "time=00:01:23.45"
        const timeMatch = text.match(/time=(\d{2}):(\d{2}):(\d{2})\.(\d{2})/);
        if (progress && timeMatch && totalDurationSec > 0) {
          const curSec = parseInt(timeMatch[1], 10) * 3600 + parseInt(timeMatch[2], 10) * 60 + parseInt(timeMatch[3], 10);
          const progress = Math.min(99, Math.max(1, Math.round((curSec / totalDurationSec) * 100)));
          event.sender.send('desktop:video-progress', { jobId, progress });
        }
      });

      proc.on('error', (err) => {
        activeJobs.delete(jobId);
        reject(err);
      });

      proc.on('close', (code) => {
        activeJobs.delete(jobId);
        if (code === 0) {
          resolve(stderrChunks.join(''));
        } else {
          const fullStderr = stderrChunks.join('');
          console.error(`[Youpload] FFmpeg failed with code ${code}:\n`, fullStderr);
          const lastLines = fullStderr.trim().split('\n').slice(-4).join('; ');
          reject(new Error(`FFmpeg exited with code ${code}: ${lastLines || 'Unknown FFmpeg error'}`));
        }
      });
    });
  };

  try {
    const sound = path.join(tempDir, 'sound.m4a');
    const log = await runFfmpeg(soundArgs({ audio: inputAudioPath, bitrate: audioBitrate, output: sound }));
    const crf = quality === 4 ? 18 : 23;
    await runFfmpeg(videoArgs({ image: inputImagePath, sound, seconds: writtenSeconds(log), width, height, crf, output: outputVideoPath }), { progress: true });
  } catch (err) {
    cleanupTemp(tempDir);
    throw new Error(`FFmpeg render failed: ${err.message}`);
  }

  try {
    const cachedFilePath = path.join(videoCacheDir, `${jobId}.mp4`);
    fs.copyFileSync(outputVideoPath, cachedFilePath);
    const stat = fs.statSync(cachedFilePath);
    event.sender.send('desktop:video-progress', { jobId, progress: 100 });
    cleanupTemp(tempDir);
    return {
      success: true,
      jobId,
      cachedPath: cachedFilePath,
      videoUrl: `/video-cache/${jobId}.mp4`,
      size: stat.size,
    };
  } catch (readErr) {
    cleanupTemp(tempDir);
    throw readErr;
  }
});

function cleanupTemp(dirPath) {
  try {
    fs.rmSync(dirPath, { recursive: true, force: true });
  } catch {}
}

ipcMain.handle('desktop:save-video-dialog', async (_event, { jobId, buffer, defaultName = 'video.mp4' }) => {
  const result = await dialog.showSaveDialog(state.mainWindow, {
    title: 'Save Rendered Video',
    defaultPath: path.join(app.getPath('downloads'), defaultName),
    filters: [{ name: 'MP4 Video', extensions: ['mp4'] }],
  });

  if (!result.canceled && result.filePath) {
    if (isSafeJobId(jobId)) {
      const cached = path.join(videoCacheDir, `${jobId}.mp4`);
      if (fs.existsSync(cached)) {
        fs.copyFileSync(cached, result.filePath);
        return { success: true, filePath: result.filePath };
      }
    }
    if (buffer) {
      fs.writeFileSync(result.filePath, Buffer.from(buffer));
      return { success: true, filePath: result.filePath };
    }
  }
  return { success: false, cancelled: true };
});

module.exports = {
  cleanOldTempRenders,
  ffmpegPath,
  videoCacheDir,
};
