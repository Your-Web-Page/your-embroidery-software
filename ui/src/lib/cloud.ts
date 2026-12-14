// Yes Cloud: the account server behind the same origin (server/cloud.mjs).
// The editor signs in with an email and password, keeps the session token on
// this device, and uploads or downloads .yes projects through /payload. The
// server keeps the files in its media folder; the access check runs on every
// request.

import { accountsFromHealth } from "./accountGate";
import { CLOUD_AUTH_KEY, CLOUD_SERVER_KEY, DEFAULT_SERVER } from "./cloudAuth";
import { isTauri } from "./platform";

export const DEFAULT_CLOUD_SERVER = DEFAULT_SERVER;

/** A 401 means the saved token is no longer valid (or was revoked); the app returns to the sign-in gate. */
export class CloudAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CloudAuthError";
  }
}

export interface CloudUser {
  id: string;
  email: string;
  name?: string;
  role?: "admin" | "user";
}

export interface CloudProject {
  id: string;
  title: string;
  filename?: string;
  filesize?: number;
  updatedAt: string;
  designName?: string;
  /** The design this device keeps auto-saving to Yes Cloud. */
  autosaved?: boolean;
}

export interface CloudProjectPage {
  docs: CloudProject[];
  totalDocs: number;
}

interface Auth {
  token: string;
  user: CloudUser;
  server: string;
}

const trim = (url: string) => url.trim().replace(/\/+$/, "");

/**
 * Whether this page is served by a Yes server (server/main.mjs): it answers
 * /api/health with `yes: true`. The public host such a build is opened from is
 * its default account server, so a phone with this page needs no address typed in.
 */
async function servedByYesServer(host: string): Promise<boolean> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 2000);
  try {
    const r = await fetch(`${host}/api/health`, { headers: { Accept: "application/json" }, signal: stop.signal });
    const body = (await r.json().catch(() => null)) as { yes?: unknown } | null;
    return r.ok && body?.yes === true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * What an app opened from a server (the APK, or the browser) starts from. Asked
 * once at startup; a plain static host says nothing, so the saved choice and
 * the default stay.
 */
let served: Promise<void> | null = null;
export function adoptServedBy(): Promise<void> {
  served ??= (async () => {
    // the desktop app's own origin is not a server
    if (typeof location === "undefined" || !/^https?:$/.test(location.protocol)) return;
    const host = location.origin;
    // a choice saved on purpose wins, and a page the server itself serves is
    // its own default, asked when this device has none
    if (localStorage.getItem(CLOUD_SERVER_KEY)) return;
    // a hosted page is the server's own; an app (Windows or Android) asks the
    // address it was pointed at whether a Yes server is there
    if (isTauri && host === "tauri://localhost") return;
    if (isTauri && !(await servedByYesServer(host))) return;
    safeSetItemAsync(CLOUD_SERVER_KEY, host);
  })();
  return served;
}

function safeSetItemAsync(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // storage full or blocked: the sign-in screen's field still takes an address
  }
}

/** The server this device talks to: the saved choice, the build's default, or this page's origin. */
export function cloudServerUrl(): string {
  const saved = typeof localStorage === "undefined" ? "" : localStorage.getItem(CLOUD_SERVER_KEY) || "";
  if (saved) return trim(saved);
  const built = String(import.meta.env.VITE_YES_CLOUD_URL || "").trim();
  if (built) return trim(built);
  // a desktop build has no server of its own; the browser build is served by one
  if (isTauri) return DEFAULT_CLOUD_SERVER;
  return typeof location === "undefined" ? DEFAULT_CLOUD_SERVER : location.origin;
}

/** Save the server address. Changing it forgets a token issued by the old one. */
export function setCloudServerUrl(url: string): void {
  const next = trim(url);
  const before = cloudServerUrl();
  // A server switch signs this device out of the old server. With no token
  // there is nothing to sign out of (the sign-in screen can edit the field).
  const hadAuth = !!readAuth();
  if (next && next !== before) {
    localStorage.setItem(CLOUD_SERVER_KEY, next);
    if (hadAuth) clearCloudAuth();
  } else if (!next) {
    localStorage.removeItem(CLOUD_SERVER_KEY);
    if (hadAuth && cloudServerUrl() !== before) clearCloudAuth();
  }
}

/**
 * Whether the editor must open on the sign-in screen. The page is the
 * account's — its server folder, settings, saved designs and AI all ask for a
 * session — and a desktop or static build has no accounts of its own, so it
 * opens on the same screen and signs in to its server. The one exception is a
 * local server started with its CMS off (CMS_DISABLE), which says so on
 * /api/health. Asked once per page load.
 */
let requiredAsked: Promise<boolean> | null = null;
export function accountsRequired(): Promise<boolean> {
  requiredAsked ??= (async () => {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), 2000);
    try {
      const r = await fetch(new URL("api/health", document.baseURI), { headers: { Accept: "application/json" }, signal: stop.signal });
      const body = (await r.json().catch(() => null)) as { yes?: unknown; cloud?: unknown } | null;
      // A CMS that is starting, an unreachable server, or a page served as a
      // plain file all fail closed: the sign-in screen, never an editor whose
      // server requests would always be refused (see accountGate.ts).
      return accountsFromHealth(r.status, body);
    } catch {
      return true;
    } finally {
      clearTimeout(timer);
    }
  })();
  return requiredAsked;
}

const apiBase = () => `${cloudServerUrl()}/payload`;

function readAuth(): Auth | null {
  try {
    const a = JSON.parse(localStorage.getItem(CLOUD_AUTH_KEY) || "null") as Auth | null;
    if (!a?.token || !a.user || a.server !== cloudServerUrl()) return null;
    return a;
  } catch {
    return null;
  }
}

function writeAuth(auth: Auth | null): void {
  if (auth) localStorage.setItem(CLOUD_AUTH_KEY, JSON.stringify(auth));
  else localStorage.removeItem(CLOUD_AUTH_KEY);
}

export function signedIn(): boolean {
  return !!readAuth();
}

export function clearCloudAuth(): void {
  writeAuth(null);
  // The sign-in gate listens for this: signing out, or a token the server no
  // longer accepts, puts the editor back on its sign-in screen.
  if (typeof window !== "undefined") window.dispatchEvent(new Event("yes-cloud-signed-out"));
}

async function messageOf(r: Response): Promise<string> {
  const body = (await r.json().catch(() => null)) as { errors?: { message?: string }[]; message?: string; error?: string } | null;
  return (
    body?.errors?.[0]?.message ||
    body?.message ||
    body?.error ||
    (r.status === 401 || r.status === 403 ? "Your Yes Cloud session has ended. Sign in again." : `${r.status} ${r.statusText}`)
  );
}

interface RequestOptions {
  /** Send the saved token (the default); sign-in and sign-up do not. */
  auth?: boolean;
  /** Forget a token the server rejected (the default); a wrong password is not one. */
  clear?: boolean;
  /** Give up after this long (ms). A request that never answers must not hold the app. */
  timeoutMs?: number;
}

/** Quick requests give up soon; a design upload or download gets longer. */
const REQUEST_TIMEOUT = 15_000;
const TRANSFER_TIMEOUT = 10 * 60_000;

/** This request's timeout and the caller's cancel, as one signal. */
function timeoutAnd(signal: AbortSignal | null | undefined, ms: number): AbortSignal {
  const timeout = AbortSignal.timeout(ms);
  if (!signal) return timeout;
  const any = (AbortSignal as typeof AbortSignal & { any?: (signals: AbortSignal[]) => AbortSignal }).any;
  if (any) return any([signal, timeout]);
  const controller = new AbortController();
  if (signal.aborted || timeout.aborted) controller.abort();
  else {
    const stop = () => controller.abort();
    signal.addEventListener("abort", stop, { once: true });
    timeout.addEventListener("abort", stop, { once: true });
  }
  return controller.signal;
}

async function request(path: string, init: RequestInit = {}, opts: RequestOptions = {}): Promise<Response> {
  const auth = opts.auth === false ? null : readAuth();
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (auth) headers.set("Authorization", `JWT ${auth.token}`);
  if (init.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  let r: Response;
  try {
    r = await fetch(`${apiBase()}${path}`, {
      ...init,
      headers,
      cache: "no-store",
      signal: timeoutAnd(init.signal, opts.timeoutMs ?? REQUEST_TIMEOUT),
    });
  } catch (e) {
    if ((e as Error).name === "TimeoutError")
      throw new Error(`${cloudServerUrl()} did not answer in time. Check the server address and that Yes Cloud is running.`);
    throw new Error(`Could not reach ${cloudServerUrl()}. Check the server address and that Yes Cloud is running. (${(e as Error).message})`);
  }
  if (!r.ok) {
    const message = await messageOf(r);
    // 401 is a session that ended or was revoked, 403 a request the account
    // may not make; either way the saved token cannot be used for it.
    if (r.status === 401 || r.status === 403) {
      if (opts.clear !== false) clearCloudAuth();
      throw new CloudAuthError(message);
    }
    throw new Error(message);
  }
  return r;
}

/** The account's saved machines: the values, and when the account saved them. */
export interface CloudSettings {
  settings: Record<string, string>;
  updatedAt: string;
}

/** The machines this account keeps on the server, or null when it has none yet. */
export async function cloudSettingsGet(): Promise<CloudSettings | null> {
  const r = await request("/settings");
  const body = (await r.json()) as { doc?: CloudSettings | null };
  return body.doc ?? null;
}

/** Keep these values in the account's record on the server. */
export async function cloudSettingsPut(settings: Record<string, string>): Promise<CloudSettings> {
  const r = await request("/settings", { method: "PUT", body: JSON.stringify({ settings }) });
  const body = (await r.json()) as { doc?: CloudSettings | null };
  if (!body.doc?.updatedAt) throw new Error("The server did not keep the machines.");
  return body.doc;
}

/** Sign in and keep the token on this device. */
export async function cloudLogin(email: string, password: string): Promise<CloudUser> {
  const server = cloudServerUrl();
  // Anonymous and without the token-clearing behaviour: a wrong password must
  // leave the sign-in screen as it is, not sign this device out again.
  const r = await request("/users/login", { method: "POST", body: JSON.stringify({ email: email.trim(), password }) }, { auth: false, clear: false });
  const body = (await r.json()) as { token?: string; user?: CloudUser };
  if (!body.token || !body.user) throw new Error("The server answered without a sign-in token.");
  writeAuth({ token: body.token, user: body.user, server });
  return body.user;
}

/** Create an account, then sign it in. The first account on a new server is its administrator. */
export async function cloudRegister(email: string, password: string, name?: string): Promise<CloudUser> {
  const clean = email.trim();
  const r = await request(
    "/users",
    {
      method: "POST",
      body: JSON.stringify({ email: clean, password, ...(name?.trim() ? { name: name.trim() } : {}) }),
    },
    { auth: false, clear: false },
  );
  const body = (await r.json().catch(() => null)) as { doc?: { id?: string } } | null;
  if (!body?.doc?.id) throw new Error("The server did not create the account.");
  return cloudLogin(clean, password);
}

export async function cloudMe(): Promise<CloudUser | null> {
  if (!readAuth()) return null;
  const r = await request("/users/me");
  const body = (await r.json()) as { user?: CloudUser | null };
  if (!body.user) {
    clearCloudAuth();
    return null;
  }
  writeAuth({ token: readAuth()!.token, user: body.user, server: cloudServerUrl() });
  return body.user;
}

/**
 * Change the signed-in account's password. Every device is signed out (this
 * one included), so the caller returns to the sign-in screen afterwards.
 */
export async function cloudChangePassword(currentPassword: string, password: string): Promise<void> {
  await request("/users/me/password", { method: "POST", body: JSON.stringify({ currentPassword, password }) }, { clear: false });
  clearCloudAuth();
}

export async function cloudLogout(): Promise<void> {
  try {
    await request("/users/logout", { method: "POST" });
  } catch {
    // the token may already be expired; clearing it is what matters
  }
  clearCloudAuth();
}

/** A page of the signed-in account's saved designs, newest first. */
export async function cloudProjects(page = 1): Promise<CloudProjectPage> {
  const r = await request(`/projects?limit=100&page=${page}&sort=-updatedAt&depth=0`);
  const body = (await r.json()) as { docs?: CloudProject[]; totalDocs?: number };
  return {
    docs: Array.isArray(body.docs) ? body.docs : [],
    totalDocs: typeof body.totalDocs === "number" ? body.totalDocs : 0,
  };
}

const fileName = (title: string) => {
  const base = title
    .trim()
    .replace(/[^a-zA-Z0-9 ._-]+/g, "-")
    .replace(/\s+/g, " ")
    .slice(0, 80)
    .trim();
  return `${base || "design"}.yes`;
};

/** Upload a project's .yes bytes; the database keeps the title and owner. */
export async function cloudUpload(title: string, bytes: Uint8Array, designName?: string, signal?: AbortSignal): Promise<CloudProject> {
  const form = new FormData();
  form.append("file", new File([bytes as BlobPart], fileName(title), { type: "application/json" }));
  form.append("_payload", JSON.stringify({ title: title.trim(), designName }));
  const r = await request("/projects", { method: "POST", body: form, signal }, { timeoutMs: TRANSFER_TIMEOUT });
  const body = (await r.json()) as { doc?: CloudProject };
  if (!body.doc) throw new Error("The server saved nothing.");
  return body.doc;
}

/** A saved project's bytes, fetched through the server's access-checked file route. */
export async function cloudDownload(project: CloudProject, signal?: AbortSignal): Promise<Uint8Array> {
  if (!project.filename) throw new Error("This saved design has no file.");
  const r = await request(`/projects/file/${encodeURIComponent(project.filename)}`, { signal }, { timeoutMs: TRANSFER_TIMEOUT });
  return new Uint8Array(await r.arrayBuffer());
}

/**
 * Write a saved design's file in place: the editor's autosave. `claim` marks
 * this design as the one to keep auto-saving (the first time, and when another
 * device has moved the marker). The save is cancelled when `signal` aborts,
 * which matters for an upload still waiting when the next one is ready.
 */
export async function cloudWrite(project: CloudProject, bytes: Uint8Array, claim: boolean, signal?: AbortSignal): Promise<CloudProject> {
  const auth = readAuth();
  if (!auth) throw new CloudAuthError("Your Yes Cloud session has ended. Sign in again.");
  const r = await fetch(`${apiBase()}/projects/${encodeURIComponent(project.id)}/content${claim ? "?autosave=1" : ""}`, {
    method: "PUT",
    headers: { Accept: "application/json", "Content-Type": "application/json", Authorization: `JWT ${auth.token}` },
    body: bytes as BodyInit,
    cache: "no-store",
    signal: timeoutAnd(signal, TRANSFER_TIMEOUT),
  });
  if (!r.ok) {
    const message = await messageOf(r);
    if (r.status === 401 || r.status === 403) {
      clearCloudAuth();
      throw new CloudAuthError(message);
    }
    throw new Error(message);
  }
  const body = (await r.json()) as { doc?: CloudProject };
  if (!body.doc) throw new Error("The server saved nothing.");
  return body.doc;
}

/** Mark one saved design as the one this account keeps auto-saving (or, with false, none). */
export async function cloudMarkAutosaved(id: string, autosave = true): Promise<CloudProject> {
  const r = await request(`/projects/${encodeURIComponent(id)}/autosave`, { method: "POST", body: JSON.stringify({ autosave }) });
  const body = (await r.json()) as { doc?: CloudProject };
  if (!body.doc) throw new Error("The server saved nothing.");
  return body.doc;
}

/** The design this account auto-saves, or null: what another device's edits arrive as. */
export async function cloudAutosaved(): Promise<CloudProject | null> {
  const r = await request("/projects/autosaved");
  const body = (await r.json()) as { doc?: CloudProject | null };
  return body.doc ?? null;
}

export async function cloudRemove(id: string): Promise<void> {
  await request(`/projects/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export const cloudSize = (b?: number) => (!b ? "" : b >= 1024 * 1024 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} kB`);
