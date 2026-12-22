import { describe, it, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { loadTs } from './helpers/load-ts.mjs';

const { uploadToYouTube, YouTubeUploadError } = await loadTs('shared/client/utils/youtubeUploader.ts', {
  stubs: { '@app/utils/youtubeAuth': 'module.exports = { getYouTubeAccessToken: async () => "token" };' },
});
const { fetchYouTubeSchedule } = await loadTs('shared/client/utils/youtubeSchedule.ts');

const SIZE = 1000;
const blob = () => new Blob([new Uint8Array(SIZE)], { type: 'video/mp4' });
const details = { title: 'Beat', description: '', tags: [], visibility: 'public' };
const done = { status: 200, body: '{"id":"vid1"}' };
const has = (bytes) => ({ status: 308, body: '', range: bytes ? `bytes=0-${bytes - 1}` : null });

describe('Resumable YouTube uploads', () => {
  let script, requests, sessions;

  class FakeXhr {
    upload = {};
    headers = {};
    open(_method, url) { this.url = url; }
    setRequestHeader(name, value) { this.headers[name] = value; }
    getResponseHeader() { return this.answer.range ?? null; }
    abort() { this.onabort(); }
    send(body) {
      requests.push({ url: this.url, range: this.headers['Content-Range'] ?? null, size: body?.size ?? 0 });
      const step = script.shift() ?? { status: 0 };
      if (step.stall) return;
      setImmediate(() => {
        this.answer = step;
        if (step.status === 0) return this.onerror();
        this.status = step.status;
        this.responseText = step.body;
        this.onload();
      });
    }
  }

  const finish = async (promise) => {
    let settled = false;
    const watched = promise.finally(() => { settled = true; });
    watched.catch(() => {});
    for (let i = 0; i < 400 && !settled; i++) {
      await new Promise((r) => setImmediate(r));
      mock.timers.tick(1000);
    }
    return watched;
  };

  beforeEach(() => {
    mock.timers.enable({ apis: ['setTimeout'] });
    requests = [];
    sessions = 0;
    globalThis.window = { setTimeout, clearTimeout };
    globalThis.XMLHttpRequest = FakeXhr;
    globalThis.fetch = async () => {
      sessions += 1;
      return new Response('', { headers: { Location: `https://upload/${sessions}` } });
    };
  });
  afterEach(() => { mock.timers.reset(); delete globalThis.window; });

  it('continues from the bytes YouTube already has, even after many drops', async () => {
    script = [];
    for (let i = 1; i <= 9; i++) script.push({ status: 0 }, has(i * 100));
    script.push(done);
    assert.equal(await finish(uploadToYouTube(blob(), details)), 'https://www.youtube.com/watch?v=vid1');
    assert.equal(sessions, 1);
    assert.equal(requests.at(-1).range, 'bytes 900-999/1000');
  });

  it('survives a connection that stays down during the status check', async () => {
    script = [{ status: 0 }, { status: 0 }, { status: 0 }, has(400), done];
    await finish(uploadToYouTube(blob(), details));
    assert.equal(requests.at(-1).range, 'bytes 400-999/1000');
  });

  it('gives up without progress and hands back the session', async () => {
    script = [];
    await assert.rejects(finish(uploadToYouTube(blob(), details)), (err) =>
      err instanceof YouTubeUploadError && err.sessionUrl === 'https://upload/1');
  });

  it('drops a connection only after two silent minutes', async () => {
    script = [{ stall: true }, has(0), done];
    await finish(uploadToYouTube(blob(), details));
    assert.equal(requests.length, 3);
  });

  it('resumes an earlier attempt at its offset', async () => {
    script = [has(250), done];
    await finish(uploadToYouTube(blob(), details, undefined, { sessionUrl: 'https://upload/old' }));
    assert.equal(sessions, 0);
    assert.deepEqual(requests.map((r) => r.range), ['bytes */1000', 'bytes 250-999/1000']);
  });

  it('starts over when the details changed, unless the video already exists', async () => {
    let opened = null;
    script = [has(250), done];
    await finish(uploadToYouTube(blob(), details, undefined, {
      sessionUrl: 'https://upload/old', outdatedSession: { size: 777 }, onSession: (url) => { opened = url; },
    }));
    assert.equal(requests[0].range, 'bytes */777');
    assert.equal(opened, 'https://upload/1');
    assert.equal(requests[1].size, SIZE);

    let kept = false;
    script = [done];
    await finish(uploadToYouTube(blob(), details, undefined, {
      sessionUrl: 'https://upload/old', outdatedSession: { size: 777 }, onAlreadyUploaded: () => { kept = true; },
    }));
    assert.equal(kept, true);
    assert.equal(sessions, 1, 'no second video');
  });
});

describe('Reading the YouTube schedule', () => {
  const answer = (routes) => {
    globalThis.fetch = async (url) => {
      const [, body, status = 200] = routes.find(([part]) => url.includes(part)) ?? [null, {}, 500];
      return new Response(JSON.stringify(body), { status });
    };
  };
  const channel = ['/channels?', { items: [{ contentDetails: { relatedPlaylists: { uploads: 'UU1' } } }] }];

  it('separates scheduled and published videos', async () => {
    const future = new Date(Date.now() + 86_400_000).toISOString();
    answer([channel,
      ['/playlistItems?', { items: [{ contentDetails: { videoId: 'a' } }, { contentDetails: { videoId: 'b' } }] }],
      ['/videos?', { items: [
        { id: 'a', snippet: { title: 'A', publishedAt: '2026-01-01T00:00:00Z' }, status: { publishAt: future, privacyStatus: 'private' } },
        { id: 'b', snippet: { title: 'B', publishedAt: '2026-01-02T00:00:00Z' }, status: { privacyStatus: 'public' } },
      ] }]]);
    const info = await fetchYouTubeSchedule('token', () => {});
    assert.deepEqual([info.scheduledDates, info.latestScheduledDate, info.publishedDates], [[future], future, ['2026-01-02T00:00:00.000Z']]);
  });

  it('fails instead of reporting an empty calendar', async () => {
    let unauthorized = 0;
    const read = () => fetchYouTubeSchedule('token', () => { unauthorized += 1; });
    answer([['/channels?', {}, 401]]);
    await assert.rejects(read());
    assert.equal(unauthorized, 1);
    answer([channel, ['/playlistItems?', {}, 403]]);
    await assert.rejects(read());
    answer([channel, ['/playlistItems?', { items: [{ contentDetails: { videoId: 'a' } }] }], ['/videos?', {}, 500]]);
    await assert.rejects(read());
  });

  it('treats a channel without uploads as empty', async () => {
    answer([channel, ['/playlistItems?', {}, 404]]);
    assert.deepEqual((await fetchYouTubeSchedule('token', () => {})).occupiedDates, []);
  });
});
