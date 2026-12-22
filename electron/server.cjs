// HTTP server on 127.0.0.1: serves the UI, answers its /api calls from this
// computer and receives the browser when it returns from Google.
const fs = require('fs');
const http = require('http');
const path = require('path');
const { CHANNEL_ID } = require('./store.cjs');
const { GoogleError } = require('./google.cjs');
const { callbackPage } = require('./callback-page.cjs');

const MAX_BODY_BYTES = 5 * 1024 * 1024;
const DEV_ORIGIN = 'http://127.0.0.1:5173';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('These settings are too large to save.'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(Object.assign(new Error('The request is not valid JSON.'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

/** True when `file` is inside `dir`. */
const isInside = (dir, file) => file === dir || file.startsWith(dir + path.sep);

/**
 * `getPort` is asked on every request: the port moves up when it is taken.
 * `isDev` also lets Vite's page call the API.
 */
function createServer({ getPort, isDev = false, distDir, videoCacheDir, getAccounts, getStore, bringAppToFront }) {
  async function api(req, res, pathname) {
    const accounts = getAccounts();
    const header = req.headers['x-youpload-channel'];
    const channelId = typeof header === 'string' && CHANNEL_ID.test(header) ? header : undefined;
    const route = `${req.method} ${pathname}`;

    if (route === 'GET /api/youtube/session') return sendJson(res, 200, accounts.session(channelId));
    if (route === 'DELETE /api/youtube/session') {
      await accounts.disconnect(channelId);
      return sendJson(res, 200, { ok: true });
    }
    if (route === 'GET /api/youtube/token') {
      try {
        return sendJson(res, 200, await accounts.accessToken(channelId));
      } catch (err) {
        if (!(err instanceof GoogleError)) throw err;
        return sendJson(res, err.code === 'OFFLINE' || err.code === 'GOOGLE' ? 503 : 401, { code: err.code, error: err.message });
      }
    }

    const settings = /^\/api\/user-settings\/([\w-]{3,64})$/.exec(pathname);
    if (settings && req.method === 'GET') return sendJson(res, 200, { settings: getStore().readSettings(settings[1]) });
    if (settings && req.method === 'PUT') {
      const body = await readJsonBody(req);
      if (!body?.settings || typeof body.settings !== 'object') return sendJson(res, 400, { error: 'There is nothing to save.' });
      getStore().writeSettings(settings[1], { ...body.settings, updatedAt: new Date().toISOString() });
      return sendJson(res, 200, { success: true });
    }
    return sendJson(res, 404, { error: 'Unknown request.' });
  }

  function serveVideo(res, pathname) {
    const fileName = path.basename(pathname);
    const file = path.join(videoCacheDir, fileName);
    if (!/^[A-Za-z0-9_-]{1,64}\.mp4$/.test(fileName) || !fs.existsSync(file)) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { 'Content-Type': 'video/mp4', 'Content-Length': fs.statSync(file).size });
    fs.createReadStream(file).pipe(res);
  }

  function serveStatic(res, pathname) {
    let file = path.join(distDir, path.normalize(pathname));
    if (!isInside(distDir, file) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      // A missing asset is an error; any other path is a page of the app.
      if (path.extname(pathname)) {
        res.writeHead(404).end();
        return;
      }
      file = path.join(distDir, 'index.html');
    }
    res.writeHead(200, { 'Content-Type': MIME_TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream' });
    fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
  }

  return http.createServer((req, res) => {
    const origin = req.headers.origin;
    const own = `http://127.0.0.1:${getPort()}`;
    let url;
    let pathname;
    try {
      url = new URL(req.url, own);
      pathname = decodeURIComponent(url.pathname);
    } catch {
      res.writeHead(400).end();
      return;
    }

    // This server hands out YouTube tokens, so other websites must not reach it:
    // an unknown Host is DNS rebinding, a foreign Origin is another site, and a
    // cross-site request without an Origin is an embedded image or script.
    const allowedOrigin = !origin || origin === own || (isDev && origin === DEV_ORIGIN);
    const site = req.headers['sec-fetch-site'];
    const embedded = url.pathname.startsWith('/api/') && Boolean(site) && !['same-origin', 'none'].includes(site)
      && !(isDev && origin === DEV_ORIGIN);
    if (req.headers.host !== `127.0.0.1:${getPort()}` || !allowedOrigin || embedded) {
      sendJson(res, 403, { error: 'Forbidden' });
      return;
    }

    if (url.pathname === '/oauth/callback') {
      getAccounts().handleCallback(url.searchParams).then((status) => {
        bringAppToFront();
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
          'Referrer-Policy': 'no-referrer',
          'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src https:",
        });
        res.end(callbackPage(status));
      });
      return;
    }
    if (url.pathname.startsWith('/api/')) {
      api(req, res, url.pathname).catch((err) => {
        if (!err.status) console.error('[server]', err);
        if (!res.headersSent) sendJson(res, err.status || 500, { error: err.status ? err.message : 'Something went wrong in Youpload.' });
      });
      return;
    }
    if (url.pathname.startsWith('/video-cache/')) return serveVideo(res, url.pathname);
    serveStatic(res, pathname);
  });
}

/** Listens on `port`, or on the next free one. Resolves with the port in use. */
function listen(server, port, onPort) {
  return new Promise((resolve, reject) => {
    const attempt = (candidate) => {
      onPort(candidate);
      server.listen(candidate, '127.0.0.1');
    };
    let current = port;
    server.on('error', (err) => {
      if (err.code !== 'EADDRINUSE' || current >= port + 50) return reject(err);
      current += 1;
      attempt(current);
    });
    server.once('listening', () => resolve(current));
    attempt(current);
  });
}

module.exports = { createServer, listen };
