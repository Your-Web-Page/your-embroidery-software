// The app releases' file names (server tests: scripts/check-releases.mjs).
//
// One name per build, every time: what the CI publishes, what the GitHub
// release carries, what the admin panel uploads and what a device downloads
// are all the same file name, so a build can be recognised wherever it is and
// a later download of the same version is the same file:
//
//   Yes-<version>-windows-x64.exe    (portable, no installer)
//   Yes-<version>-android.apk        (signed: an unsigned APK cannot replace this copy)
//   Yes-<version>-<platform>.<ext>   iOS, macOS and Linux too
//
// The CI asks for be a build's name: `node scripts/release-name.mjs windows`.

import { readFileSync, realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const PLATFORMS = ["android", "ios", "windows", "macos", "linux"];

/** The extension a platform's build has (the admin panel accepts these). */
export const EXTENSIONS = { android: "apk", windows: "exe", ios: "ipa", macos: "dmg", linux: "AppImage" };

/** What a build of the platform is, in the panel's words: "APK" for a phone, "EXE" for Windows. */
export const LABELS = { android: "APK", windows: "EXE", ios: "IPA", macos: "DMG", linux: "AppImage" };

/** The platform name in a release's file name (Windows builds are x64). */
export const PLATFORM_NAMES = { android: "android", windows: "windows-x64", ios: "ios", macos: "macos", linux: "linux" };

/** A version as a file can carry it: 0.3.4, 1.0.0-beta.2. */
export const VERSION_PATTERN = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z]+(?:\.[0-9A-Za-z]+)*)?$/;

/** Whether a version can be a release tag and a file name. */
export const validVersion = (version) => VERSION_PATTERN.test(String(version ?? "").trim());

/**
 * A release's file name. `version` has its leading v taken off (a tag is
 * v0.3.4, the app reports 0.3.4), and the extension comes from the platform,
 * never from what was uploaded, so the same build is named the same way
 * however it arrives. Null when the version or platform is not one a build can have.
 */
export function releaseName(platform, version) {
  if (!PLATFORMS.includes(platform)) return null;
  const clean = String(version ?? "")
    .trim()
    .replace(/^v/i, "");
  if (!validVersion(clean)) return null;
  return `Yes-${clean}-${PLATFORM_NAMES[platform]}.${EXTENSIONS[platform]}`;
}

/** What a version is called in GitHub Releases: the version, with any v taken off. */
export const tagOfVersion = (version) =>
  String(version ?? "")
    .trim()
    .replace(/^v/i, "");

/** The version a file name was given with (for a build uploaded by hand). */
export function versionInName(name) {
  const found = /^Yes-v?(\d+\.\d+\.\d+(?:-[0-9A-Za-z.]+)?)-/i.exec(String(name ?? ""));
  return found ? found[1] : "";
}

// `node scripts/release-name.mjs windows [version]`: the name the CI gives a build
// of this run (the version in src-tauri/tauri.conf.json, unless one is passed).
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [platform, given] = process.argv.slice(2);
  const version = given || JSON.parse(readFileSync(new URL("../src-tauri/tauri.conf.json", import.meta.url), "utf8")).version;
  const name = releaseName(platform, version);
  if (!name) {
    console.error(`No build is named for ${platform} ${version}.`);
    process.exit(1);
  }
  console.log(name);
}
