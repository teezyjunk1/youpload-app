// Everything the app remembers, as JSON files in one folder on this computer.
// No Electron here: the folder and the encryption are passed in, so it is unit-tested directly.
const fs = require('fs');
const path = require('path');

const CHANNEL_ID = /^[\w-]{3,64}$/;

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    if (err.code !== 'ENOENT') {
      // A damaged file must not be overwritten silently: keep it for a look.
      try { fs.renameSync(file, `${file}.damaged`); } catch {}
    }
    return fallback;
  }
}

/** Written next to the target and renamed, so a crash never leaves half a file. */
function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const partial = `${file}.tmp`;
  fs.writeFileSync(partial, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(partial, file);
}

/**
 * `vault` encrypts the client secret and the refresh tokens:
 * { encrypt(text) -> string, decrypt(string) -> text }.
 */
function createStore({ dir, vault }) {
  const accountsFile = path.join(dir, 'accounts.json');
  const settingsFile = (channelId) => {
    if (!CHANNEL_ID.test(channelId)) throw new Error('Invalid channel id');
    return path.join(dir, 'settings', `${channelId}.json`);
  };

  const open = (value) => {
    if (!value) return null;
    try {
      return vault.decrypt(value);
    } catch {
      return null; // another computer, or the system keychain said no
    }
  };

  return {
    readAccounts() {
      const raw = readJson(accountsFile, {});
      return {
        keys: (Array.isArray(raw.keys) ? raw.keys : []).map((key) => ({ ...key, clientSecret: open(key.clientSecret) })),
        channels: (Array.isArray(raw.channels) ? raw.channels : []).map((channel) => ({ ...channel, refreshToken: open(channel.refreshToken) })),
        activeChannelId: typeof raw.activeChannelId === 'string' ? raw.activeChannelId : null,
      };
    },
    writeAccounts({ keys, channels, activeChannelId }) {
      writeJson(accountsFile, {
        keys: keys.map((key) => ({ ...key, clientSecret: key.clientSecret ? vault.encrypt(key.clientSecret) : null })),
        channels: channels.map((channel) => ({ ...channel, refreshToken: channel.refreshToken ? vault.encrypt(channel.refreshToken) : null })),
        activeChannelId,
      });
    },
    readSettings: (channelId) => readJson(settingsFile(channelId), null),
    writeSettings: (channelId, settings) => writeJson(settingsFile(channelId), settings),
  };
}

module.exports = { CHANNEL_ID, createStore };
