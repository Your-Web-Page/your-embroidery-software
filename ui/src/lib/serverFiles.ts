// The container's folder of saved files (server/main.mjs): designs, machine
// files, pictures and thread lists that stay when the image is updated, and the
// editor's settings beside them (lib/serverSettings). A build served by anything
// else has no /api, and files go through the browser's own pickers (lib/platform).
//
// The folder belongs to the server, so the server asks for the Yes Cloud
// sign-in for it. The token is the one kept by lib/cloud. The Windows and
// Android apps reach the same API on the server they unlocked against, so the
// same designs show in the browser and in the apps.

import { CLOUD_SERVER_KEY, DEFAULT_SERVER, storedCloudToken } from "./cloudAuth";
import { memGet } from "./memory";

export interface StoredFile {
  name: string;
  size: number;
  modified: number;
}

export interface StoredFolder {
  name: string;
  modified: number;
}

export interface StoredListing {
  path: string;
  folders: StoredFolder[];
  files: StoredFile[];
}

export interface StoredEntry extends StoredFile {
  /** Its path relative to the folder, folders included. */
  path: string;
}

/** The Tauri shell's page has no API of its own: it calls the server it unlocked against. */
const isShell = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

/**
 * Where the API is: relative to the page when the page is served by Yes, or on
 * the server the app unlocked against (its saved choice, the build's own, or
 * the default).
 */
function base(): URL {
  const saved = (memGet(CLOUD_SERVER_KEY) || "").trim();
  const built = String(import.meta.env.VITE_YES_CLOUD_URL || "").trim();
  const server = (saved || built || (isShell ? DEFAULT_SERVER : "")).replace(/\/+$/, "");
  return server ? new URL(`${server}/api/`) : new URL("api/", document.baseURI);
}

/** A folder-relative path as API parts: each name is encoded, so the slashes stay. */
const rel = (path: string) => path.split("/").filter(Boolean).map(encodeURIComponent).join("/");
const fileUrl = (path: string) => new URL(`files/${rel(path)}`, base());

/** A quick list or settings call, and a design transfer. A dead server must not hold Save. */
const QUICK_TIMEOUT = 15_000;
const TRANSFER_TIMEOUT = 5 * 60_000;
const timed = (ms: number) => AbortSignal.timeout(ms);

/** The cloud sign-in token, when there is one, for the server's own APIs. */
export function authHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const token = storedCloudToken();
  return token ? { ...extra, Authorization: `JWT ${token}` } : extra;
}

let probe: Promise<boolean> | null = null;

/** Whether this page is served with Yes's folder. Asked once; false when the API does not answer. */
export function serverAvailable(): Promise<boolean> {
  probe ??= (async () => {
    // a host that neither answers nor refuses (a proxy holding the request)
    // must not keep the editor from starting
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), 4000);
    try {
      const r = await fetch(new URL("health", base()), { headers: { Accept: "application/json" }, signal: stop.signal });
      const body = r.ok ? await r.json() : null;
      return body?.yes === true;
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
  })();
  return probe;
}

async function ok(r: Response): Promise<Response> {
  if (r.ok) return r;
  const body = (await r.json().catch(() => null)) as { error?: string } | null;
  throw new Error(body?.error ?? `${r.status} ${r.statusText}`);
}

/** The folders and files in one folder (the root when path is ""). */
export async function storedListing(path = ""): Promise<StoredListing> {
  const url = new URL("files", base());
  if (path) url.searchParams.set("path", path);
  const r = await ok(await fetch(url, { headers: authHeaders({ Accept: "application/json" }), signal: timed(QUICK_TIMEOUT) }));
  // a host that answers with a page instead of the API must not show a parse error
  const body = (await r.json().catch(() => null)) as Partial<StoredListing> | null;
  if (!body) throw new Error("The folder did not send its file list. Try again, or save the file on this computer.");
  return {
    path: typeof body.path === "string" ? body.path : path,
    folders: Array.isArray(body.folders) ? body.folders : [],
    files: Array.isArray(body.files) ? body.files : [],
  };
}

/**
 * Every file in the folder and its subfolders (up to four levels deep), with
 * folder-relative paths. The start screen lists the designs from it.
 */
export async function storedFiles(path = "", depth = 0): Promise<StoredEntry[]> {
  const listing = await storedListing(path);
  const join = (name: string) => (path ? `${path}/${name}` : name);
  const here = listing.files.map((f) => ({ ...f, path: join(f.name) }));
  if (depth >= 4) return here;
  const below = await Promise.all(listing.folders.map((d) => storedFiles(join(d.name), depth + 1)));
  return [...here, ...below.flat()];
}

/** A small JSON request to the folder API. */
async function postStored(path: string, body: unknown): Promise<void> {
  await ok(
    await fetch(new URL(path, base()), {
      method: "POST",
      body: JSON.stringify(body),
      headers: authHeaders({ "Content-Type": "application/json" }),
      signal: timed(QUICK_TIMEOUT),
    }),
  );
}

/** Make a folder inside `parent`. */
export async function createStoredFolder(parent: string, name: string): Promise<void> {
  await postStored("files/folders", { path: parent, name });
}

/** Rename a file or folder where it is. */
export async function renameStored(path: string, name: string): Promise<void> {
  await postStored("files/rename", { path, name });
}

/** Delete one file. */
export async function deleteStoredFile(path: string): Promise<void> {
  await ok(await fetch(fileUrl(path), { method: "DELETE", headers: authHeaders(), signal: timed(QUICK_TIMEOUT) }));
}

/** Delete a folder and everything in it. */
export async function deleteStoredFolder(path: string): Promise<void> {
  const url = new URL("files", base());
  url.searchParams.set("path", path);
  await ok(await fetch(url, { method: "DELETE", headers: authHeaders(), signal: timed(QUICK_TIMEOUT) }));
}

export async function readStored(path: string): Promise<Uint8Array> {
  const r = await ok(await fetch(fileUrl(path), { headers: authHeaders(), signal: timed(TRANSFER_TIMEOUT) }));
  return new Uint8Array(await r.arrayBuffer());
}

export async function writeStored(path: string, bytes: Uint8Array): Promise<void> {
  await ok(
    await fetch(fileUrl(path), {
      method: "PUT",
      body: bytes as BodyInit,
      headers: authHeaders({ "Content-Type": "application/octet-stream" }),
      signal: timed(TRANSFER_TIMEOUT),
    }),
  );
}

/** The settings saved in the folder (lib/serverSettings keeps them in step), or null when there are none yet. */
export async function readStoredSettings(): Promise<Record<string, string> | null> {
  const r = await fetch(new URL("settings", base()), { headers: authHeaders({ Accept: "application/json" }), signal: timed(QUICK_TIMEOUT) });
  if (!r.ok) return null;
  const body = (await r.json().catch(() => null)) as { settings?: Record<string, string> | null } | null;
  return body?.settings && typeof body.settings === "object" ? body.settings : null;
}

export async function writeStoredSettings(settings: Record<string, string>): Promise<void> {
  await ok(
    await fetch(new URL("settings", base()), {
      method: "PUT",
      body: JSON.stringify(settings),
      headers: authHeaders({ "Content-Type": "application/json" }),
      signal: timed(QUICK_TIMEOUT),
    }),
  );
}
