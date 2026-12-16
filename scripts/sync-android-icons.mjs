// Put the app's Android launcher icon into the Android project that Tauri
// generates.
//
// `tauri android init` writes the Android project into src-tauri/gen/android,
// which is not in the repository, so the CI makes it again on every run. The
// project comes from the Tauri template, and its launcher icon is the template's
// own mark (a cyan and yellow "8" on a light circle). The CLI does not read
// src-tauri/icons/android, so the APK shipped that mark instead of the app icon,
// and the phone showed it in the installer sheet.
//
// This script copies the icon set that is in the repository over the generated
// one. `tauri build` runs it after `tauri android init` and before Gradle packs
// the resources (build.beforeBuildCommand in src-tauri/tauri.conf.json). When
// the Android project is not there (a desktop build), it does nothing.
//
//   npx tauri android init && npx tauri android build     the whole sequence
//   node scripts/sync-android-icons.mjs                   only the icons

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = path.join(root, "src-tauri", "icons", "android");
const res = path.join(root, "src-tauri", "gen", "android", "app", "src", "main", "res");

if (!fs.existsSync(src)) {
  console.log("No src-tauri/icons/android folder, so the generated icons stay.");
  process.exit(0);
}

if (!fs.existsSync(res)) {
  console.log("The Android project is not generated, so there is nothing to copy the icons into.");
  process.exit(0);
}

fs.cpSync(src, res, { recursive: true, force: true });

// The adaptive icon reads the foreground layer and the background colour, and
// both are now the app's: the white thread mark and the peach theme's #0b0503.
console.log(`Copied the Android icon set into ${path.relative(root, res)}.`);
