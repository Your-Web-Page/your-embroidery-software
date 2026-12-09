// The app releases' one naming rule (scripts/release-name.mjs): run with the
// other checks (npm test, after check-docs.mjs). It also reads the files that
// must use it (CI, the server, the editor's update check) so a name cannot
// drift away from the build it names.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(join(root, path), "utf8");
import { EXTENSIONS, PLATFORMS, releaseName, tagOfVersion, validVersion, versionInName } from "./release-name.mjs";
import { githubReleaseAsset } from "../server/cloud.mjs";

let failures = 0;
const check = (ok, name) => {
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}`);
};

check(releaseName("windows", "0.3.4") === "Yes-0.3.4-windows-x64.exe", "a Windows build is Yes-<version>-windows-x64.exe");
check(releaseName("android", "0.3.4") === "Yes-0.3.4-android.apk", "an Android build is Yes-<version>-android.apk");
check(releaseName("android", "v0.4.0") === "Yes-0.4.0-android.apk", "a tag's v is dropped from the file name");
check(releaseName("android", "0.4.0-beta.2") === "Yes-0.4.0-beta.2-android.apk", "a pre-release keeps its suffix");
check(
  releaseName("ios", "1.0.0") === "Yes-1.0.0-ios.ipa" && releaseName("linux", "1.0.0") === "Yes-1.0.0-linux.AppImage",
  "the other platforms are named the same way",
);
check(releaseName("watch", "1.0.0") === null, "no build is named for an unknown platform");
check(releaseName("windows", "1.0") === null && releaseName("windows", "latest") === null, "a version that is not numbers has no file name");
check(validVersion("0.3.4") && !validVersion("0.3") && !validVersion("v0.3.4"), "a version is three numbers, with no tag's v");
check(versionInName("Yes-0.3.5-android.apk") === "0.3.5", "a CI-named file says its version");
check(versionInName("app-release.apk") === "", "an unnamed file says no version");
check(tagOfVersion("v0.3.4") === "0.3.4", "the tag and the version differ only by the v");
const releaseLink = "https://github.com/Your-Web-Page/your-embroidery-software/releases/download/v0.3.8/Yes-0.3.8-windows-x64.exe";
check(githubReleaseAsset(releaseLink)?.filename === "Yes-0.3.8-windows-x64.exe", "a GitHub release download is an importable build");
check(githubReleaseAsset("http://github.com/o/r/releases/download/v1/a.exe") === null, "an import link must be https");
check(githubReleaseAsset("https://example.com/o/r/releases/download/v1/a.exe") === null, "an import link on another host is refused");
check(
  githubReleaseAsset("https://github.com/o/r/releases/download/v1/..%2F..%2Fetc%2Fpasswd") === null,
  "an import link cannot climb out of the release's folder",
);

const version = JSON.parse(read("src-tauri/tauri.conf.json")).version;
check(validVersion(version), `the shell's version (${version}) makes a release name`);

// The files that decide a build's name all use the one rule.
const ci = read(".github/workflows/ci.yml");
check(ci.includes("scripts/release-name.mjs"), "CI names the builds with the rule");
check(!/Yes-\$\{TAG\}-/.test(ci), "CI no longer names builds by the tag");
const cloud = read("server/cloud.mjs");
check(cloud.includes("releaseName(") && cloud.includes("../scripts/release-name.mjs"), "the server stores each build under the rule's name");
const editor = read("ui/src/lib/updateCheck.ts");
check(editor.includes("latestUrl("), "the editor asks for the newest build by version");
check(Object.keys(EXTENSIONS).length === PLATFORMS.length, "every platform has its extension");

console.log(failures ? `${failures} failed` : "all passed");
process.exit(failures ? 1 : 0);
