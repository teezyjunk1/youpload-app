# Youpload

A free desktop app for beatmakers, for macOS and Windows. Drop beats and covers, and Youpload turns them into videos and schedules them on your YouTube channel.

- Renders on your computer in 720p or 1080p, without a watermark
- Uploads in batches, as private videos or on a schedule
- Templates and smart tags that fill titles, descriptions and tags from file names
- Covers from your Pinterest feed
- Release calendar and channel numbers
- As many channels and templates as you like

There is no Youpload account and no Youpload server. The app uploads with a Google key that you create yourself, and it shows you how on the first launch.

## Install

Download the file for your computer from the [latest release](https://github.com/teezyjunk1/youpload-app/releases/latest):

| Computer | File |
|---|---|
| Mac with an Apple chip | `Youpload-mac-arm64.dmg` |
| Mac with an Intel chip | `Youpload-mac-x64.dmg` |
| Windows 10 or 11 | `Youpload-Setup.exe` |

The app is not signed with a paid developer certificate, so the first launch needs one extra step:

- **macOS:** open the app once, close the warning, then go to System Settings, Privacy & Security, and press **Open Anyway**.
- **Windows:** in the blue SmartScreen window press **More info**, then **Run anyway**.

## Your Google key

Google lets every person create a free key for their own apps. The app shows every click in 7 short steps. The key works for personal and brand channels, and one key is enough for several channels.

When you sign in, Google warns that it has not verified the app. That app is your own project, so you can go on.

Google’s limit is 100 uploads a day per project.

## Development

Needs Node 22.

```bash
npm install
npm run ffmpeg     # downloads FFmpeg into vendor/ and checks its hash
npm run dev        # Vite and Electron with reload
npm test
npm run lint
npm run build
```

| Folder | What is in it |
|---|---|
| `electron/` | Main process: windows, Google sign-in, local server, rendering, Pinterest, updates |
| `src/` | The app’s pages; the first-launch tutorial is in `src/components/Connect` |
| `shared/` | Upload steps, calendar, smart tags and the YouTube uploader |
| `tests/` | Unit tests, with a fake Google for the sign-in |

## Release

```bash
npm version 1.0.1 --no-git-tag-version
npm run dist:mac
npm run dist:win
npm run dist:sign  # writes release/update-manifest.json with the Ed25519 key
```

Upload the three installers and `update-manifest.json` to a GitHub release tagged `v1.0.1`. The app installs an update only when the file matches the signed manifest.

## Privacy

See [PRIVACY.md](PRIVACY.md).

## License

Copyright (C) 2026 teezyjunk

Youpload is free software under the [GNU General Public License](LICENSE), version 3 or any later version. You may use, change and share it; a changed version that you share must stay open under the same license. It comes without any warranty.

The installers include FFmpeg, a separate program under the GPL: its license and the link to its source are in the app’s `ffmpeg` folder. Licenses of the other parts are in [THIRD_PARTY_LICENSES.txt](THIRD_PARTY_LICENSES.txt).

Youpload is an independent project. Google, YouTube and Pinterest did not make it and do not endorse it.
