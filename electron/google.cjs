// Talking to Google with the user's own OAuth client. No Electron here: `fetch`
// is passed in, so every answer Google can give is unit-tested.
const crypto = require('crypto');

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
const CHANNELS_URL = 'https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true';

/** Upload videos, and read the channel's name and calendar. Nothing that edits or deletes. */
const SCOPES = [
  'https://www.googleapis.com/auth/youtube.upload',
  'https://www.googleapis.com/auth/youtube.readonly',
];

const MESSAGES = {
  KEY_UNREADABLE: 'This is not a Google key file. Choose the JSON file you downloaded from Google Cloud.',
  KEY_WEB: 'This key is for a web application. Create one with the type "Desktop app" and choose its file.',
  KEY_SERVICE: 'This is a service account key. YouTube needs an OAuth client with the type "Desktop app".',
  KEY_REJECTED: 'Google does not accept this key any more. It may have been deleted. Add a new one.',
  ACCESS_DENIED: 'Access was not allowed in Google. Try again and press Allow.',
  MISSING_SCOPE: 'Both YouTube permissions are needed. Sign in again and tick "Select all".',
  NO_CHANNEL: 'This Google account has no YouTube channel. Create one on YouTube, or pick another account.',
  API_DISABLED: 'YouTube Data API is still turned off in your Google project.',
  EXPIRED: 'This sign-in took too long or was started twice. Start it again from Youpload.',
  DISCONNECTED: 'Google ended the access to this channel. Connect it again.',
  OFFLINE: 'Google could not be reached. Check your internet connection and try again.',
  GOOGLE: 'Google answered with an error. Try again in a minute.',
};

class GoogleError extends Error {
  constructor(code, detail) {
    super(MESSAGES[code] || MESSAGES.GOOGLE);
    this.name = 'GoogleError';
    this.code = code;
    this.detail = detail;
  }
}

const CLIENT_ID = /^(\d+)-[a-z0-9]+\.apps\.googleusercontent\.com$/;

/** The number at the start of a client ID is the Google Cloud project it belongs to. */
function projectNumber(clientId) {
  return CLIENT_ID.exec(clientId)?.[1] || null;
}

/** Page of the user's own project where YouTube Data API is switched on. */
function enableApiUrl(clientId) {
  return `https://console.cloud.google.com/apis/library/youtube.googleapis.com?project=${projectNumber(clientId)}`;
}

function assertKey(clientId, clientSecret) {
  const id = String(clientId || '').trim();
  const secret = String(clientSecret || '').trim();
  if (!CLIENT_ID.test(id) || !/^[\w-]{10,100}$/.test(secret)) throw new GoogleError('KEY_UNREADABLE');
  return { clientId: id, clientSecret: secret };
}

/** Reads the JSON file Google Cloud offers after creating an OAuth client. */
function parseKeyFile(text) {
  let data;
  try {
    data = JSON.parse(String(text).replace(/^\uFEFF/, ''));
  } catch {
    throw new GoogleError('KEY_UNREADABLE');
  }
  if (!data || typeof data !== 'object') throw new GoogleError('KEY_UNREADABLE');
  if (data.type === 'service_account') throw new GoogleError('KEY_SERVICE');
  if (data.web) throw new GoogleError('KEY_WEB');
  const client = data.installed;
  if (!client || typeof client !== 'object') throw new GoogleError('KEY_UNREADABLE');
  return {
    ...assertKey(client.client_id, client.client_secret),
    projectId: typeof client.project_id === 'string' ? client.project_id.slice(0, 64) : null,
  };
}

function createPkce() {
  const verifier = crypto.randomBytes(48).toString('base64url');
  return { verifier, challenge: crypto.createHash('sha256').update(verifier).digest('base64url') };
}

function buildAuthUrl({ clientId, redirectUri, state, challenge }) {
  const url = new URL(AUTH_URL);
  url.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: SCOPES.join(' '),
    access_type: 'offline', // a refresh token, so the user signs in once
    prompt: 'consent select_account',
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
  }).toString();
  return url.toString();
}

function createGoogle({ fetch }) {
  async function request(url, options = {}) {
    let res;
    try {
      res = await fetch(url, { ...options, signal: AbortSignal.timeout(20_000) });
    } catch (err) {
      throw new GoogleError('OFFLINE', err?.message);
    }
    const data = await res.json().catch(() => ({}));
    return { res, data };
  }

  async function token(params) {
    const { res, data } = await request(TOKEN_URL, { method: 'POST', body: new URLSearchParams(params) });
    if (res.ok && data.access_token) {
      return {
        accessToken: data.access_token,
        expiresIn: Number(data.expires_in) || 3600,
        refreshToken: data.refresh_token || null,
        scope: data.scope || '',
      };
    }
    const reason = String(data.error || res.status);
    if (['invalid_client', 'deleted_client', 'unauthorized_client'].includes(reason)) throw new GoogleError('KEY_REJECTED', reason);
    if (reason === 'invalid_grant') throw new GoogleError('DISCONNECTED', data.error_description);
    throw new GoogleError('GOOGLE', `${reason} ${data.error_description || ''}`.trim());
  }

  return {
    exchangeCode: ({ key, code, verifier, redirectUri }) => token({
      grant_type: 'authorization_code',
      client_id: key.clientId,
      client_secret: key.clientSecret,
      code,
      code_verifier: verifier,
      redirect_uri: redirectUri,
    }),

    refresh: ({ key, refreshToken }) => token({
      grant_type: 'refresh_token',
      client_id: key.clientId,
      client_secret: key.clientSecret,
      refresh_token: refreshToken,
    }),

    /** The channel a token belongs to: { id, title, thumbnail }. */
    async channel(accessToken) {
      const { res, data } = await request(CHANNELS_URL, { headers: { Authorization: `Bearer ${accessToken}` } });
      if (!res.ok) {
        const reasons = [
          ...(data.error?.errors || []).map((item) => item.reason),
          ...(data.error?.details || []).map((item) => item.reason),
        ];
        if (reasons.includes('accessNotConfigured') || reasons.includes('SERVICE_DISABLED')) throw new GoogleError('API_DISABLED');
        if (reasons.includes('youtubeSignupRequired')) throw new GoogleError('NO_CHANNEL');
        if (reasons.includes('ACCESS_TOKEN_SCOPE_INSUFFICIENT') || reasons.includes('insufficientPermissions')) throw new GoogleError('MISSING_SCOPE');
        throw new GoogleError('GOOGLE', data.error?.message || String(res.status));
      }
      const item = data.items?.[0];
      if (!item?.id) throw new GoogleError('NO_CHANNEL');
      const thumbnails = item.snippet?.thumbnails || {};
      return {
        id: item.id,
        title: item.snippet?.title || item.id,
        thumbnail: thumbnails.medium?.url || thumbnails.default?.url || null,
      };
    },

    /** Best effort: the channel is removed from the app either way. */
    async revoke(refreshToken) {
      await request(REVOKE_URL, { method: 'POST', body: new URLSearchParams({ token: refreshToken }) }).catch(() => {});
    },
  };
}

module.exports = { GoogleError, SCOPES, assertKey, buildAuthUrl, createGoogle, createPkce, enableApiUrl, parseKeyFile, projectNumber };
