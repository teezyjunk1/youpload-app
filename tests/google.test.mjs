import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { CLIENT_ID, CLIENT_SECRET, SCOPE, apiDisabled, channelAnswer, fakeFetch, keyFile, requireElectron } from './helpers/fake-google.mjs';

const { assertKey, buildAuthUrl, createGoogle, createPkce, enableApiUrl, parseKeyFile } = requireElectron('google.cjs');
const code = (expected) => (err) => { assert.equal(err.code, expected); return true; };

describe('Google key file', () => {
  it('reads the file of a desktop client', () => {
    assert.deepEqual(parseKeyFile(keyFile()), { clientId: CLIENT_ID, clientSecret: CLIENT_SECRET, projectId: 'my-project' });
    assert.equal(parseKeyFile(`\uFEFF${keyFile()}`).clientId, CLIENT_ID);
  });

  it('says what is wrong with any other file', () => {
    assert.throws(() => parseKeyFile('not json'), code('KEY_UNREADABLE'));
    assert.throws(() => parseKeyFile('null'), code('KEY_UNREADABLE'));
    assert.throws(() => parseKeyFile('{"name":"package"}'), code('KEY_UNREADABLE'));
    assert.throws(() => parseKeyFile(keyFile(CLIENT_ID, 'web')), code('KEY_WEB'));
    assert.throws(() => parseKeyFile('{"type":"service_account"}'), code('KEY_SERVICE'));
    assert.throws(() => parseKeyFile(keyFile('someone@evil.example')), code('KEY_UNREADABLE'));
  });

  it('accepts a pasted ID and secret with stray spaces', () => {
    assert.equal(assertKey(` ${CLIENT_ID}\n`, ` ${CLIENT_SECRET} `).clientSecret, CLIENT_SECRET);
    assert.throws(() => assertKey(CLIENT_ID, ''), code('KEY_UNREADABLE'));
  });

  it('finds the project a key belongs to', () => {
    assert.match(enableApiUrl(CLIENT_ID), /youtube\.googleapis\.com\?project=123456789012$/);
  });
});

describe('Google sign-in address', () => {
  it('asks for offline access with PKCE and nothing beyond upload and view', () => {
    const { verifier, challenge } = createPkce();
    const url = new URL(buildAuthUrl({ clientId: CLIENT_ID, redirectUri: 'http://127.0.0.1:38521/oauth/callback', state: 's', challenge }));
    assert.equal(url.searchParams.get('scope'), SCOPE);
    assert.equal(url.searchParams.get('access_type'), 'offline');
    assert.equal(url.searchParams.get('code_challenge'), crypto.createHash('sha256').update(verifier).digest('base64url'));
  });
});

describe('Google answers', () => {
  const google = (routes) => createGoogle(fakeFetch(routes));
  const key = { clientId: CLIENT_ID, clientSecret: CLIENT_SECRET };

  it('reads the channel of a token', async () => {
    const channel = await google({ '/channels': channelAnswer() }).channel('t');
    assert.deepEqual(channel, { id: 'UCmain', title: 'Main', thumbnail: 'https://yt3.example/a.jpg' });
  });

  it('tells apart everything that can go wrong', async () => {
    await assert.rejects(google({ '/channels': apiDisabled }).channel('t'), code('API_DISABLED'));
    await assert.rejects(google({ '/channels': { status: 403, body: { error: { details: [{ reason: 'SERVICE_DISABLED' }] } } } }).channel('t'), code('API_DISABLED'));
    await assert.rejects(google({ '/channels': {} }).channel('t'), code('NO_CHANNEL'));
    await assert.rejects(google({ '/channels': { status: 403, body: { error: { errors: [{ reason: 'insufficientPermissions' }] } } } }).channel('t'), code('MISSING_SCOPE'));
    await assert.rejects(google({ '/channels': { status: 500, body: {} } }).channel('t'), code('GOOGLE'));
    await assert.rejects(google({ '/channels': new Error('no network') }).channel('t'), code('OFFLINE'));
    const refresh = (error) => google({ '/token': { status: 400, body: { error } } }).refresh({ key, refreshToken: 'r' });
    await assert.rejects(refresh('invalid_grant'), code('DISCONNECTED'));
    await assert.rejects(refresh('invalid_client'), code('KEY_REJECTED'));
    await assert.rejects(refresh('deleted_client'), code('KEY_REJECTED'));
    await assert.rejects(refresh('server_error'), code('GOOGLE'));
  });
});
