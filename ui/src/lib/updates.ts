// The rules of the update check, kept away from the network and the shell so
// Node tests them (lib/updates.test.ts): which platform this copy runs on, how
// versions compare, and what one release in the server's answer means
// (server/cloud.mjs, which lists and serves the releases).

/** The platforms builds are uploaded for, named as the releases collection names them. */
import { memGet, memSet } from "./memory";

export type UpdatePlatform = "android" | "ios" | "windows" | "macos" | "linux";

export interface AppRelease {
  /** The version the build reports, as written in the admin panel. */
  version: string;
  platform: UpdatePlatform;
  /** What changed, shown in the dialog. */
  notes: string;
  /** Where the installer downloads from: the server's releases file route. */
  url: string;
  /** Bytes, when the server knows; 0 otherwise. */
  size: number;
  /** When the build was uploaded (an ISO date, or empty). */
  uploaded: string;
}

export interface UpdateCheck {
  /** The version this copy reports. */
  current: string;
  /** The newer build to offer, or null when this copy is the newest one. */
  release: AppRelease | null;
}

/** One published build, as the server's releases list returns it. */
export interface ReleaseDoc {
  version?: string | null;
  platform?: string | null;
  notes?: string | null;
  filename?: string | null;
  filesize?: number | null;
  createdAt?: string | null;
}

const PLATFORMS: UpdatePlatform[] = ["android", "ios", "windows", "macos", "linux"];

// The builds the admin panel uploads (/cloud/admin). Both routes live here so
// a change to the server's route is one edit.
const releasesBase = (server: string) => `${server.replace(/\/+$/, "")}/cloud/releases`;

/** The newest published build of one platform: `{ doc }` with it, or `{ doc: null }`. */
export function latestUrl(server: string, platform: UpdatePlatform): string {
  return `${releasesBase(server)}/latest?platform=${platform}`;
}

/** The feed for one platform: published builds only, newest uploads first. */
export function feedUrl(server: string, platform: UpdatePlatform, limit = 50): string {
  const query = new URLSearchParams({
    "where[platform][equals]": platform,
    "where[published][equals]": "true",
    sort: "-createdAt",
    limit: String(limit),
    depth: "0",
  });
  return `${releasesBase(server)}?${query}`;
}

/** Where one build downloads from: the server's file route for releases. */
export function releaseFileUrl(server: string, filename: string): string {
  return `${releasesBase(server)}/file/${encodeURIComponent(filename)}`;
}

/**
 * The platform this copy runs on. Android's browser says Android, an iPhone
 * says iPhone; everything else is told apart by its system name.
 */
export function platformOf(agent = typeof navigator === "undefined" ? "" : navigator.userAgent): UpdatePlatform {
  if (/android/i.test(agent)) return "android";
  if (/iphone|ipad|ipod/i.test(agent)) return "ios";
  if (/windows/i.test(agent)) return "windows";
  if (/macintosh|mac os/i.test(agent)) return "macos";
  return "linux";
}

export function platformLabel(platform: UpdatePlatform): string {
  return { android: "Android", ios: "iOS", windows: "Windows", macos: "macOS", linux: "Linux" }[platform];
}

/**
 * A version as numbers: a leading v and a pre-release suffix are dropped, so
 * "v0.4.0-beta.2" compares as 0.4.0 and "0.4" as 0.4.0.
 */
function numbers(version: string): number[] {
  return version
    .trim()
    .replace(/^v/i, "")
    .split(/[-+]/)[0]
    .split(".")
    .map((part) => Number.parseInt(part, 10) || 0);
}

/** Negative when a is older than b, positive when newer, 0 when the same. */
export function compareVersions(a: string, b: string): number {
  const x = numbers(a);
  const y = numbers(b);
  for (let i = 0; i < Math.max(x.length, y.length, 3); i++) {
    const difference = (x[i] ?? 0) - (y[i] ?? 0);
    if (difference) return difference;
  }
  return 0;
}

/**
 * One release from the server's answer, or null when it has no version or file
 * (an upload cut short by the server, or a row edited by hand). The download URL
 * is the server's file route on the server the app already talks to.
 */
export function toRelease(doc: ReleaseDoc, server: string): AppRelease | null {
  const version = (doc.version ?? "").trim();
  const filename = (doc.filename ?? "").trim();
  const platform = doc.platform as UpdatePlatform;
  // a row with no platform (or one this build does not know) is not offered
  if (!version || !filename || !PLATFORMS.includes(platform)) return null;
  return {
    version,
    platform,
    notes: (doc.notes ?? "").trim(),
    url: releaseFileUrl(server, filename),
    size: doc.filesize ?? 0,
    uploaded: doc.createdAt ?? "",
  };
}

/**
 * The one build of a platform from the server's list: the newest version
 * whatever order it came in. Two copies of the same version (one uploaded
 * before builds had one name) are the same release: the list's first, the
 * newest upload. `prefer` names the file a device expects (its own build's
 * name scheme), so that copy wins when both are there.
 */
export function pickRelease(docs: ReleaseDoc[], server: string, platform: UpdatePlatform, prefer?: string): AppRelease | null {
  let best: AppRelease | null = null;
  for (const doc of docs) {
    const release = toRelease(doc, server);
    if (!release || release.platform !== platform) continue;
    if (!best) {
      best = release;
      continue;
    }
    const order = compareVersions(release.version, best.version);
    if (order > 0 || (order === 0 && prefer && fileNameOf(release) === prefer && fileNameOf(best) !== prefer)) best = release;
  }
  return best;
}

/**
 * The build's one name (scripts/release-name.mjs names the files; this is the
 * same rule in the editor). "Yes-0.4.0-windows-x64.exe".
 */
export function standardName(version: string, platform: UpdatePlatform): string {
  const names: Record<UpdatePlatform, [string, string]> = {
    android: ["android", "apk"],
    windows: ["windows-x64", "exe"],
    ios: ["ios", "ipa"],
    macos: ["macos", "dmg"],
    linux: ["linux", "AppImage"],
  };
  const [name, ext] = names[platform];
  return `Yes-${version.trim().replace(/^v/i, "")}-${name}.${ext}`;
}

/**
 * The name the downloaded build has: the last part of its address, decoded,
 * with characters a file name cannot hold removed. The standard name when the
 * address has no file name (a build uploaded before names were standard).
 */
export function releaseFileName(release: AppRelease): string {
  const last = release.url.split("?")[0].split("/").pop() ?? "";
  let decoded = last;
  try {
    decoded = decodeURIComponent(last);
  } catch {
    // a name that is not valid UTF-8 stays as it came
  }
  const safe = [...decoded]
    .filter((c) => c >= " " && c !== "\u007f" && !'<>:"/\\|?*'.includes(c))
    .join("")
    .trim();
  if (!safe || safe === "." || safe === "..") return standardName(release.version, release.platform);
  return safe;
}

/** The file name at the end of a download URL. */
function fileNameOf(release: AppRelease): string {
  const name = release.url.split("?")[0].split("/").pop() ?? "";
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
}

/** Bytes as "12.5 MB" or "800 KB"; empty when the size is unknown. */
export function formatSize(bytes: number): string {
  if (!bytes) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// A build the user answered "Later" to: the dialog does not open by itself for
// that version again, though Help ▸ Check for updates… always checks.
const LATER_KEY = "yes.update.later";

export function laterVersion(): string {
  try {
    return memGet(LATER_KEY) ?? "";
  } catch {
    return "";
  }
}

export function rememberLater(version: string): void {
  try {
    memSet(LATER_KEY, version);
  } catch {
    // private mode: the prompt simply appears again next time
  }
}
