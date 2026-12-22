import { describe, it, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { loadTs } from './helpers/load-ts.mjs';

const settings = (extra = {}) => ({
  resolution: '1280x720', frequency: 1, templates: [], smartTagsConfig: { pattern: '{beatname}' }, channelTitle: null,
  channelThumbnail: null, lastUploadDate: null, scheduledHour: 16, scheduledMinute: 0, timezone: 'Europe/Kyiv',
  quality: 6, audioQuality: '192k', subscription: 'pro', ...extra,
});
const t = (id, title = id) => ({ id, name: id, title, description: '', tags: [] });

describe('Merging settings changed on two devices', async () => {
  const { mergeSettings, sameSettings } = await loadTs('shared/client/store/settingsMerge.ts');
  const merge = (base, local, remote) =>
    mergeSettings(settings({ templates: base }), settings({ templates: local }), settings({ templates: remote })).templates.map((x) => x.title);

  it('keeps local edits, additions and deletions the server never got', () => {
    assert.deepEqual(merge([t('a'), t('b'), t('c')], [t('a', 'a edited'), t('c'), t('new')], [t('a'), t('b'), t('c')]), ['a edited', 'c', 'new']);
  });

  it('takes the other device\'s edits, additions and deletions', () => {
    assert.deepEqual(merge([t('a'), t('b')], [t('a'), t('b')], [t('b', 'b edited'), t('other')]), ['b edited', 'other']);
    assert.deepEqual(merge([t('a'), t('b')], [], []), []);
  });

  it('combines changes of both sides', () => {
    assert.deepEqual(
      merge([t('a'), t('b'), t('c')], [t('a', 'mine'), t('b'), t('c'), t('x')], [t('a'), t('b', 'theirs'), t('y')]),
      ['mine', 'theirs', 'x', 'y'],
    );
    assert.deepEqual(merge([t('a')], [], [t('a', 'edited there')]), ['edited there'], 'an edit outlives a deletion');
  });

  it('merges single settings one by one', () => {
    const merged = mergeSettings(settings(), settings({ frequency: 3 }), settings({ scheduledHour: 20 }));
    assert.deepEqual([merged.frequency, merged.scheduledHour], [3, 20]);
    assert.ok(sameSettings(settings({ smartTagsConfig: { a: 1, b: 2 } }), settings({ smartTagsConfig: { b: 2, a: 1 } })), 'key order does not matter');
  });
});

describe('Saving settings to disk', () => {
  let server, state, status, sync, storage, listeners;
  const USER = 'UC_me';

  // A fresh page: same device storage, new module state.
  const openPage = async (cached) => {
    listeners = {};
    globalThis.window = { addEventListener: (name, fn) => { listeners[name] = fn; }, setTimeout, clearTimeout, dispatchEvent() {} };
    sync = await loadTs('shared/client/store/settingsSync.ts');
    state = cached;
    status = null;
    sync.connectSettingsSync({
      normalize: (raw) => ({ ...settings(), ...raw }),
      read: (id) => (id === USER ? state : null),
      apply: (_id, next) => { state = next; },
      status: (message) => { status = message; },
    });
    sync.loadSettings(USER);
    await settle();
  };
  const settle = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); await new Promise((r) => setImmediate(r)); };
  const tick = async (ms) => { mock.timers.tick(ms); await settle(); };
  const change = (patch) => { state = { ...state, ...patch }; sync.queueSettingsSave(USER); };

  beforeEach(() => {
    mock.timers.enable({ apis: ['setTimeout'] });
    storage = new Map();
    globalThis.localStorage = {
      getItem: (k) => storage.get(k) ?? null,
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: (k) => storage.delete(k),
    };
    globalThis.sessionStorage = globalThis.localStorage;
    storage.set('youpload_device_fingerprint', 'a'.repeat(64));
    server = { stored: settings({ templates: [t('a')] }), answer: null, puts: [] };
    globalThis.fetch = async (_url, options = {}) => {
      if (server.answer) {
        const answer = server.answer();
        if (answer) return new Response(JSON.stringify(answer.body), { status: answer.status });
      }
      if (options.method === 'PUT') {
        server.stored = JSON.parse(options.body).settings;
        server.puts.push(server.stored);
        return new Response('{"ok":true}');
      }
      return new Response(JSON.stringify({ settings: server.stored }));
    };
  });
  afterEach(() => { mock.timers.reset(); delete globalThis.window; });

  it('saves a change and reports nothing', async () => {
    await openPage(settings());
    assert.deepEqual(state.templates.map((x) => x.id), ['a']);
    change({ templates: [t('a'), t('b')] });
    await tick(400);
    assert.deepEqual(server.stored.templates.map((x) => x.id), ['a', 'b']);
    assert.equal(status, null);
  });

  it('keeps a template whose save failed and saves it after a restart', async () => {
    await openPage(settings());
    server.answer = () => { throw new TypeError('offline'); };
    change({ templates: [t('a'), t('b')] });
    await tick(400);
    assert.match(status, /could not be saved to disk/);
    const cached = state;

    server.answer = null;
    await openPage(cached);
    assert.deepEqual(state.templates.map((x) => x.id), ['a', 'b']);
    await tick(400);
    assert.deepEqual(server.stored.templates.map((x) => x.id), ['a', 'b']);
  });

  it('retries by itself when the server is back', async () => {
    await openPage(settings());
    server.answer = () => ({ status: 503, body: { error: 'down' } });
    change({ frequency: 5 });
    await tick(400);
    server.answer = null;
    await tick(30_000);
    assert.equal(server.stored.frequency, 5);
    assert.equal(status, null);
  });

  it('shows why the server refused a save and does not repeat it endlessly', async () => {
    await openPage(settings());
    server.answer = () => ({ status: 400, body: { error: 'The Basic plan allows 5 templates.' } });
    change({ templates: [t('b')] });
    await tick(400);
    assert.equal(status, 'The Basic plan allows 5 templates.');
    server.answer = null;
    await tick(120_000);
    assert.equal(server.puts.length, 0);
    sync.retrySettingsSync();
    await settle();
    assert.equal(server.puts.length, 1);
    assert.equal(status, null);
  });

  it('never replaces the account with defaults before it was read', async () => {
    server.answer = () => ({ status: 503, body: {} });
    await openPage(settings());
    change({ frequency: 2 });
    await tick(400);
    assert.equal(server.puts.length, 0);
    server.answer = null;
    await tick(30_000);
    assert.deepEqual(state.templates.map((x) => x.id), ['a'], 'templates of the account arrive');
    assert.deepEqual(server.stored.templates.map((x) => x.id), ['a']);
  });

  it('sends the newest version after a change made during a save', async () => {
    await openPage(settings());
    let release;
    const original = globalThis.fetch;
    let first = true;
    globalThis.fetch = async (url, options) => {
      if (first && options?.method === 'PUT') { first = false; await new Promise((r) => { release = r; }); }
      return original(url, options);
    };
    change({ frequency: 2 });
    await tick(400);
    change({ frequency: 7 });
    await tick(400);
    release();
    await settle();
    await tick(10);
    assert.deepEqual(server.puts.map((p) => p.frequency), [2, 7]);
  });

  it('saves a fresh change when the page closes', async () => {
    await openPage(settings());
    change({ frequency: 4 });
    listeners.pagehide();
    await settle();
    assert.equal(server.stored.frequency, 4);
  });
});
