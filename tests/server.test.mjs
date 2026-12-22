import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { requireElectron } from './helpers/fake-google.mjs';

const { createServer, listen } = requireElectron('server.cjs');
const { createStore } = requireElectron('store.cjs');
const { GoogleError } = requireElectron('google.cjs');

describe('Local server', () => {
  let dir, server, port, tokenAnswer, callbackStatus, wanted;
  const accounts = {
    session: (id) => { wanted = id; return { connected: true }; },
    accessToken: async () => { if (tokenAnswer instanceof Error) throw tokenAnswer; return tokenAnswer; },
    handleCallback: async () => callbackStatus,
    disconnect: async () => {},
  };

  before(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'youpload-server-'));
    fs.mkdirSync(path.join(dir, 'dist'));
    fs.mkdirSync(path.join(dir, 'videos'));
    fs.writeFileSync(path.join(dir, 'dist', 'index.html'), '<title>app</title>');
    fs.writeFileSync(path.join(dir, 'secret.txt'), 'secret');
    fs.writeFileSync(path.join(dir, 'videos', 'job-1.mp4'), 'video');
    const store = createStore({ dir, vault: { encrypt: (x) => x, decrypt: (x) => x } });
    server = createServer({
      getPort: () => port,
      distDir: path.join(dir, 'dist'),
      videoCacheDir: path.join(dir, 'videos'),
      getAccounts: () => accounts,
      getStore: () => store,
      bringAppToFront: () => {},
    });
    port = await listen(server, 39521, (p) => { port = p; });
  });
  after(() => { server.close(); fs.rmSync(dir, { recursive: true, force: true }); });

  /** Raw http: fetch() does not let a test choose Host or keep `..` in a path. */
  const send = (method, target, { headers = {}, body } = {}) => new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method, path: target, headers }, (res) => {
      let text = '';
      res.on('data', (chunk) => { text += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, text, json: () => JSON.parse(text) }));
    });
    req.on('error', reject);
    req.end(body);
  });

  it('answers the app and nobody else', async () => {
    tokenAnswer = { accessToken: 'a' };
    const token = (headers) => send('GET', '/api/youtube/token', { headers }).then((r) => r.status);
    assert.equal(await token({}), 200);
    assert.equal(await token({ Origin: `http://127.0.0.1:${port}`, 'Sec-Fetch-Site': 'same-origin' }), 200);
    assert.equal(await token({ Host: `evil.example:${port}` }), 403);
    assert.equal(await token({ Origin: 'https://evil.example' }), 403);
    assert.equal(await token({ Origin: 'null' }), 403);
    assert.equal(await token({ 'Sec-Fetch-Site': 'cross-site' }), 403);
    assert.equal(await token({ 'Sec-Fetch-Site': 'same-site' }), 403); // another local server
    assert.equal(await token({ Origin: 'http://127.0.0.1:5173' }), 403); // Vite, only in development
  });

  it('passes the channel on only when it looks like one', async () => {
    await send('GET', '/api/youtube/session', { headers: { 'X-Youpload-Channel': 'UCabc_-1' } });
    assert.equal(wanted, 'UCabc_-1');
    await send('GET', '/api/youtube/session', { headers: { 'X-Youpload-Channel': '../../etc' } });
    assert.equal(wanted, undefined);
  });

  it('tells a lost connection from a lost access', async () => {
    tokenAnswer = new GoogleError('OFFLINE');
    assert.equal((await send('GET', '/api/youtube/token')).status, 503);
    tokenAnswer = new GoogleError('DISCONNECTED');
    const res = await send('GET', '/api/youtube/token');
    assert.deepEqual([res.status, res.json().code], [401, 'DISCONNECTED']);
  });

  it('stores settings per channel', async () => {
    assert.deepEqual((await send('GET', '/api/user-settings/UCone')).json(), { settings: null });
    const put = (body) => send('PUT', '/api/user-settings/UCone', { body });
    assert.equal((await put(JSON.stringify({ settings: { templates: [1] } }))).status, 200);
    assert.deepEqual((await send('GET', '/api/user-settings/UCone')).json().settings.templates, [1]);
    assert.equal((await put('{broken')).status, 400);
    assert.equal((await put('{}')).status, 400);
    assert.equal((await send('GET', '/api/user-settings/..%2F..%2Faccounts')).status, 404);
  });

  it('serves the app, its pages and rendered videos, and nothing outside', async () => {
    assert.match((await send('GET', '/')).text, /app/);
    assert.match((await send('GET', '/settings?tab=templates')).text, /app/);
    assert.equal((await send('GET', '/assets/missing.js')).status, 404);
    assert.equal((await send('GET', '/video-cache/job-1.mp4')).text, 'video');
    for (const target of ['/../secret.txt', '/%2e%2e/secret.txt', '/..%2Fsecret.txt', '/video-cache/..%2Fsecret.txt']) {
      assert.equal((await send('GET', target)).text.includes('secret'), false, target);
    }
    assert.equal((await send('GET', '/%E0%A4%A')).status, 400);
  });

  it('shows the result of a sign-in without trusting the channel name', async () => {
    callbackStatus = { phase: 'done', channel: { title: '<script>x</script>', thumbnail: 'javascript:1' } };
    const page = (await send('GET', '/oauth/callback?code=c&state=s', { headers: { 'Sec-Fetch-Site': 'cross-site' } }));
    assert.equal(page.status, 200);
    assert.equal(page.text.includes('<script>'), false);
    assert.equal(page.text.includes('javascript:'), false);
  });

  it('moves to the next port when one is taken', async () => {
    const second = http.createServer();
    const other = await listen(second, port, () => {});
    assert.equal(other, port + 1);
    second.close();
  });
});
