// Talking to an embroidery machine on the local network.
//
// The app opens the socket itself: the desktop build, and the Android build,
// whose Rust side dials the machine over the same Wi-Fi the phone is on.
//
// A web page cannot open a raw socket, and a hosted server can never reach a
// machine on your network. So the page asks a small bridge running on a
// computer beside the machine (crates/yes-link, `yes-link serve`) over
// http://127.0.0.1:47810. Loopback counts as a secure origin, so an https page
// may call it; the bridge answers the private-network preflight and only
// accepts the page origins it was started with (`--allow`).

import { isTauri } from "./platform";

export const BRIDGE_URL = "http://127.0.0.1:47810";

/** One open socket on one address: a machine can answer on two ports. */
export interface MachineDevice {
  ip: string;
  port: number;
  banner?: string | null;
}

/** Where a transfer would go: the desktop's own sockets, the local bridge, or nowhere. */
export type MachineTransport = "desktop" | "bridge" | "none";

export type MachineProtocol = "raw" | "lpr";

/** The ports an embroidery machine usually answers a print job on. */
export const MACHINE_PORTS = "9100,515";

/** The port a machine's own file service answers on (FTP): what it has stored. */
export const MACHINE_FILE_PORT = 21;

/** The port the controller's own protocol answers on (what EMB link speaks). */
export const MACHINE_EMB_PORT = 222;

/** What discovery looks for: a raw job, the print queue, the files, and the machine's own protocol. */
export const MACHINE_SCAN_PORTS = `${MACHINE_PORTS},${MACHINE_FILE_PORT},${MACHINE_EMB_PORT}`;

const HEALTH_TIMEOUT = 2000;
const SCAN_TIMEOUT = 90_000;
const SEND_TIMEOUT = 60_000;
const FILE_LIST_TIMEOUT = 30_000;
const FILE_READ_TIMEOUT = 60_000;
const FILE_DELETE_TIMEOUT = 30_000;
const EMB_LIST_TIMEOUT = 20_000;
const EMB_SEND_TIMEOUT = 60_000;

/** The protocol a port speaks: 515 is the LPR queue, 9100 a raw print job. */
export const protocolForPort = (port: number): MachineProtocol => (port === 515 ? "lpr" : "raw");

/** Why a fetch failed, in words that say what to do about it. */
function unreachable(e: unknown, what: string): Error {
  if (e instanceof DOMException && e.name === "AbortError") return new Error(`${what} took too long to answer.`);
  return new Error(`${what} is not answering. Is it running, and is the machine switched on?`);
}

async function fetchJson<T>(url: string, init: RequestInit, timeout: number, what: string): Promise<T> {
  const stop = new AbortController();
  const t = setTimeout(() => stop.abort(), timeout);
  try {
    let r: Response;
    try {
      r = await fetch(url, { ...init, signal: stop.signal, cache: "no-store" });
    } catch (e) {
      throw unreachable(e, what);
    }
    if (!r.ok) {
      const body = (await r.json().catch(() => null)) as { error?: string } | null;
      throw new Error(body?.error || `${what} answered ${r.status}.`);
    }
    return (await r.json()) as T;
  } finally {
    clearTimeout(t);
  }
}

async function fetchBytes(url: string, timeout: number, what: string): Promise<Uint8Array> {
  const stop = new AbortController();
  const t = setTimeout(() => stop.abort(), timeout);
  try {
    let r: Response;
    try {
      r = await fetch(url, { method: "GET", signal: stop.signal, cache: "no-store" });
    } catch (e) {
      throw unreachable(e, what);
    }
    if (!r.ok) {
      const body = (await r.json().catch(() => null)) as { error?: string } | null;
      throw new Error(body?.error || `${what} answered ${r.status}.`);
    }
    return new Uint8Array(await r.arrayBuffer());
  } finally {
    clearTimeout(t);
  }
}

/** Whether this page can send at all, and how. */
export async function machineTransport(): Promise<MachineTransport> {
  // a hosted page (the browser build) cannot open a socket itself; it sends
  // through the bridge on a computer beside the machine
  if (isTauri) return "desktop";
  const stop = new AbortController();
  const t = setTimeout(() => stop.abort(), HEALTH_TIMEOUT);
  try {
    const r = await fetch(`${BRIDGE_URL}/health`, { signal: stop.signal, cache: "no-store" });
    if (!r.ok) return "none";
    const body = (await r.json().catch(() => null)) as { yes?: boolean } | null;
    return body?.yes ? "bridge" : "none";
  } catch {
    return "none";
  } finally {
    clearTimeout(t);
  }
}

/** Every machine that answers on the network, one entry per open port. */
export async function scanMachines(opts: { ports?: string; timeoutMs?: number } = {}): Promise<MachineDevice[]> {
  const ports = opts.ports ?? MACHINE_PORTS;
  const timeoutMs = opts.timeoutMs ?? 350;
  if (isTauri) {
    const { invoke } = await import("@tauri-apps/api/core");
    const list = await invoke<MachineDevice[]>("machine_scan", { ports, timeoutMs });
    return (list ?? []).filter((d) => d && typeof d.ip === "string" && typeof d.port === "number");
  }
  const query = new URLSearchParams({ ports, timeout: String(timeoutMs) });
  const body = await fetchJson<{ devices?: MachineDevice[] }>(
    `${BRIDGE_URL}/machines?${query}`,
    { method: "GET" },
    SCAN_TIMEOUT,
    "The local bridge (yes-link)",
  );
  return (body.devices ?? []).filter((d) => d && typeof d.ip === "string" && typeof d.port === "number");
}

/**
 * Send the file to one machine. Returns how many bytes went out.
 * `name` is the job's name (the DST file name); `protocol` defaults to the
 * port's own (515 LPR, anything else raw).
 */
export async function sendToMachine(m: { ip: string; port: number; protocol?: MachineProtocol; name: string; bytes: Uint8Array }): Promise<number> {
  const protocol = m.protocol ?? protocolForPort(m.port);
  if (!m.bytes.length) throw new Error("There is nothing to send: the design has no stitches.");
  if (isTauri) {
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke<number>("machine_send", {
      ip: m.ip,
      port: m.port,
      protocol,
      name: m.name,
      bytes: Array.from(m.bytes),
    });
  }
  const body = await fetchJson<{ sent?: number }>(
    `${BRIDGE_URL}/send`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/octet-stream",
        "x-machine-ip": m.ip,
        "x-machine-port": String(m.port),
        "x-machine-protocol": protocol,
        "x-job-name": encodeURIComponent(m.name),
      },
      body: m.bytes as unknown as BodyInit,
    },
    SEND_TIMEOUT,
    "The local bridge (yes-link)",
  );
  const sent = body.sent ?? m.bytes.length;
  if (sent <= 0) throw new Error("The machine accepted the connection but nothing was written.");
  return sent;
}

/** One design stored on the machine. */
export interface MachineFileInfo {
  name: string;
  size: number;
  modified?: string | null;
  isDir?: boolean;
}

/** Where the machine's files are: its address, and the login it answers with. */
export interface MachineFileQuery {
  ip: string;
  port?: number;
  /** The folder on the machine (FTP path); `/` is the top one. */
  path?: string;
  /** Blank for the usual anonymous login. */
  user?: string;
  password?: string;
}

/** The query the bridge reads (the desktop app is given the parts instead). */
function fileQuery(q: MachineFileQuery): string {
  const params = new URLSearchParams({ ip: q.ip, port: String(q.port ?? MACHINE_FILE_PORT), path: q.path || "/" });
  if (q.user) params.set("user", q.user);
  if (q.password) params.set("password", q.password);
  return params.toString();
}

/** The designs stored in one folder on the machine. */
export async function listMachineFiles(q: MachineFileQuery): Promise<MachineFileInfo[]> {
  const port = q.port ?? MACHINE_FILE_PORT;
  const path = q.path || "/";
  if (isTauri) {
    const { invoke } = await import("@tauri-apps/api/core");
    const files = await invoke<MachineFileInfo[]>("machine_files", { ip: q.ip, port, path, user: q.user ?? null, password: q.password ?? null });
    return (files ?? []).filter((f) => f && typeof f.name === "string");
  }
  const body = await fetchJson<{ files?: MachineFileInfo[] }>(
    `${BRIDGE_URL}/files?${fileQuery({ ...q, port, path })}`,
    { method: "GET" },
    FILE_LIST_TIMEOUT,
    "The machine's file service",
  );
  return (body.files ?? []).filter((f) => f && typeof f.name === "string");
}

/** One file from the machine, as it is stored there. */
export async function readMachineFile(q: MachineFileQuery & { name: string }): Promise<Uint8Array> {
  const port = q.port ?? MACHINE_FILE_PORT;
  const path = q.path || "/";
  if (isTauri) {
    const { invoke } = await import("@tauri-apps/api/core");
    // the command hands back the bytes themselves, not a JSON list of them
    const raw = await invoke<ArrayBuffer | Uint8Array | number[]>("machine_file_read", {
      ip: q.ip,
      port,
      path,
      name: q.name,
      user: q.user ?? null,
      password: q.password ?? null,
    });
    if (raw instanceof Uint8Array) return raw;
    if (raw instanceof ArrayBuffer) return new Uint8Array(raw);
    return Uint8Array.from(raw ?? []);
  }
  const params = new URLSearchParams({ ip: q.ip, port: String(port), path, name: q.name });
  if (q.user) params.set("user", q.user);
  if (q.password) params.set("password", q.password);
  return fetchBytes(`${BRIDGE_URL}/file?${params.toString()}`, FILE_READ_TIMEOUT, "The machine's file service");
}

/** One design stored on a machine that speaks its own protocol (port 222). */
export interface EmbDesignInfo {
  name: string;
  /** Its slot on the machine, 0-based. */
  index: number;
  size: number;
}

/** What the machine stored a design as, and whether the name had to change. */
export interface EmbSent {
  name: string;
  blocks: number;
  renamed: boolean;
}

/** The name field a machine stores: sixteen characters, with the dot dropped. */
const NAME_FIELD = 16;

/** How a machine compares a name: the dot and stray spaces do not count, nor the case. */
const normalizeName = (name: string) =>
  Array.from(name)
    .filter((c) => c !== "." && !/\s/u.test(c))
    .map((c) => c.toLowerCase())
    .join("");

/** The name as the machine holds it: at most sixteen characters. */
const nameField = (name: string) => Array.from(normalizeName(name)).slice(0, NAME_FIELD).join("");

/** `C:\x\badge.dst` is the caller's business: only the stem and extension count. */
function splitName(name: string): [string, string] {
  const base = name.trim().split(/[\\/]/).pop()?.trim() ?? name;
  const dot = base.lastIndexOf(".");
  if (dot > 0 && dot < base.length - 1) return [base.slice(0, dot), base.slice(dot + 1)];
  return [base, ""];
}

/**
 * The name a design goes on under when the machine already holds one like it:
 * `badge.dst`, then `badge_2.dst`, `badge_3.dst` … The machine can only list
 * and upload, so a clash is settled by a new name, never an overwrite. The
 * 16-character field means the stem gives way to the suffix, not the extension.
 */
export function uniqueDesignName(existing: EmbDesignInfo[], wanted: string): string {
  const [stem, ext] = splitName(wanted);
  const taken = new Set(existing.map((d) => nameField(d.name)));
  const room = NAME_FIELD - Array.from(ext).length;
  const full = ext ? `${stem}.${ext}` : stem;
  for (let attempt = 1; attempt <= 9999; attempt++) {
    let name = full;
    if (attempt > 1) {
      const suffix = `_${attempt}`;
      const keep = Math.max(1, room - suffix.length);
      const base = Array.from(stem).slice(0, keep).join("");
      name = ext ? `${base}${suffix}.${ext}` : `${base}${suffix}`;
    }
    if (!taken.has(nameField(name))) return name;
  }
  return full;
}

/**
 * The designs the machine itself lists, over its own protocol on port 222.
 * That protocol can list what it holds and take new designs; it cannot send a
 * design back or delete one, so neither is offered here.
 */
export async function listEmbDesigns(q: { ip: string }): Promise<EmbDesignInfo[]> {
  if (isTauri) {
    const { invoke } = await import("@tauri-apps/api/core");
    const designs = await invoke<EmbDesignInfo[]>("machine_emb_list", { ip: q.ip });
    return (designs ?? []).filter((d) => d && typeof d.name === "string");
  }
  const query = new URLSearchParams({ ip: q.ip });
  const body = await fetchJson<{ designs?: EmbDesignInfo[] }>(
    `${BRIDGE_URL}/emb/files?${query.toString()}`,
    { method: "GET" },
    EMB_LIST_TIMEOUT,
    "The machine's own protocol",
  );
  return (body.designs ?? []).filter((d) => d && typeof d.name === "string");
}

/**
 * Put the design on the machine over its own protocol. A name the machine
 * already holds comes back renamed, so nothing on it is overwritten.
 */
export async function sendEmbDesign(m: { ip: string; name: string; bytes: Uint8Array }): Promise<EmbSent> {
  if (!m.bytes.length) throw new Error("There is nothing to send: the design has no stitches.");
  if (isTauri) {
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke<EmbSent>("machine_emb_send", { ip: m.ip, name: m.name, bytes: Array.from(m.bytes) });
  }
  return fetchJson<EmbSent>(
    `${BRIDGE_URL}/emb/send`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/octet-stream",
        "x-machine-ip": m.ip,
        "x-job-name": encodeURIComponent(m.name),
      },
      body: m.bytes as unknown as BodyInit,
    },
    EMB_SEND_TIMEOUT,
    "The machine's own protocol",
  );
}

/** Delete one file from the machine: it is gone there, not only here. */
export async function deleteMachineFile(q: MachineFileQuery & { name: string }): Promise<void> {
  const port = q.port ?? MACHINE_FILE_PORT;
  if (isTauri) {
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke("machine_file_delete", { ip: q.ip, port, path: q.path || "/", name: q.name, user: q.user ?? null, password: q.password ?? null });
    return;
  }
  await fetchJson<{ deleted?: boolean }>(
    `${BRIDGE_URL}/delete`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-machine-ip": q.ip,
        "x-machine-port": String(port),
        "x-machine-user": q.user ?? "",
        "x-machine-password": q.password ?? "",
        "x-file-path": q.path || "/",
        "x-file-name": q.name,
      },
      body: "{}",
    },
    FILE_DELETE_TIMEOUT,
    "The machine's file service",
  );
}
