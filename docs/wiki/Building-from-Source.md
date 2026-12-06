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
- **Node.js 22.23.5** or newer (the editor itself still builds on Node 20; the Payload CMS it signs in to needs 22.23.5+)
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

`npm run build:web` builds the browser version into `ui/dist`, ready to serve through the Yes server (`server/main.mjs`), which also provides `/payload` sign-in. A plain static host has no sign-in server and cannot open the editor.

> **npm and install scripts:** recent npm versions block install scripts unless you allow them. Yes builds fine without them. npm will mention esbuild, protobufjs and tesseract.js, but their scripts are optional.

## Yes Cloud

Yes Cloud is the server the app signs in to: a separate Payload + Next.js application in `cms/`, with its own dependencies and build. Payload 3.94.2 needs Node.js 22.23.5 or newer; the image uses Node 22. The editor reaches it through `/admin`, `/payload` and `/_next`, which `server/main.mjs` proxies to port 3001; in development Vite proxies the same paths (`FILEIUM_CMS`, default `http://127.0.0.1:3001`). See [Yes Cloud](Yes-Cloud.md) for deployment and accounts.

```bash
npm --prefix cms install
cp cms/.env.example cms/.env      # set PAYLOAD_SECRET and the database values
npm --prefix cms run dev          # Payload on http://127.0.0.1:3001
npm run dev                       # editor on http://localhost:1420, proxies /payload
```

The editor opens on a sign-in screen; create the first account there (it becomes the administrator) and use it on later launches.

To build the CMS as the image does:

```bash
PAYLOAD_SECRET=ci-only-placeholder-not-for-serving-0123456789 npm --prefix cms run build
```

`cms/.env` supplies this for the dev and migration commands; the build only needs a value long enough to load the config, and the running container gets the real one from its environment.

`next build` writes a standalone server and `.next/static`; the Dockerfile copies both and starts `server/start.mjs`, which runs Payload and the editor together. `npm --prefix cms run start` does not work with the standalone output: run `node cms/.next/standalone/server.js` instead, with `.next/static` copied beside it and `PAYLOAD_SECRET` set. Use `server/start.mjs` for a real deployment, because it also starts the editor in front and enforces the long, non-example secret.

After changing a collection, generate the TypeScript types and a migration for each database dialect you ship:

```bash
npm --prefix cms run generate:types
cd cms
DATABASE_URL=file:./cms.db npm run payload -- migrate:create add_something
DATABASE_URL=postgresql://user:pass@localhost:5432/yes npm run payload -- migrate:create add_something
```

Migrations are kept in `cms/src/migrations/sqlite` and `cms/src/migrations/postgres`; the adapter picks the matching folder from `DATABASE_URL` and applies the production migration set on start.

## What the CI builds

Every push to `main` (and **Actions ▸ Deploy ▸ Run workflow**) builds all four editions of Yes at once — the browser build, the Android app, the Windows setup and the Windows portable — plus the container image, each in its own job, none waiting for another. Open the run and download what you need under **Artifacts**:

| Artifact                | Job                         | What it is                                                                                                                                                        |
| ----------------------- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `yes-web`               | Browser build               | The editor as static files in a ZIP, for `server/main.mjs` or another host that sends the two headers                                                                |
| `yes-android`           | Android app (debug APK)     | A **debug** APK for a tablet or phone; it installs beside the desktop app, and a store release would need a keystore the CI does not have                           |
| `yes-nsis`              | Windows setup (.exe)        | The installer people double-click (NSIS)                                                                                                                           |
| `yes-portable-unsigned` | Windows portable (unsigned) | `Yes.exe` in a ZIP with no code signature: for testing only, never the download — Windows warns about it                                                             |
| container image         | Container image             | `ghcr.io/<owner>/your-embroidery-software:latest` (also `:main` and `:sha-<short>`), run by Dokploy or `docker-compose.yml`                                          |

The published portable app is not in that list: the **Portable (signed)** workflow builds it, signs it and verifies the signature (see below). It runs on a tag or by hand, and with every push when `PORTABLE_ON_DEPLOY` is `true`.

The Android job generates the mobile project (`src-tauri/gen/android`) in the runner, so no Android scaffolding is committed. It builds one APK for every architecture with the Tauri CLI's SDK 37 and NDK 29.0.13846066, on JDK 17. Before the build it makes sure the generated manifest carries `android.permission.INTERNET`: the phone dials the embroidery machine itself, over its own Wi-Fi, so the APK cannot reach a machine without it.

**Nothing here needs an administrator.** The Windows setup installs for the current user (`bundle.windows.nsis.installMode` is `currentUser` in `src-tauri/tauri.conf.json`), so it never raises an elevation prompt; the portable build runs from the folder it is unpacked into; the bridge for the browser build listens on `127.0.0.1` only, which Windows Firewall does not ask about; and the APK asks for `INTERNET`, which every phone grants at install time. There is no MSI: a Windows Installer package is per-machine and would need an administrator, so the CI does not build one.

## Signed Windows portable build (CI)

The **Portable (signed)** workflow builds the portable Windows app and refuses to publish it unsigned:

- **Actions ▸ Portable (signed) ▸ Run workflow** builds `Yes.exe`, signs it with your code-signing certificate, verifies the signature with `signtool verify /pa`, checks the copy inside the packed ZIP, and uploads `Yes-<version>-windows-x64-portable.zip` with `SHA256SUMS.txt` to the run.
- A tag such as `v0.3.4` does the same and attaches both files to that GitHub Release. The tag must match the version in `src-tauri/tauri.conf.json`.
- A short preflight job checks the tag and the certificate before anything is built; the build job has no secrets, and the signing job uses the `release` environment (add required reviewers there to approve each signing; private repositories need a plan that supports that rule). The unsigned executable is handed between jobs as an internal artifact and is never published as the portable.
- The Deploy workflow builds an unsigned portable on every push as well, under its own `yes-portable-unsigned` artifact, so a build can be tried even when signing is off. That one is not signed and not the download.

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

The logo is an "E" on a deep-teal tile (`#0f766e`, the app's `APP_COLOR` in `ui/src/lib/prefs.ts`). Its stem and three arms are rows of running stitches rather than solid strokes, with a new stitch sewn in across the lower-right corner and a dashed thread run filling the free space below the middle arm, so a letter of type reads as thread too. It is drawn on the same 24 px grid and stroke rules as the app's icons (`ui/src/icons/stitch.ts`). It's built with Grease Pencil in Blender (tested with 5.3) by `assets/logo/yes_logo.py`. That script is the single source of the logo: it holds the stitch geometry, builds the Blender scene, renders the PNG and writes the SVGs.

```bash
blender --background --python assets/logo/yes_logo.py
cp assets/logo/yes-icon.svg assets/icon.svg
cp assets/logo/yes-icon.svg ui/public/icon.svg
npx tauri icon assets/logo/yes-icon-1024.png -o src-tauri/icons
```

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
