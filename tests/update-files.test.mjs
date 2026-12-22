import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import { REPO_ROOT } from './helpers/load-ts.mjs';

const { assertReleaseFile, downloadFile, readSignedRelease, sha512File } =
  createRequire(import.meta.url)(path.join(REPO_ROOT, 'electron/update-files.cjs'));

describe('App updates', () => {
  let dir;
  before(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'youpload-update-test-')); });
  after(() => fs.rmSync(dir, { recursive: true, force: true }));

  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const pem = publicKey.export({ type: 'spki', format: 'pem' });
  const sign = (payload, key = privateKey) => ({ payload, signature: crypto.sign(null, Buffer.from(payload), key).toString('base64') });
  const release = (files = []) => JSON.stringify({ kind: 'youpload-app-release', version: '9.9.9', files });

  it('accepts only manifests signed with our key for native releases', () => {
    assert.equal(readSignedRelease(sign(release()), pem).version, '9.9.9');
    const signed = sign(release());
    assert.throws(() => readSignedRelease({ ...signed, payload: signed.payload.replace('9.9.9', '9.9.8') }, pem), /not signed/);
    assert.throws(() => readSignedRelease(sign(release(), crypto.generateKeyPairSync('ed25519').privateKey), pem), /not signed/);
    assert.throws(() => readSignedRelease({}, pem), /not signed/);
    assert.throws(() => readSignedRelease(null, pem), /not signed/);
    assert.throws(() => readSignedRelease(sign('{"kind":"other","version":"9.9.9","files":[]}'), pem), /not valid/);
  });

  it('accepts only the exact installer from the manifest', () => {
    const file = path.join(dir, 'setup.exe');
    fs.writeFileSync(file, 'installer');
    const info = { version: '9.9.9', files: [{ name: 'setup.exe', size: 9, sha512: sha512File(file) }] };
    assertReleaseFile(info, 'setup.exe', file);
    assert.throws(() => assertReleaseFile(info, 'other.exe', file), /does not contain/);
    fs.writeFileSync(file, 'instaLLer');
    assert.throws(() => assertReleaseFile(info, 'setup.exe', file), /does not match/);
  });

  /** Stands in for https.get: `routes` maps a URL to what the server does. */
  const server = (routes) => (url, _options, onResponse) => {
    const req = new EventEmitter();
    let idle;
    req.setTimeout = (ms, fn) => { idle = setTimeout(fn, ms); };
    req.destroy = (err) => { body.destroy(err); req.emit('error', err); };
    const body = new PassThrough();
    const { status = 200, headers = {}, play } = routes[url];
    Object.assign(body, { statusCode: status, headers });
    setImmediate(() => { onResponse(body); play?.(body); });
    body.on('close', () => clearTimeout(idle));
    return req;
  };
  const target = () => path.join(dir, 'download.bin');

  it('downloads a file, following https redirects', async () => {
    const get = server({
      'https://a/file': { status: 302, headers: { location: 'https://b/file' }, play: (b) => b.end() },
      'https://b/file': { headers: { 'content-length': '5' }, play: (b) => b.end('hello') },
    });
    await downloadFile('https://a/file', target(), undefined, { get });
    assert.equal(fs.readFileSync(target(), 'utf8'), 'hello');
  });

  it('refuses plain http, also behind a redirect', async () => {
    const get = server({ 'https://a/file': { status: 302, headers: { location: 'http://b/file' }, play: (b) => b.end() } });
    await assert.rejects(downloadFile('http://a/file', target(), undefined, { get }), /https/);
    await assert.rejects(downloadFile('https://a/file', target(), undefined, { get }), /https/);
  });

  it('fails on short, dropped and silent downloads and leaves no file', async () => {
    const run = (play) => downloadFile('https://a/file', target(), undefined, {
      idleTimeoutMs: 50,
      get: server({ 'https://a/file': { headers: { 'content-length': '10' }, play } }),
    });
    await assert.rejects(run((b) => b.end('half')), /incomplete/);
    assert.equal(fs.existsSync(target()), false);
    await assert.rejects(run((b) => { b.write('half'); setImmediate(() => b.destroy(new Error('aborted'))); }));
    await assert.rejects(run((b) => { b.write('half'); }), /stopped responding/);
    assert.equal(fs.existsSync(target()), false);
  });
});
