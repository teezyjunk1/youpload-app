import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CLIENT_ID, CLIENT_SECRET, OTHER_CLIENT_ID, SCOPE, apiDisabled, channelAnswer, fakeFetch, keyFile, requireElectron } from './helpers/fake-google.mjs';

const { createAccounts } = requireElectron('accounts.cjs');
const { createGoogle } = requireElectron('google.cjs');
const { createStore } = requireElectron('store.cjs');

const vault = {
  encrypt: (text) => Buffer.from(text).reverse().toString('base64'),
  decrypt: (value) => Buffer.from(value, 'base64').reverse().toString(),
};
const tokens = (n = 1, scope = SCOPE) => ({ access_token: `access-${n}`, refresh_token: `refresh-${n}`, expires_in: 3600, scope });

describe('Channels and keys', () => {
  let dir, opened, connected, clock;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'youpload-accounts-'));
    opened = [];
    connected = [];
    clock = Date.now();
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  function start(routes) {
    const net = fakeFetch({ '/token': tokens(), '/channels': channelAnswer(), '/revoke': {}, ...routes });
    const accounts = createAccounts({
      store: createStore({ dir, vault }),
      google: createGoogle(net),
      openExternal: (url) => opened.push(new URL(url)),
      redirectUri: () => 'http://127.0.0.1:38521/oauth/callback',
      onConnected: (channel) => connected.push(channel),
      now: () => clock,
    });
    return { accounts, calls: net.calls };
  }
  const answer = (extra = { code: 'c' }) => new URLSearchParams({ state: opened.at(-1).searchParams.get('state'), ...extra });
  async function connect(accounts, keyId) {
    accounts.startSignIn(keyId);
    return accounts.handleCallback(answer());
  }

  it('connects a channel and remembers it after a restart', async () => {
    const { accounts, calls } = start();
    accounts.addKey(keyFile());
    const status = await connect(accounts);
    assert.equal(status.phase, 'done');
    assert.deepEqual(connected.map((c) => c.title), ['Main']);
    assert.ok(calls[0].body.code_verifier);

    const again = start().accounts;
    const session = again.session();
    assert.equal(session.connected, true);
    assert.equal(session.channel.id, 'UCmain');
    assert.deepEqual(again.keys().map((k) => [k.projectId, k.channels]), [['my-project', ['Main']]]);
  });

  it('never writes the secret or the refresh token in plain text, nor shows them to the page', async () => {
    const { accounts } = start();
    accounts.addKey(keyFile());
    await connect(accounts);
    const file = fs.readFileSync(path.join(dir, 'accounts.json'), 'utf8');
    for (const secret of [CLIENT_SECRET, 'refresh-1']) {
      assert.equal(file.includes(secret), false);
      assert.equal(JSON.stringify([accounts.keys(), accounts.session(), accounts.status()]).includes(secret), false);
    }
    if (process.platform !== 'win32') assert.equal(fs.statSync(path.join(dir, 'accounts.json')).mode & 0o777, 0o600);
  });

  it('refuses answers to a sign-in it did not start, used twice or too old', async () => {
    const { accounts, calls } = start();
    accounts.addKey(keyFile());
    assert.equal((await accounts.handleCallback(new URLSearchParams({ state: 'made-up', code: 'c' }))).code, 'EXPIRED');
    await connect(accounts);
    assert.equal((await accounts.handleCallback(answer())).code, 'EXPIRED');
    accounts.startSignIn();
    clock += 16 * 60 * 1000;
    assert.equal((await accounts.handleCallback(answer())).code, 'EXPIRED');
    assert.equal(calls.filter((c) => c.route.endsWith('/token')).length, 1);
  });

  it('explains a refused, partial or channel-less sign-in and saves nothing', async () => {
    const { accounts } = start({ '/token': [tokens(1, SCOPE.split(' ')[0]), tokens()], '/channels': {} });
    accounts.addKey(keyFile());
    accounts.startSignIn();
    assert.equal((await accounts.handleCallback(answer({ error: 'access_denied' }))).code, 'ACCESS_DENIED');
    assert.equal((await connect(accounts)).code, 'MISSING_SCOPE');
    assert.equal((await connect(accounts)).code, 'NO_CHANNEL');
    assert.equal(accounts.session().channel, null);
  });

  it('waits for YouTube Data API without a second sign-in', async () => {
    const { accounts, calls } = start({ '/channels': [apiDisabled, apiDisabled, new Error('offline'), channelAnswer()] });
    accounts.addKey(keyFile());
    const status = await connect(accounts);
    assert.equal(status.phase, 'api-disabled');
    assert.match(status.enableApiUrl, /project=123456789012/);
    assert.equal((await accounts.checkApi()).phase, 'api-disabled');
    assert.equal((await accounts.checkApi()).phase, 'api-disabled'); // offline: keep waiting
    assert.equal((await accounts.checkApi()).phase, 'done');
    assert.equal(calls.filter((c) => c.route.endsWith('/token')).length, 1);
    accounts.cancelSignIn();
  });

  it('reuses an access token, renews it in time and only once at a time', async () => {
    const { accounts, calls } = start({ '/token': [tokens(1), { ...tokens(2), refresh_token: undefined }] });
    accounts.addKey(keyFile());
    await connect(accounts);
    assert.equal((await accounts.accessToken()).accessToken, 'access-1');
    clock += 56 * 60 * 1000;
    const [a, b] = await Promise.all([accounts.accessToken(), accounts.accessToken()]);
    assert.deepEqual([a.accessToken, b.accessToken], ['access-2', 'access-2']);
    assert.equal(a.channel.id, 'UCmain');
    assert.equal(calls.filter((c) => c.route.endsWith('/token')).length, 2);
  });

  it('marks a channel as disconnected only when Google ended the access', async () => {
    const { accounts } = start({ '/token': [tokens(1), new Error('offline'), { status: 400, body: { error: 'invalid_grant' } }] });
    accounts.addKey(keyFile());
    await connect(accounts);
    clock += 2 * 60 * 60 * 1000;
    await assert.rejects(accounts.accessToken(), { code: 'OFFLINE' });
    assert.equal(accounts.session().connected, true);
    await assert.rejects(accounts.accessToken(), { code: 'DISCONNECTED' });
    assert.deepEqual([accounts.session().connected, accounts.session().channel.title], [false, 'Main']);
  });

  it('keeps several channels, each with the key it was connected with', async () => {
    const { accounts, calls } = start({ '/channels': [channelAnswer(), channelAnswer('UCbrand', 'Brand')], '/token': [tokens(1), tokens(2), tokens(3)] });
    accounts.addKey(keyFile());
    await connect(accounts, CLIENT_ID);
    accounts.addKey(keyFile(OTHER_CLIENT_ID));
    await connect(accounts, OTHER_CLIENT_ID);
    assert.equal(accounts.session().channel.id, 'UCbrand');
    assert.equal(accounts.session('UCmain').channel.id, 'UCmain'); // switched by the window
    assert.equal(accounts.session().channel.id, 'UCmain');
    clock += 2 * 60 * 60 * 1000;
    await accounts.accessToken('UCmain');
    assert.equal(calls.at(-1).body.client_id, CLIENT_ID);

    await accounts.disconnect('UCmain');
    assert.equal(calls.at(-1).body.token, 'refresh-1');
    assert.deepEqual(accounts.session().channels.map((c) => c.id), ['UCbrand']);
    accounts.removeKey(OTHER_CLIENT_ID);
    assert.equal(accounts.session().connected, false);
  });
});
