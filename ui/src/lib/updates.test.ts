// Update checks in Node: version order, platform names, and the release the
// server's answer becomes. The network, the shell and the dialog are not
// touched, so this runs with the rest of the lib checks.

import { existsSync, readFileSync } from "node:fs";
import { compareVersions, feedUrl, formatSize, latestUrl, pickRelease, platformOf, releaseFileUrl, releaseFileName, standardName, toRelease } from "./updates";

const check = (ok: boolean, name: string) => {
  if (!ok) throw new Error(name);
  console.log(`ok   ${name}`);
};

check(compareVersions("0.3.5", "0.3.4") > 0, "a later patch is newer");
check(compareVersions("0.3.4", "0.3.4") === 0, "the same version is equal");
check(compareVersions("v0.4.0", "0.3.9") > 0, "a leading v is ignored");
check(compareVersions("0.10.0", "0.9.9") > 0, "10 is more than 9, not less");
check(compareVersions("1.0", "1.0.0") === 0, "a missing part counts as zero");
check(compareVersions("0.4.0-beta.2", "0.4.0") === 0, "a pre-release compares as its release");
check(compareVersions("0.3.4", "0.3.5") < 0, "an older version is older");

check(platformOf("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36") === "android", "an Android phone is Android");
check(platformOf("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Edg/131") === "windows", "a Windows computer is Windows");
check(platformOf("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)") === "macos", "a Mac is macOS");
check(platformOf("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)") === "ios", "an iPhone is iOS");
check(platformOf("Mozilla/5.0 (X11; Linux x86_64)") === "linux", "a Linux computer is Linux");

const doc = {
  version: "v0.4.0",
  platform: "android",
  notes: "Faster save, and the hoop guide no longer overlaps the ruler.",
  filename: "Yes 0.4.0.apk",
  filesize: 12.5 * 1024 * 1024,
  createdAt: "2026-12-01T10:00:00.000Z",
};
const release = toRelease(doc, "https://yes.example/");
check(release?.version === "v0.4.0", "the uploaded version is kept as written");
check(release?.url === "https://yes.example/payload/releases/file/Yes%200.4.0.apk", "the download URL is the file route, name encoded");
check(feedUrl("https://yes.example/", "android").startsWith("https://yes.example/payload/releases?"), "the feed asks the releases collection");
check(feedUrl("https://yes.example", "android").includes("where%5Bplatform%5D%5Bequals%5D=android"), "the feed asks for this platform");
check(feedUrl("https://yes.example", "android").includes("where%5Bpublished%5D%5Bequals%5D=true"), "the feed asks only for published builds");
check(
  releaseFileUrl("https://yes.example", "Yes 0.4.0.apk") === "https://yes.example/payload/releases/file/Yes%200.4.0.apk",
  "a build's file URL is the collection's file route",
);
check(releaseFileName(release!) === "Yes 0.4.0.apk", "a downloaded build keeps the server's file name");
check(
  releaseFileName({ ...release!, url: "https://yes.example/payload/releases/file/" }) === "Yes-0.4.0-android.apk",
  "a download address without a name uses the standard name",
);
check(!releaseFileName({ ...release!, url: "https://yes.example/a%2F..%2Frun.apk" }).includes("/"), "a downloaded file name cannot carry a path");
check(release?.size === 12.5 * 1024 * 1024, "the file size comes from the upload");
check(release?.uploaded === "2026-12-01T10:00:00.000Z", "the upload date comes from the upload");
check(release?.notes.startsWith("Faster save") === true, "the notes come from the upload");
check(release?.platform === "android", "the platform comes from the upload");
check(toRelease({ ...doc, filename: "" }, "https://yes.example") === null, "a release without a file is not a release");
check(toRelease({ ...doc, version: "" }, "https://yes.example") === null, "a release without a version is not a release");
check(toRelease({ ...doc, platform: "watch" }, "https://yes.example") === null, "a release for no known platform is not offered");
check(formatSize(12.5 * 1024 * 1024) === "12.5 MB", "sizes read in megabytes");
check(formatSize(800 * 1024) === "800 KB", "small sizes read in kilobytes");
check(formatSize(0) === "", "an unknown size says nothing");
check(
  latestUrl("https://yes.example/", "windows") === "https://yes.example/payload/releases/latest?platform=windows",
  "the newest build is asked for by platform",
);
check(standardName("0.4.0", "windows") === "Yes-0.4.0-windows-x64.exe", "the standard Windows build name");
check(standardName("v0.4.0", "android") === "Yes-0.4.0-android.apk", "the standard Android build name");
// two copies of one version: the standard-named one is the build a device takes
const oldName = { ...doc, filename: "1a2b3c4d5e6f7a8b-Yes.apk", version: "0.4.0" };
const standard = { ...doc, filename: "Yes-0.4.0-android.apk", version: "0.4.0" };
check(
  pickRelease([oldName, standard], "https://yes.example", "android", "Yes-0.4.0-android.apk")?.url.endsWith("Yes-0.4.0-android.apk") === true,
  "the standard-named copy wins a tie",
);
check(
  pickRelease([oldName, standard], "https://yes.example", "android")?.url.endsWith("1a2b3c4d5e6f7a8b-Yes.apk") === true,
  "without a preference the first listed wins a tie",
);
check(
  pickRelease([doc, { ...doc, version: "0.5.0", filename: "Yes-0.5.0-android.apk" }], "https://yes.example", "android")?.version === "0.5.0",
  "the newest version is picked, not the last upload",
);
check(pickRelease([doc], "https://yes.example", "windows") === null, "another platform's builds are not offered");
check(pickRelease([], "https://yes.example", "android") === null, "no builds is no offer");
// The server and this file must know the same platforms: one added to the
// server alone would never be offered, and one renamed here alone would never
// match a row. The server takes them from the release-name rules, which the
// server's own test (scripts/check-releases.mjs) covers.
const at = (path: string) => (existsSync(`../${path}`) ? `../${path}` : path);
const cloud = readFileSync(at("server/cloud.mjs"), "utf8");
check(cloud.includes("PLATFORMS"), "the server names builds by the release-name rules");
const rules = readFileSync(at("scripts/release-name.mjs"), "utf8");
const platforms = /export const PLATFORMS = \[([^\]]*)\]/.exec(rules)?.[1] ?? "";
for (const platform of ["android", "ios", "windows", "macos", "linux"]) check(platforms.includes(`"${platform}"`), `the server knows ${platform} builds`);
check(cloud.includes('if (head === "releases")'), "the server serves the releases the feed asks for");
check(cloud.includes('rest[0] === "latest"'), "the server has the newest-build route the update check reads");
console.log("all passed");
