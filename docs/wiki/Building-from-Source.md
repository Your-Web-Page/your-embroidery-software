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
npm install && npm --prefix ui install   # JavaScript dependencies
npm run wasm                             # Rust engine → ui/src/wasm/pkg
npm run dev                              # editor in the browser: http://localhost:1420
npm run desktop:dev                      # desktop app with live reload
npm run desktop:build                    # release build and installers
```

`npm run desktop:build` writes its output to `target/release/`:

- the app itself, `yes`
- the installers, under `bundle/`. On Linux these are `deb/`, `rpm/` and `appimage/`. To build the AppImage, Tauri downloads `linuxdeploy` the first time.

`npm run build:web` builds the browser version into `ui/dist`, ready to serve through the Yes server (`server/main.mjs`), which also provides the accounts and saved designs under `/payload`. A plain static host has no sign-in server and cannot open the editor.

> **npm and install scripts:** recent npm versions block install scripts unless you allow them. Yes builds fine without them. npm will mention esbuild, protobufjs and tesseract.js, but their scripts are optional.

## Yes Cloud

Yes Cloud is the server the app signs in to, and it is part of `server/main.mjs`: no other application, no separate build. `server/cloud.mjs` holds its API (accounts, sessions, saved designs, releases and the admin panel), `server/store.mjs` its SQLite tables, and it answers under `/payload`. In development start it beside Vite, which proxies `/payload` there:

```bash
PORT=8787 npm run cms:dev                   # the server on http://127.0.0.1:8787
YES_API=http://127.0.0.1:8787 npm run dev    # editor on http://localhost:1420, proxies /api and /payload
```

With no `DATA_DIR` it keeps its database in `./data/db/yes.db`, so a local run starts empty and keeps its accounts. The editor opens on a sign-in screen; create the first account there (it becomes the administrator) and use it on later launches. `/payload/admin` is the panel.

A database an earlier version kept in `cms/` (Payload's `payload.db`) is brought over with `node server/import-old.mjs path/to/payload.db`; its accounts need a new password (see [Yes Cloud](Yes-Cloud.md#moving-from-an-older-server)).

## What the CI builds

Every push to `main` (and **Actions ▸ Deploy ▸ Run workflow**) builds Yes for the browser, Android and Windows, plus the container image, each in its own job, none waiting for another. Open the run and download what you need under **Artifacts**:

| Artifact                | Job                         | What it is                                                                                                                                                        |
| ----------------------- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `yes-web`               | Browser build               | The editor as static files in a ZIP, for `server/main.mjs` or another host that sends the two headers                                                                |
| `yes-android`           | Android app (debug APK)     | A **debug** APK for a tablet or phone; it installs beside the desktop app, and a store release would need a keystore the CI does not have                           |
| `yes-nsis`              | Windows setup (.exe)        | The installer people double-click (NSIS)                                                                                                                           |
| container image         | Container image             | `ghcr.io/<owner>/your-embroidery-software:latest` (also `:main` and `:sha-<short>`), run by Dokploy or `docker-compose.yml`                                          |

The Windows portable app is the signed one: the **Portable (signed)** workflow builds it, signs it and verifies the signature (see below). It runs on a tag or by hand, and with every push when `PORTABLE_ON_DEPLOY` is `true`. The deploy builds no unsigned copy, so a push carries one Windows app only.

The Android job generates the mobile project (`src-tauri/gen/android`) in the runner, so no Android scaffolding is committed. It builds one APK for every architecture with the Tauri CLI's SDK 37 and NDK 29.0.13846066, on JDK 17. Before the build it makes sure the generated manifest carries `android.permission.INTERNET`: the phone dials the embroidery machine itself, over its own Wi-Fi, so the APK cannot reach a machine without it.

**Nothing here needs an administrator.** The Windows setup installs for the current user (`bundle.windows.nsis.installMode` is `currentUser` in `src-tauri/tauri.conf.json`), so it never raises an elevation prompt; the portable build runs from the folder it is unpacked into; the bridge for the browser build listens on `127.0.0.1` only, which Windows Firewall does not ask about; and the APK asks for `INTERNET`, which every phone grants at install time. There is no MSI: a Windows Installer package is per-machine and would need an administrator, so the CI does not build one.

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
2. Push. The CI builds and signs the two builds, makes the GitHub Release `v<version>` with them (and `SHA256SUMS.txt`), deploys the server, and then publishes both builds to the server's releases.
3. Devices are offered the update on their next start, and under **Help ▸ Check for updates…**. A version answered "Later" is offered again once the phone or computer restarts the next day.

An automatic build (no changelog entries, tag `v<version>-build.<n>`) goes to GitHub and the run's artifacts only: it is never offered to devices.

### What the CI needs to publish to the app

Set these under **Settings ▸ Secrets and variables ▸ Actions**:

| Kind     | Name            | What it is                                                               |
| -------- | --------------- | ------------------------------------------------------------------------ |
| Variable | `YES_SERVER_URL` | the server's public address, such as `https://embroidery.yourwebpage.ca` |
| Secret   | `YES_API_KEY`    | the server's `API_KEY`: the same long random string                       |

The key, not an account, does the upload: set `API_KEY` (any long random string, `openssl rand -base64 32`) in the server's environment, and the same value as the `YES_API_KEY` secret. The key may only publish, change and delete builds; it cannot sign in to the panel or read anyone's designs. Without `API_KEY` on the server, or without these two, the publish step says so and skips: the release is on GitHub, and the builds are uploaded by hand in the admin panel instead.

The publish step signs in like the panel (`POST /payload/users/login` with the account's token) and posts each build to `/payload/admin/releases` with `Accept: application/json`. The version comes from the release tag and the platform from the file, so the file's name is all the step has to get right.

### Manual upload

In the admin panel (`https://<your-server>/payload/admin`) ▸ **App releases**, choose the build; it is published on upload. The file's extension says the platform (`.exe` Windows, `.apk` Android) and its name gives the version when the field is empty. Uploading a version again replaces it; **Unpublish** keeps a build in the folder without offering it.

### How the app updates itself

The app checks on launch and under **Help ▸ Check for updates…** in the app itself, not only in a browser:

- **Windows**: the new `.exe` downloads first (the dialog says it is updating), then Yes closes, puts the new build in the old one's place — so shortcuts, the taskbar pin and "Open with" keep working — and opens again. The design on screen is already in the autosave. If the new build will not go in its place, the old one stays.
- **Android**: the APK downloads, is checked against the key this app was signed with, and Android's installer asks to update. A build signed with another key is refused with an explanation. Allow installing from Yes the first time Android asks.

Both always show the system's own prompt: nothing installs silently. A page in a browser is already the newest build, so there the button downloads the file instead.

## Signed Windows portable build (CI)

The **Portable (signed)** workflow builds the portable Windows app and refuses to publish it unsigned:

- **Actions ▸ Portable (signed) ▸ Run workflow** builds `Yes.exe`, signs it with your code-signing certificate, verifies the signature with `signtool verify /pa`, checks the copy inside the packed ZIP, and uploads `Yes-<version>-windows-x64-portable.zip` with `SHA256SUMS.txt` to the run.
- A tag such as `v0.3.4` does the same and attaches both files to that GitHub Release. The tag must match the version in `src-tauri/tauri.conf.json`.
- A short preflight job checks the tag and the certificate before anything is built; the build job has no secrets, and the signing job uses the `release` environment (add required reviewers there to approve each signing; private repositories need a plan that supports that rule). The unsigned executable is handed between jobs as an internal artifact and is never published as the portable.
- The Deploy workflow adds that signed portable to a push when `PORTABLE_ON_DEPLOY` is `true` and the signing secrets are set; it builds no unsigned copy.

Add these repository secrets under **Settings ▸ Secrets and variables ▸ Actions**:

| Secret                    | What it is                                                       |
| ------------------------- | ---------------------------------------------------------------- |
| `WINDOWS_CERT_PFX_BASE64` | Your Authenticode code-signing certificate (PFX), base64-encoded |
| `WINDOWS_CERT_PASSWORD`   | The PFX password                                                 |

Optionally set the repository variable `WINDOWS_CERT_SUBJECT` to text that must appear in the certificate's subject (your company name); a different certificate then fails the run instead of publishing under the wrong name. Set `PORTABLE_ON_DEPLOY` to `true` to build the signed portable with every push to `main` (the Deploy workflow skips it otherwise).

To make the base64 value in PowerShell:

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("yes.pfx")) | Set-Clipboard
```

A missing or unusable certificate fails the preflight before anything is built, and a failed signature stops the run before the ZIP is written. Use an exportable PFX: certificates held on a hardware token cannot be read by the workflow. The ZIP needs Windows 10 or 11 with the WebView2 runtime (Windows 11 includes it). A standard code-signing certificate may still show a SmartScreen warning until the download has reputation; an EV certificate is recognised immediately.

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
- **Only bundle what everyone may share.** Content under non-commercial or unknown licences goes into an optional download (`ui/public/downloads/`), not into the app.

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
# the Ink/Stitch embroidery fonts: bundled when their licence allows it,
# the rest listed in ui/public/downloads/nc-fonts.json (pinned to the checkout's commit)
git clone --depth 1 https://github.com/inkstitch/embroidery-fonts ../embroidery-fonts
npm run fonts -- ../embroidery-fonts/src

# the licence list shown under Help → Licences
npm run licenses

# Ink/Stitch thread charts, meander tiles and command symbols, and the Embroidery Nerds
# download manifest (ui/public/downloads/embroiderynerd-charts.json); pin with
# INKSTITCH_SHA=<commit> EN_SHA=<commit> to rebuild from the same upstream commits
npm --prefix ui run inkstitch

# the digitizer's AI models (downloaded and cached, not committed; also runs before every build)
npm --prefix ui run models
```

## The logo

The logo is an "E" on a deep-teal tile (`#0f766e`, the app's `APP_COLOR` in `ui/src/lib/prefs.ts`). Its stem and three arms are rows of running stitches rather than solid strokes, with a needle standing on the bottom arm's end, so a letter of type reads as thread too. It is drawn on the same 24 px grid and stroke rules as the app's icons (`ui/src/icons/stitch.ts`). It's built with Grease Pencil in Blender (tested with 5.3) by `assets/logo/yes_logo.py`. That script is the single source of the logo: it holds the stitch geometry, builds the Blender scene, renders the PNG and writes the SVGs.

```bash
blender --background --python assets/logo/yes_logo.py
cp assets/logo/yes-icon.svg assets/icon.svg
cp assets/logo/yes-icon.svg ui/public/icon.svg
cp assets/logo/yes-icon-32.svg ui/public/favicon.svg
npx tauri icon assets/logo/yes-icon-1024.png -o src-tauri/icons
```

`ui/public/icon.svg` is the in-app mark (menu bar, sign-in screen). `ui/public/favicon.svg`, which `ui/index.html` loads as the browser tab's icon, is the same mark drawn larger on the tile so it still reads at 16 px.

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
