// Google as the app sees it: a `fetch` that answers from a list of routes.
import { createRequire } from 'node:module';
import path from 'node:path';
import { REPO_ROOT } from './load-ts.mjs';

export const requireElectron = (file) => createRequire(import.meta.url)(path.join(REPO_ROOT, 'electron', file));

export const CLIENT_ID = '123456789012-abc123def456.apps.googleusercontent.com';
export const OTHER_CLIENT_ID = '999999999999-zzz999zzz999.apps.googleusercontent.com';
// Not shaped like a real secret, so secret scanners stay quiet.
export const CLIENT_SECRET = 'test-secret-value-1234567890';
export const SCOPE = 'https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly';

export const keyFile = (clientId = CLIENT_ID, wrap = 'installed') => JSON.stringify({
  [wrap]: { client_id: clientId, client_secret: CLIENT_SECRET, project_id: 'my-project', redirect_uris: ['http://localhost'] },
});

export const channelAnswer = (id = 'UCmain', title = 'Main') => ({
  items: [{ id, snippet: { title, thumbnails: { default: { url: 'https://yt3.example/a.jpg' } } } }],
});
export const apiDisabled = { status: 403, body: { error: { message: 'off', errors: [{ reason: 'accessNotConfigured' }] } } };

/** Each route holds one answer or a queue of them; an Error means "no connection". */
export function fakeFetch(routes) {
  const calls = [];
  const fetch = async (url, options = {}) => {
    const { host, pathname } = new URL(url);
    calls.push({ route: host + pathname, body: options.body ? Object.fromEntries(options.body) : null, headers: options.headers });
    const route = Object.keys(routes).find((name) => (host + pathname).endsWith(name));
    if (!route) throw new Error(`Unexpected request to ${host}${pathname}`);
    const answers = routes[route];
    const answer = Array.isArray(answers) ? (answers.length > 1 ? answers.shift() : answers[0]) : answers;
    if (answer instanceof Error) throw answer;
    const { status = 200, body = answer } = answer.status ? answer : {};
    return { ok: status < 400, status, json: async () => body };
  };
  return { fetch, calls };
}
