// The container's folder of saved files (server/main.mjs): designs, machine
// files, pictures and thread lists that stay when the image is updated, and the
// editor's settings beside them (lib/serverSettings). A build served by anything
// else has no /api, and files go through the browser's own pickers (lib/platform).
//
// The folder belongs to the server, so the server asks for the Yes Cloud
// sign-in for it. The token is the one kept by lib/cloud; the desktop app never
// reaches this API because its page origin has no /api.

import { storedCloudToken } from "./cloudAuth";

export interface StoredFile {
  name: string;
  size: number;
  modified: number;
}

/** Where the API is, relative to the page, so a subpath works too. */
const base = () => new URL("api/", document.baseURI);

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
    const timer = setTimeout(() => stop.abort(), 2000);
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

/** The files in the folder, newest first. */
export async function storedFiles(): Promise<StoredFile[]> {
  const r = await ok(await fetch(new URL("files", base()), { headers: authHeaders({ Accept: "application/json" }), signal: timed(QUICK_TIMEOUT) }));
  // a host that answers with a page instead of the API must not show a parse error
  const body = (await r.json().catch(() => null)) as { files?: StoredFile[] } | null;
  if (!body) throw new Error("The folder did not send its file list. Try again, or save the file on this computer.");
  return Array.isArray(body.files) ? body.files : [];
}

export async function readStored(name: string): Promise<Uint8Array> {
  const r = await ok(await fetch(new URL(`files/${encodeURIComponent(name)}`, base()), { headers: authHeaders(), signal: timed(TRANSFER_TIMEOUT) }));
  return new Uint8Array(await r.arrayBuffer());
}

export async function writeStored(name: string, bytes: Uint8Array): Promise<void> {
  await ok(
    await fetch(new URL(`files/${encodeURIComponent(name)}`, base()), {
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
