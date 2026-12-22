import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { loadTs, REPO_ROOT } from './helpers/load-ts.mjs';

const { cloudPage } = await loadTs('src/utils/googleCloud.ts');

test('Google Cloud links ask for the account and keep the whole address', () => {
  for (const [input, page] of [
    ['/auth/clients?project=123', 'https://console.cloud.google.com/auth/clients?project=123'],
    ['https://console.cloud.google.com/apis/library/youtube.googleapis.com?project=123', 'https://console.cloud.google.com/apis/library/youtube.googleapis.com?project=123'],
  ]) {
    const url = new URL(cloudPage(input));
    assert.equal(url.origin + url.pathname, 'https://accounts.google.com/AccountChooser');
    assert.equal(url.searchParams.get('continue'), page);
  }
});

test('no page links to Google Cloud past the account choice', () => {
  for (const file of ['Connect/steps.ts', 'Connect/ConnectPage.tsx', 'Settings/ChannelSettings.tsx']) {
    const code = fs.readFileSync(path.join(REPO_ROOT, 'src/components', file), 'utf8');
    assert.doesNotMatch(code, /https:\/\/console\.cloud\.google\.com/, file);
  }
});
