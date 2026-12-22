// The user's Google keys and YouTube channels: adding a key, signing in with it,
// handing out access tokens. No Electron here, so the whole flow is unit-tested.
const crypto = require('crypto');
const { GoogleError, SCOPES, assertKey, buildAuthUrl, createPkce, enableApiUrl, parseKeyFile, projectNumber } = require('./google.cjs');

const SIGN_IN_TTL_MS = 15 * 60 * 1000;
const API_POLL_MS = 5_000;
/** A token is renewed this long before it ends, so an upload never starts with a dying one. */
const TOKEN_MARGIN_MS = 5 * 60 * 1000;

function createAccounts({ store, google, openExternal, redirectUri, onStatus = () => {}, onConnected = () => {}, now = Date.now }) {
  let data = store.readAccounts();
  /** Sign-ins opened in the browser: state -> { keyId, verifier, redirectUri, expiresAt }. */
  const pending = new Map();
  /** Signed in, but YouTube Data API is still off: { key, tokens }. */
  let waitingForApi = null;
  let apiTimer = null;
  let status = { phase: 'idle' };
  const accessTokens = new Map(); // channelId -> { accessToken, expiresAt, scope }
  const refreshing = new Map(); // channelId -> Promise

  const save = () => store.writeAccounts(data);
  const findKey = (keyId) => data.keys.find((key) => key.clientId === keyId && key.clientSecret);
  const findChannel = (channelId) => data.channels.find((channel) => channel.id === channelId);

  function setStatus(next) {
    status = next;
    onStatus(status);
  }

  const publicKey = (key) => ({
    id: key.clientId,
    projectId: key.projectId || null,
    projectNumber: projectNumber(key.clientId),
    usable: Boolean(key.clientSecret),
    enableApiUrl: enableApiUrl(key.clientId),
    channels: data.channels.filter((channel) => channel.keyId === key.clientId).map((channel) => channel.title),
  });
  const isConnected = (channel) => Boolean(channel.refreshToken && findKey(channel.keyId));
  const publicChannel = (channel) => ({
    id: channel.id,
    title: channel.title,
    thumbnail: channel.thumbnail || null,
    connected: isConnected(channel),
    /** The key to sign in with again, or null when it was removed. */
    keyId: findKey(channel.keyId) ? channel.keyId : null,
  });

  function addKey(input) {
    const parsed = typeof input === 'string'
      ? parseKeyFile(input)
      : { ...assertKey(input?.clientId, input?.clientSecret), projectId: null };
    const known = data.keys.find((key) => key.clientId === parsed.clientId);
    const key = {
      ...known,
      ...parsed,
      projectId: parsed.projectId || known?.projectId || null,
      addedAt: known?.addedAt || new Date(now()).toISOString(),
    };
    data = { ...data, keys: [...data.keys.filter((other) => other !== known), key] };
    save();
    return publicKey(key);
  }

  function removeKey(keyId) {
    stopWaiting();
    data = { ...data, keys: data.keys.filter((key) => key.clientId !== keyId) };
    save();
  }

  function stopWaiting() {
    clearTimeout(apiTimer);
    apiTimer = null;
    waitingForApi = null;
  }

  /** Opens Google's sign-in page in the user's browser. */
  function startSignIn(keyId) {
    const key = findKey(keyId) || (keyId ? null : data.keys.filter((candidate) => candidate.clientSecret).at(-1));
    if (!key) throw new GoogleError('KEY_REJECTED');
    stopWaiting();
    for (const [state, attempt] of pending) if (attempt.expiresAt < now()) pending.delete(state);
    const state = crypto.randomBytes(24).toString('base64url');
    const { verifier, challenge } = createPkce();
    const attempt = { keyId: key.clientId, verifier, redirectUri: redirectUri(), expiresAt: now() + SIGN_IN_TTL_MS };
    pending.set(state, attempt);
    const url = buildAuthUrl({ clientId: key.clientId, redirectUri: attempt.redirectUri, state, challenge });
    setStatus({ phase: 'waiting', keyId: key.clientId });
    openExternal(url);
    return { url };
  }

  function cancelSignIn() {
    pending.clear();
    stopWaiting();
    setStatus({ phase: 'idle' });
  }

  function fail(err, keyId) {
    const known = err instanceof GoogleError;
    if (!known) console.error('[accounts] Sign-in failed:', err);
    setStatus({ phase: 'error', keyId, code: known ? err.code : 'GOOGLE', message: known ? err.message : new GoogleError('GOOGLE').message });
    return status;
  }

  /** Google sends the browser back here with a code or an error. */
  async function handleCallback(params) {
    const attempt = pending.get(params.get('state') || '');
    pending.delete(params.get('state') || '');
    // Answers to a sign-in this app did not start say nothing about the one on screen.
    if (!attempt || attempt.expiresAt < now()) return { phase: 'error', code: 'EXPIRED', message: new GoogleError('EXPIRED').message };
    const key = findKey(attempt.keyId);
    try {
      if (params.get('error')) throw new GoogleError(params.get('error') === 'access_denied' ? 'ACCESS_DENIED' : 'GOOGLE', params.get('error'));
      if (!key || !params.get('code')) throw new GoogleError('GOOGLE');
      setStatus({ phase: 'checking', keyId: key.clientId });
      const tokens = await google.exchangeCode({ key, code: params.get('code'), verifier: attempt.verifier, redirectUri: attempt.redirectUri });
      const granted = tokens.scope.split(' ');
      if (!SCOPES.every((scope) => granted.includes(scope)) || !tokens.refreshToken) throw new GoogleError('MISSING_SCOPE');
      return await finish(key, tokens);
    } catch (err) {
      return fail(err, attempt.keyId);
    }
  }

  async function finish(key, tokens) {
    let info;
    try {
      info = await google.channel(tokens.accessToken);
    } catch (err) {
      if (err instanceof GoogleError && err.code === 'API_DISABLED') {
        waitingForApi = { key, tokens };
        setStatus({ phase: 'api-disabled', keyId: key.clientId, code: err.code, message: err.message, enableApiUrl: enableApiUrl(key.clientId) });
        apiTimer = setTimeout(() => void checkApi(), API_POLL_MS);
        apiTimer.unref?.();
        return status;
      }
      throw err;
    }
    const channel = { ...info, keyId: key.clientId, refreshToken: tokens.refreshToken, connectedAt: new Date(now()).toISOString() };
    data = {
      ...data,
      channels: [...data.channels.filter((other) => other.id !== info.id), channel],
      activeChannelId: info.id,
    };
    save();
    accessTokens.set(info.id, { accessToken: tokens.accessToken, expiresAt: now() + tokens.expiresIn * 1000, scope: tokens.scope });
    setStatus({ phase: 'done', keyId: key.clientId, channel: publicChannel(channel) });
    onConnected(publicChannel(channel));
    return status;
  }

  /** The user is switching YouTube Data API on: look again without a second sign-in. */
  async function checkApi() {
    clearTimeout(apiTimer);
    const waiting = waitingForApi;
    if (!waiting) return status;
    try {
      const result = await finish(waiting.key, waiting.tokens);
      if (result.phase === 'done' && waitingForApi === waiting) stopWaiting();
      return result;
    } catch (err) {
      if (waitingForApi !== waiting) return status;
      if (err instanceof GoogleError && err.code === 'OFFLINE') {
        apiTimer = setTimeout(() => void checkApi(), API_POLL_MS);
        apiTimer.unref?.();
        return status;
      }
      stopWaiting();
      return fail(err, waiting.key.clientId);
    }
  }

  /** What the UI shows as "signed in". `wanted` is the channel this window works with. */
  function session(wanted) {
    const channel = findChannel(wanted) || findChannel(data.activeChannelId) || data.channels[0] || null;
    if (channel && channel.id !== data.activeChannelId) {
      data = { ...data, activeChannelId: channel.id };
      save();
    }
    return {
      connected: Boolean(channel && isConnected(channel)),
      channel: channel ? publicChannel(channel) : null,
      channels: data.channels.map(publicChannel),
    };
  }

  async function accessToken(wanted) {
    const channel = findChannel(wanted) || findChannel(data.activeChannelId);
    if (!channel) throw new GoogleError('DISCONNECTED');
    const cached = accessTokens.get(channel.id);
    if (cached && cached.expiresAt - TOKEN_MARGIN_MS > now()) return answer(channel, cached);
    if (!isConnected(channel)) throw new GoogleError('DISCONNECTED');
    if (!refreshing.has(channel.id)) {
      refreshing.set(channel.id, renew(channel).finally(() => refreshing.delete(channel.id)));
    }
    return answer(channel, await refreshing.get(channel.id));
  }

  const answer = (channel, token) => ({
    accessToken: token.accessToken,
    expiresIn: Math.max(0, Math.round((token.expiresAt - now()) / 1000)),
    scope: token.scope,
    channel: { id: channel.id, title: channel.title, thumbnail: channel.thumbnail || null },
  });

  async function renew(channel) {
    try {
      const tokens = await google.refresh({ key: findKey(channel.keyId), refreshToken: channel.refreshToken });
      const token = { accessToken: tokens.accessToken, expiresAt: now() + tokens.expiresIn * 1000, scope: tokens.scope };
      accessTokens.set(channel.id, token);
      return token;
    } catch (err) {
      // Google ended the access. Another sign-in may have replaced the token meanwhile.
      if (err instanceof GoogleError && err.code === 'DISCONNECTED' && findChannel(channel.id)?.refreshToken === channel.refreshToken) {
        data = { ...data, channels: data.channels.map((other) => (other.id === channel.id ? { ...other, refreshToken: null } : other)) };
        save();
      }
      throw err;
    }
  }

  /** Forgets a channel and takes the access back. Its settings and templates stay on disk. */
  async function disconnect(channelId) {
    const channel = findChannel(channelId) || findChannel(data.activeChannelId);
    if (!channel) return;
    const channels = data.channels.filter((other) => other.id !== channel.id);
    data = {
      ...data,
      channels,
      activeChannelId: data.activeChannelId === channel.id ? channels.find(isConnected)?.id || channels[0]?.id || null : data.activeChannelId,
    };
    accessTokens.delete(channel.id);
    save();
    if (channel.refreshToken) await google.revoke(channel.refreshToken);
  }

  return {
    addKey,
    removeKey,
    keys: () => data.keys.map(publicKey),
    startSignIn,
    cancelSignIn,
    handleCallback,
    checkApi,
    status: () => status,
    session,
    accessToken,
    disconnect,
  };
}

module.exports = { createAccounts };
