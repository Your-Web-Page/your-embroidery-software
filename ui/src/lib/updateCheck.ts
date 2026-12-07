// The app's side of updates: which version this build is, the newest build
// published for this platform in Yes Cloud, and handing its download to the
// system. Builds are uploaded in the admin panel (/payload/admin, listed by
// server/cloud.mjs); the feed rules live in lib/updates.ts.

import { cloudServerUrl } from "./cloud";
import { isTauri, openExternal } from "./platform";
import {
  compareVersions,
  feedUrl,
  latestUrl,
  pickRelease,
  platformOf,
  standardName,
  toRelease,
  type AppRelease,
  type ReleaseDoc,
  type UpdateCheck,
} from "./updates";
import { flushAutosave } from "../store";

/**
 * The running build's version. Inside the Tauri shells the installed build is
 * authoritative (tauri.conf.json); a page served by the server reports the
 * version it was built with (vite.config.ts reads src-tauri/tauri.conf.json).
 */
export async function currentVersion(): Promise<string> {
  if (isTauri) {
    try {
      const { getVersion } = await import("@tauri-apps/api/app");
      const version = await getVersion();
      if (version) return version;
    } catch {
      // a page loaded outside the shell: the build's own version below
    }
  }
  return __APP_VERSION__;
}

/**
 * Ask the server for the newest published build of this platform. A failed
 * request throws (the dialog says why); no newer build is `release: null`.
 * The check gives up after a few seconds: a server that never answers must
 * not leave the dialog asking forever.
 */
export async function checkForUpdates(): Promise<UpdateCheck> {
  const current = await currentVersion();
  const platform = platformOf();
  const server = cloudServerUrl().replace(/\/+$/, "");
  let answer: Response;
  try {
    // the server picks the newest published build by version; a server from
    // before that route answers 404, and the list below is read instead
    answer = await fetch(latestUrl(server, platform), {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(15_000),
    });
  } catch (error) {
    throw new Error((error as Error).name === "TimeoutError" ? "the server did not answer in time" : "the server could not be reached");
  }
  if (answer.ok) {
    const body = (await answer.json()) as { doc?: ReleaseDoc | null };
    const newest = body.doc ? toRelease(body.doc, server) : null;
    const release = newest && newest.platform === platform ? newest : null;
    return { current, release: release && compareVersions(release.version, current) > 0 ? release : null };
  }
  if (answer.status !== 404) throw new Error(`the server answered ${answer.status}`);
  const list = await fetch(feedUrl(server, platform), {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(15_000),
  });
  if (!list.ok) throw new Error(`the server answered ${list.status}`);
  const body = (await list.json()) as { docs?: ReleaseDoc[] };
  // the highest version, not merely the last file uploaded, and the standard-named
  // copy of it when two were uploaded before builds had one name
  const newest = pickRelease(body.docs ?? [], server, platform, standardName(current, platform));
  return { current, release: newest && compareVersions(newest.version, current) > 0 ? newest : null };
}

/**
 * Start it: in the app itself, the shell downloads the build and hands it to
 * the system (Windows replaces this copy and restarts Yes; Android opens its
 * installer), which always asks the user first. In a browser there is nothing
 * to replace, so the file downloads the usual way.
 */
export async function downloadRelease(release: AppRelease): Promise<void> {
  if (isTauri) {
    const { invoke } = await import("@tauri-apps/api/core");
    await flushAutosave();
    await invoke("install_update", { url: release.url });
    return;
  }
  await openExternal(release.url);
}
