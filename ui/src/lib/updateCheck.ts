// The app's side of updates: which version this build is, the newest build
// published for this platform in Yes Cloud, and handing its download to the
// system. Builds are uploaded in the admin panel (/payload/admin, listed by
// server/cloud.mjs); the feed rules live in lib/updates.ts.

import { cloudServerUrl } from "./cloud";
import { isTauri } from "./platform";
import {
  compareVersions,
  feedUrl,
  latestUrl,
  pickRelease,
  platformOf,
  releaseFileName,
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
 * This request's timeout. Not `AbortSignal.timeout`: the WebView of an older
 * Android phone has no such function, and the check threw before it asked.
 */
function timed(ms: number): AbortSignal {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  controller.signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
  return controller.signal;
}

const checked = (error: unknown) =>
  new Error(
    (error as Error).name === "AbortError" || (error as Error).name === "TimeoutError"
      ? "the server did not answer in time"
      : "the server could not be reached",
  );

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
      cache: "no-store",
      signal: timed(15_000),
    });
  } catch (error) {
    throw checked(error);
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
    cache: "no-store",
    signal: timed(15_000),
  });
  if (!list.ok) throw new Error(`the server answered ${list.status}`);
  const body = (await list.json()) as { docs?: ReleaseDoc[] };
  // the highest version, not merely the last file uploaded, and the standard-named
  // copy of it when two were uploaded before builds had one name
  const newest = pickRelease(body.docs ?? [], server, platform, standardName(current, platform));
  return { current, release: newest && compareVersions(newest.version, current) > 0 ? newest : null };
}

/** What the dialog shows while a build downloads. */
export interface UpdateProgress {
  downloaded: number;
  total: number;
}

/** How a download finished, so the dialog says what is true. */
export type UpdateDownload = "installed" | "saved" | "browser" | "cancelled";

/** The largest build a page will save (the shell has the same 1 GB cap). */
const MAX_UPDATE_BYTES = 1024 * 1024 * 1024;

type Writable = { write: (data: Uint8Array) => Promise<void>; close: () => Promise<void>; abort: () => Promise<void> };
type FileHandle = { createWritable: () => Promise<Writable> };
type SavePicker = (options: unknown) => Promise<FileHandle>;

/**
 * The browser's save picker. Chosen in the click that starts the download,
 * while the page still counts as user-started: a fetch can then take minutes
 * and still write the file it was given.
 */
function savePicker(): SavePicker | null {
  const w = window as unknown as { showSaveFilePicker?: SavePicker };
  return w.showSaveFilePicker ? w.showSaveFilePicker.bind(w) : null;
}

/** The picker's one type for this build, when its name ends in an extension. */
function pickerTypes(name: string) {
  const extension = /\.[a-z0-9]+$/i.exec(name)?.[0];
  return extension ? [{ description: "Yes update", accept: { "application/octet-stream": [extension] } }] : undefined;
}

/**
 * Download the build in the app. The desktop shell downloads it and hands it
 * to the system (Windows replaces this copy and restarts Yes; Android opens
 * its installer), and reports each chunk so the dialog shows progress. A page
 * saves the file itself, with progress, and never opens a new tab: the user
 * opens the saved file to install it. A browser without the save picker starts
 * its own download, still from this window and without a new page.
 */
export async function downloadRelease(release: AppRelease, onProgress?: (progress: UpdateProgress) => void, signal?: AbortSignal): Promise<UpdateDownload> {
  if (isTauri) {
    let stop: (() => void) | undefined;
    try {
      const { listen } = await import("@tauri-apps/api/event");
      stop = await listen<UpdateProgress>("update-progress", (event) => onProgress?.(event.payload));
      const { invoke } = await import("@tauri-apps/api/core");
      await flushAutosave();
      await invoke("install_update", { url: release.url });
    } finally {
      stop?.();
    }
    // Android installs an app only from its own browser, so the shell opens
    // the APK download there (src-tauri/src/updater.rs): nothing is installed
    // yet, and the dialog says so rather than claiming an update started.
    return platformOf() === "android" ? "browser" : "installed";
  }

  const name = releaseFileName(release);
  const picker = savePicker();
  if (!picker) {
    // Firefox and Safari have no save picker: start the browser's own download
    // now, while the click still counts, and do not navigate away from Yes.
    const a = document.createElement("a");
    a.href = release.url;
    a.download = name;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
    return "browser";
  }

  let handle: FileHandle;
  try {
    const types = pickerTypes(name);
    handle = await picker({ suggestedName: name, ...(types ? { types } : {}) });
  } catch (error) {
    if ((error as Error).name === "AbortError") return "cancelled";
    throw error;
  }
  const file = await handle.createWritable();
  try {
    const response = await fetch(release.url, { signal: signal ?? timed(30 * 60 * 1000) });
    if (!response.ok) throw new Error(`the server answered ${response.status}`);
    const total = Number(response.headers.get("content-length")) || release.size;
    if (total > MAX_UPDATE_BYTES) throw new Error("the update is larger than 1 GB, so the download was stopped");
    let downloaded = 0;
    const reader = response.body?.getReader();
    if (reader) {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (downloaded + value.byteLength > MAX_UPDATE_BYTES) throw new Error("the update is larger than 1 GB, so the download was stopped");
        await file.write(value);
        downloaded += value.byteLength;
        onProgress?.({ downloaded, total });
      }
    } else {
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.byteLength > MAX_UPDATE_BYTES) throw new Error("the update is larger than 1 GB, so the download was stopped");
      await file.write(bytes);
      downloaded = bytes.byteLength;
      onProgress?.({ downloaded, total });
    }
    if (!downloaded) throw new Error("the download was empty");
    await file.close();
    onProgress?.({ downloaded, total: downloaded });
    return "saved";
  } catch (error) {
    await file.abort().catch(() => {});
    if ((error as Error).name === "AbortError") return "cancelled";
    throw error;
  }
}
