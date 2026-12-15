# Building from source

Yes is a Rust stitch engine compiled to WebAssembly, a React + TypeScript editor, and a [Tauri 2](https://tauri.app) shell for the desktop.

## What you need

- **Rust** (stable) with the WebAssembly target. Install it with [rustup](https://rustup.rs):
  ```bash
  rustup target add wasm32-unknown-unknown
  ```
- **wasm-bindgen-cli 0.2.130**. It must match the `wasm-bindgen` version in `Cargo.lock`:
  ```bash
  cargo install wasm-bindgen-cli --version 0.2.130 --locked
  ```
- **Node.js 22.13** or newer (the editor itself still builds on Node 20; the server it signs in to uses Node's own SQLite module, which arrived in 22.13)
- For the **desktop app**, the system libraries Tauri needs ([Tauri prerequisites](https://tauri.app/start/prerequisites/)). For example:
  - Arch / CachyOS: `webkit2gtk-4.1 base-devel openssl libappindicator-gtk3 librsvg`
  - Debian / Ubuntu: `libwebkit2gtk-4.1-dev build-essential libssl-dev libayatana-appindicator3-dev librsvg2-dev`
  - macOS: Xcode command-line tools. Windows: Microsoft C++ Build Tools and WebView2.

## Build and run

```bash
cp .env.example .env                     # set AUTH_KEY
npm install && npm --prefix ui install   # JavaScript dependencies
npm run wasm                             # Rust engine → ui/src/wasm/pkg
npm run dev                              # editor in the browser: http://localhost:1420
npm run desktop:dev                      # desktop app with live reload
npm run desktop:build                    # release build and installers
```

`npm run desktop:build` writes its output to `target/release/`:

- the app itself, `yes`
- the installers, under `bundle/`. On Linux these are `deb/`, `rpm/` and `appimage/`. To build the AppImage, Tauri downloads `linuxdeploy` the first time.

A desktop or Android build leaves the two big font libraries out of the app: `ui/public/fonts/windows` (about 665 MB) and `ui/public/fonts/google` (about 1.4 GB). The build command in `src-tauri/tauri.conf.json` removes both folders from `ui/dist` after the editor is built (`scripts/strip-fonts.mjs`), because the Tauri app puts every file of `ui/dist` inside the executable, and 2 GB of fonts stops the compiler with `memory allocation of 8973620827 bytes failed`. `sets.json` still names both folders: the app loads them from its server (the one it unlocks against, `https://embroidery.yourwebpage.ca` by default), so the Fonts dialog shows Windows and Google. The shell's `get_url` command (`src-tauri/src/lib.rs`) fetches those files, so the webview's cross-origin rules do not apply; the server also sends `Access-Control-Allow-Origin: *` for `/fonts/`, for a page that reads them from another address. The browser build (`npm run build:web`) and `npm run dev` keep every font in the folder. To build for this PC only, keep them: `YES_BUNDLE_FONTS=1 npm run desktop:build`.

`npm run build:web` builds the browser version into `ui/dist`, ready to serve through the Yes server (`server/main.mjs`), which also provides the auth key and saved designs under `/cloud`. A plain static host has no server to unlock it and cannot open the editor.

> **npm and install scripts:** recent npm versions block install scripts unless you allow them. Yes builds fine without them. npm will mention esbuild, protobufjs and tesseract.js, but their scripts are optional.

## Yes Cloud

Yes Cloud is the server the app unlocks against, and it is part of `server/main.mjs`: no other application, no separate build. `server/cloud.mjs` holds its API (auth key, sessions, saved designs, releases and the admin panel), `server/store.mjs` its SQLite tables, and it answers under `/cloud`. In development start it beside Vite, which proxies `/cloud` there:

```bash
PORT=8787 npm run cms:dev                   # the server on http://127.0.0.1:8787
YES_API=http://127.0.0.1:8787 npm run dev    # editor on http://localhost:1420, proxies /api and /cloud
```

With no `DATA_DIR` it keeps its database in `./data/db/yes.db`, so a local run starts empty and keeps its saved designs. The server reads `AUTH_KEY` from the root `.env`; type it once on the unlock screen. There is no account to create. `/cloud/admin` opens with the same key.

## What the CI builds

Every push to `main` (and **Actions ▸ CI ▸ Run workflow**) builds Yes for Windows and Android, plus the container image, each in its own job, none waiting for another. Open the run and download what you need under **Artifacts**:

| Artifact        | Job                         | What it is                                                                                                                                                        |
| --------------- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `yes-windows`   | Windows app (portable .exe) | The portable Windows executable, named `Yes-<version>-windows-x64.exe`                                                                                             |
| `yes-android`   | Android app (signed APK)    | A signed APK for a tablet or phone; it installs beside the desktop app                                                                                             |
| container image | Container image             | `ghcr.io/<owner>/your-embroidery-software:latest` (also `:main` and `:sha-<short>`), run by Dokploy or `docker-compose.yml`                                          |

The Android job and the build stage of the container image run in a toolchain image published on GitHub Container Registry (`ghcr.io/<owner>/your-embroidery-software-builder-android` and `…-builder`). It holds Node 22, Rust with the WebAssembly and Android targets, wasm-bindgen 0.2.130, JDK 17, the Android SDK and the NDK. The `builder` job builds it from `docker/ci-builder.Dockerfile` when its tag (a short hash of that file) is not on the registry yet, so a normal run only checks and pulls it. Edit that Dockerfile to publish new toolchain images. The Windows job cannot use the image: GitHub's Windows runners do not run Linux containers, so that job installs its toolchain and builds on Windows.

The Windows job builds with `npx tauri build --no-bundle`: it produces the portable `.exe`, not an installer. `npm run desktop:build` builds the local installers (NSIS on Windows) when you need one. The CI does not hold a Windows code-signing certificate, so the portable executable is unsigned (see below).

The Android job generates the mobile project (`src-tauri/gen/android`) in the runner, so no Android scaffolding is committed. It builds one APK for every architecture with the Tauri CLI's SDK 37 and NDK 29.0.13846066, on JDK 17. Before the build it makes sure the generated manifest carries `android.permission.INTERNET`: the phone dials the embroidery machine itself, over its own Wi-Fi, so the APK cannot reach a machine without it.

**Nothing here needs an administrator.** The portable Windows build runs from the folder it is unpacked into; the local NSIS installer from `npm run desktop:build` installs for the current user (`bundle.windows.nsis.installMode` is `currentUser` in `src-tauri/tauri.conf.json`), so it never raises an elevation prompt; the bridge for the browser build listens on `127.0.0.1` only, which Windows Firewall does not ask about; and the APK asks for `INTERNET`, which every phone grants at install time. There is no MSI: a Windows Installer package is per-machine and would need an administrator, so the CI does not build one.

## Publishing an update

Every build has one name, made by `scripts/release-name.mjs` (its rules are checked by `npm test`):

| Platform | Name                                           |
| -------- | ---------------------------------------------- |
| Windows  | `Yes-<version>-windows-x64.exe` (portable)    |
| Android  | `Yes-<version>-android.apk` (signed)          |
| Others   | `Yes-<version>-ios.ipa`, `…-macos.dmg`, `…-linux.AppImage` |

The same name is used on the GitHub Release, in the server's release folder and in the admin panel, so a build is recognised wherever it is.

**A release publishes itself to the app.** When a push to `main` has entries under `[Unreleased]` in `CHANGELOG.md`:

1. Bump `version` in `src-tauri/tauri.conf.json` and add the change to `CHANGELOG.md`. The release tag, the shell's `getVersion()` and the update check all read that version.
2. Push. The CI builds the portable Windows app, builds and signs the Android APK, makes the GitHub Release `v<version>` with them (and `SHA256SUMS.txt`), deploys the server, and then publishes both builds to the server's releases.
3. Devices are offered the update on their next start, and under **Help ▸ Check for updates…**. A version answered "Later" is offered again once the phone or computer restarts the next day.

An automatic build (no changelog entries, tag `v<version>-build.<n>`) goes to GitHub and the run's artifacts only: it is never offered to devices.

### What the CI needs to publish to the app

Set these under **Settings ▸ Secrets and variables ▸ Actions**:

| Kind     | Name            | What it is                                                               |
| -------- | --------------- | ------------------------------------------------------------------------ |
| Variable | `YES_SERVER_URL` | the server's public address, such as `https://embroidery.yourwebpage.ca` |

The server reads the newest official GitHub Release of `Your-Web-Page/your-embroidery-software` and stores its Windows and Android builds. The publish step only needs the server's address, asks for a sync, and then checks the public feed until both platforms offer the new version. It needs no key of its own, so a missing or wrong key cannot leave every device without an update.

The reverse proxy in front of the server (Cloudflare) refuses request bodies over 100 MB, and the current Windows and Android builds are larger, so the server downloads the file itself.

### Manual upload

In the admin panel (`https://<your-server>/cloud/admin`) ▸ **App releases**, choose the build; it is published on upload. The file's extension says the platform (`.exe` Windows, `.apk` Android) and its name gives the version when the field is empty. Uploading a version again replaces it; **Unpublish** keeps a build in the folder without offering it.

A build can be uploaded through the panel only when it is smaller than the proxy's body limit (100 MB on Cloudflare's free plan). To import a larger build by hand, an administrator signed in to the panel sends its GitHub Release download link to `/cloud/releases/import` with `{"url": "https://github.com/<owner>/<repo>/releases/download/<tag>/<file>", "platform": "windows", "version": "0.3.9"}`. The answer names a job; `GET /cloud/releases/import/<job>` says when the build is stored. `POST /cloud/releases/sync` does the same for the newest official release and needs no key.

### How the app updates itself

The app checks on launch and under **Help ▸ Check for updates…** in the app itself, not only in a browser:

- **Windows**: the new `.exe` downloads first (the dialog shows its progress), then Yes closes, puts the new build in the old one's place — so shortcuts, the taskbar pin and "Open with" keep working — and opens again. The design on screen is already in the autosave. If the new build will not go in its place, the old one stays.
- **Android**: the APK downloads, is checked against the key this app was signed with, and Android's installer asks to update. A build signed with another key is refused with an explanation. Allow installing from Yes the first time Android asks.

Both always show the system's own prompt: nothing installs silently. A page in a browser is already the newest build, so there the dialog saves the file itself, with its progress (Chromium asks where to save it; other browsers start their own download), and the user opens it; it does not open a second tab or page to download.

## Windows portable build (CI)

The Windows job in the **CI** workflow builds the portable app and uploads it:

- **Actions ▸ CI ▸ Run workflow** runs `npx tauri build --no-bundle`, stages the executable as `Yes-<version>-windows-x64.exe` with `scripts/release-name.mjs`, and uploads the `yes-windows` artifact.
- A tag such as `v0.3.4` builds it in the same run; the **GitHub Release** job attaches the `.exe` and `SHA256SUMS.txt` to the release. The tag must match the version in `src-tauri/tauri.conf.json`.
- The executable is **not code-signed** in CI. Windows SmartScreen may warn on first download until the file has reputation; an EV certificate avoids that warning. To ship a signed installer, sign it in your own release process or build it locally with `npm run desktop:build` and your certificate.
- The portable build needs Windows 10 or 11 with the WebView2 runtime (Windows 11 includes it). Unpack it in a folder you can write to and run `Yes.exe`; it keeps its settings and autosave on that device.

The publish job publishes the same portable `.exe` to the app's own update feed after a versioned release, and the Android APK beside it.

The app's icons come from `src-tauri/icons/icon.png`, the desktop mark. `npx tauri icon` keeps the source's tile in the Android foreground layer, so the launcher drew a white ring around it. The Android set in `src-tauri/icons/android` is drawn from `icon.png` instead: the white thread mark alone, on a transparent canvas at 60% size, for `ic_launcher_foreground.png`; `icon.png` itself for `ic_launcher.png`; and the mark on a navy disc for `ic_launcher_round.png`. The adaptive background in `values/ic_launcher_background.xml` is `#121831`.

`npx tauri android init` writes the Tauri template's own launcher icon (a cyan and yellow mark) into `src-tauri/gen/android/app/src/main/res`, and it does not read `src-tauri/icons/android`. That folder is generated on every CI run, so the APK showed the template mark in the phone's installer sheet and on the home screen. `scripts/sync-android-icons.mjs` copies the repository's set over the generated one; the build runs it through `beforeBuildCommand` in `src-tauri/tauri.conf.json`, right after `tauri android init` and before Gradle packs the resources. For a hand-made Android build, run `npx tauri android init`, then `node scripts/sync-android-icons.mjs`, then `npx tauri android build`.

## Tests

```bash
npm test
```

This runs:

- the Rust tests (`cargo test --workspace --exclude yes`);
- the format and lint checks (`npm run lint`): rustfmt and Prettier (`npm run format` lays the code out), ESLint on the UI with React's rules of hooks, and clippy on the engine, with no warnings allowed;
- the TypeScript type check;
- the UI logic checks (`ui/src/lib/*.test.ts`, including the check that nothing with a non-redistributable licence is bundled);
- the wording check (`scripts/check-wording.mjs`) and the design check (`ui/scripts/check-design.mjs`).

The repository stores text files with LF line endings (`.gitattributes`), and `.editorconfig` tells editors the same.

## Contributing

Pull requests are welcome. A few house rules:

- **Describe behaviour in Yes's own words.** Code comments, UI text and docs say what a feature does ("a light net sewn first under the design"), not which other program has something similar. The wording check in `npm test` flags names of other editors and digitizing programs. Machine and thread brands (for formats, hoops and charts), the projects Yes builds on (Ink/Stitch, pystitch …) and research papers are fine.
- **Keep attributions.** Ported code keeps its attribution headers, and new dependencies show up under Help ▸ Licences (`npm run licenses`).
- **Only bundle what everyone may share.** Content under non-commercial or unknown licences does not go into the app.

## Project layout

| Path         | What's in it                                                                                                                                                  |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `crates/yes` | The engine: document model, geometry, stitch generators, plan assembly, optimiser, SVG, digitizer, I/O                                                        |
| `crates/yes` | Embroidery file readers and writers (std only, so it works in WASM)                                                                                           |
| `crates/yes` | WebAssembly bindings, used by the editor's Web Worker                                                                                                         |
| `crates/yes` | The `yes` [command-line tool](Command-Line.md)                                                                                                                |
| `src-tauri`  | The Tauri 2 desktop shell (and mobile scaffolding)                                                                                                            |
| `ui`         | The React + TypeScript editor                                                                                                                                 |
| `ui/public`  | Bundled embroidery fonts, thread charts, licences and AI models                                                                                               |
| `assets`     | The app icon, and `assets/logo` with the logo's source                                                                                                        |
| `docs`       | The [implementation plan](../IMPLEMENTATION_PLAN.md), [algorithm research](../ALGORITHMS_RESEARCH.md), the [density model](../density-model.md) and this wiki |

## Refreshing bundled data

```bash
# the Ink/Stitch embroidery fonts: every one goes in ui/public/fonts/inkstitch
# (pinned to the checkout's commit)
git clone --depth 1 https://github.com/inkstitch/embroidery-fonts ../embroidery-fonts
npm run fonts -- ../embroidery-fonts/src

# the licence list shown under Help → Licences
npm run licenses

# Ink/Stitch thread charts, meander tiles and command symbols, and the Embroidery Nerds
# thread charts; pin with INKSTITCH_SHA=<commit> EN_SHA=<commit> to rebuild from the
# same upstream commits
npm --prefix ui run inkstitch

# the digitizer's AI models (downloaded and cached, not committed; also runs before every build)
npm --prefix ui run models
```

## The logo

The logo is a white thread spiral with a pink-to-violet needle on a navy tile (`#121831`), with the word "filum" in teal below. The thread starts at the lower left, runs up and over the top, then curls into a loop that spirals inward; the needle comes in from the upper right and rests in the middle of the loop. It is drawn on the same 24 px grid and stroke rules as the app's icons (`ui/src/icons/stitch.ts`). `assets/logo/yes_logo.py` holds the geometry and writes the SVGs; the PNGs are rendered from the SVGs.

```bash
python assets/logo/yes_logo.py
cp assets/logo/yes-icon.svg assets/icon.svg
cp assets/logo/yes-icon.svg ui/public/icon.svg
cp assets/logo/yes-icon.svg ui/public/favicon.svg
npx tauri icon assets/logo/yes-icon-1024.png -o src-tauri/icons --ios-color "#121831"
```

The Android set is then drawn from the same SVG: the mark alone for `ic_launcher_foreground.png`, the full icon for `ic_launcher.png`, and the mark on a navy disc for `ic_launcher_round.png`. The iOS icons come from a full-bleed square copy of the icon, so the tile's rounded corners do not leave a seam.

`ui/public/icon.svg` is the in-app mark (menu bar, unlock screen). `ui/public/favicon.svg`, which `ui/index.html` loads as the browser tab's icon, is the same file: the browser tab, the app window, the Android launcher and the desktop all show the same thread mark on the navy tile.

## The screenshots

The README and wiki screenshots come from `docs/tools/screenshots.mjs`. It drives the dev server with Playwright, so the pictures can be retaken whenever the UI changes:

```bash
npm run dev    # in one terminal
mkdir -p /tmp/shots && (cd /tmp/shots && npm i playwright@1 && npx playwright install chromium)
NODE_PATH=/tmp/shots/node_modules node docs/tools/screenshots.mjs            # all of them
NODE_PATH=/tmp/shots/node_modules node docs/tools/screenshots.mjs export     # just one
```

It needs ImageMagick (`magick`) and `rsvg-convert`. The digitizer shots use the test picture `docs/tools/cactus.svg`.

## Mobile

`npm run android:dev` and `npm run ios:dev` are wired up through Tauri. The mobile project is generated on demand: run `npx tauri android init` once (it writes `src-tauri/gen/android`, which is not committed), then `npm run android:dev` with a device or emulator attached. iOS needs a Mac and `npx tauri ios init`. The CI generates the Android project the same way and uploads a debug APK with every push to `main`. Mobile is still experimental.
