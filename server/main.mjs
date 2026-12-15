// Yes's web server: the built editor, the folder that keeps your designs and
// settings, and Yes Cloud (accounts, saved designs and app releases) on the
// same origin under /cloud. Durable data lives in DATA_DIR (designs,
// settings, media, the SQLite database).
//
//   PORT      the port it listens on (80 in the image)
//   HOST      the address it listens on (all of them in the image)
//   DATA_DIR  one folder for everything: designs/, releases/, db/ and settings.json
//             (see docker-compose.yml; /data in the image)
//   SESSION_SECRET signs the admin panel's cookie
//
// The editor saves through it when the page is served by it (ui/src/lib/platform),
// and keeps its settings there too (ui/src/lib/serverSettings). Those routes
// use the same Yes Cloud sign-in as /cloud: a public server
// must not let a stranger read or overwrite the designs in its data folder.
import { createServer } from "node:http";
import { loadEnvFile } from "node:process";
import { createReadStream } from "node:fs";
import { mkdir, readdir, readFile, rename, rm, stat, unlink, writeFile } from "node:fs/promises";
import { createHash, randomBytes } from "node:crypto";
import { dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { createCloud } from "./cloud.mjs";
import { databasePath, openDatabase } from "./store.mjs";

// The repository's .env: the auth key and the server settings stay there.
// Docker and the platform set the same names in the environment, so a missing
// file is normal.
try {
  loadEnvFile();
} catch {
  // no .env: the environment has the values
}

const WEB = resolve(dirname(fileURLToPath(import.meta.url)), "..", "ui", "dist");
const DATA = resolve(process.env.DATA_DIR || "/data");
const DESIGNS = join(DATA, "designs");
const SETTINGS = join(DATA, "settings.json");
const PORT = Number(process.env.PORT || 80);
const HOST = process.env.HOST || "0.0.0.0";
// Yes Cloud: accounts and saved designs, on this server under /cloud. Its
// database is SQLite beside the designs, and its files and the app's releases
// are in DATA_DIR. SESSION_SECRET signs the admin panel's cookie: changing it
// only signs the panel out.
const CMS_OFF = process.env.CMS_DISABLE === "true";
const sessionSecret = process.env.SESSION_SECRET || randomBytes(32).toString("base64");
// The one auth key the editor opens with.
const authKey = String(process.env.AUTH_KEY || "").trim();
if (!authKey) {
  console.warn("AUTH_KEY is not set: the editor cannot open. Put AUTH_KEY in .env and restart.");
}

if (!process.env.SESSION_SECRET) {
  console.warn("SESSION_SECRET is not set: a random one is used for the admin panel's cookie, so a restart signs it out.");
}
const store = openDatabase(databasePath(DATA));
// Changing AUTH_KEY invalidates every device session made with the old key.
// The fingerprint is not the key, so the database never holds the credential.
const keyStamp = createHash("sha256").update(authKey).digest("hex");
if (store.meta.get("auth_key") !== keyStamp) {
  store.sessions.clear();
  store.meta.set("auth_key", keyStamp);
}
const cloud = CMS_OFF ? null : createCloud({ store, dataDir: DATA, secret: sessionSecret, authKey });

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".wasm": "application/wasm",
  ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".txt": "text/plain; charset=utf-8",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
};

// a design with reference pictures can be large; the settings are small
const FILE_LIMIT = 256 * 1024 * 1024;
const SETTINGS_LIMIT = 16 * 1024 * 1024;
// These are per-device values (above all the Yes Cloud token). Never put
// them in the shared settings file; older versions may have, so drop them on
// read as well.
const PRIVATE_SETTINGS = new Set(["yes.cloud.auth", "yes.cloud.server"]);

function sharedSettings(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const out = {};
  for (const [key, item] of Object.entries(value)) if (!PRIVATE_SETTINGS.has(key)) out[key] = item;
  return out;
}

/** One part of a path in the folder: no separator, no dot at the front, no control character. */
function partOk(part) {
  return (
    typeof part === "string" && part.length > 0 && part.length <= 120 && part[0] !== "." && part.trim() === part && !/[\\/:*?"<>|\u0000-\u001f]/.test(part)
  );
}

/** The folder-relative path the request parts name, or null if a part is not a safe name. */
function relOk(parts) {
  return parts.every(partOk) ? parts.join("/") : null;
}

/** The path inside the account's folder, or null when it would leave that folder. */
function insideFolder(root, rel) {
  const base = resolve(root);
  const path = resolve(
    base,
    ...String(rel || "")
      .split("/")
      .filter(Boolean),
  );
  return path === base || path.startsWith(base + sep) ? path : null;
}

/** A small JSON body, or null when it is not valid JSON. */
async function requestJson(req, limit = 64 * 1024) {
  try {
    return JSON.parse((await body(req, limit)).toString("utf8"));
  } catch {
    return null;
  }
}

/**
 * The two headers the on-device AI models need for their threads: without them
 * browsers run them on a single thread (ui/src/lib/ml.ts). The dev server and
 * the desktop app send the same two (ui/vite.config.ts, src-tauri/tauri.conf.json).
 */
const headers = (extra = {}) => ({
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
  ...extra,
});

function json(res, code, body) {
  res.writeHead(code, headers({ "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }));
  res.end(JSON.stringify(body));
}

/** The request's body, up to `limit`. */
function body(req, limit) {
  return new Promise((done, fail) => {
    const chunks = [];
    let size = 0;
    req.on("data", (c) => {
      size += c.length;
      if (size > limit) {
        fail(new Error("that file is too large"));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => done(Buffer.concat(chunks)));
    req.on("error", fail);
  });
}

/**
 * Written under a temporary name first and then put in its place: a save cut
 * off by a crash or a full disk leaves the old file whole (src-tauri/src/safe_write.rs
 * does the same on the desktop). The temporary name starts with a dot, so the
 * folder browser does not list a write in progress.
 */
async function writeAtomic(file, bytes) {
  const temp = join(dirname(file), `.tmp-${randomBytes(6).toString("hex")}`);
  await writeFile(temp, bytes);
  await rename(temp, file);
}

/** The folders and files in one folder of the account: folders first, then files newest first. */
async function listFolder(dir) {
  const folders = [];
  const files = [];
  await mkdir(dir, { recursive: true }).catch(() => {});
  for (const e of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
    if (e.name.startsWith(".") || !partOk(e.name)) continue;
    const info = await stat(join(dir, e.name)).catch(() => null);
    if (!info) continue;
    if (info.isDirectory()) folders.push({ name: e.name, modified: info.mtimeMs });
    else if (info.isFile()) files.push({ name: e.name, size: info.size, modified: info.mtimeMs });
  }
  folders.sort((a, b) => a.name.localeCompare(b.name));
  files.sort((a, b) => b.modified - a.modified || a.name.localeCompare(b.name));
  return { folders, files };
}

async function readSettings(file = SETTINGS) {
  try {
    const raw = JSON.parse(await readFile(file, "utf8"));
    const s = sharedSettings(raw);
    // Scrub a token written by an older editor from the file while we are here.
    if (s && Object.keys(s).length !== Object.keys(raw).length) await writeAtomic(file, Buffer.from(JSON.stringify(s))).catch(() => {});
    return s;
  } catch {
    return null;
  }
}

/** Whether the CMS answers right now; a 5xx means it is not ready. */
/**
 * The `/api` folder is for the signed-in account, checked by Yes Cloud's own
 * session endpoint (/cloud/users/me). With no CMS (`CMS_DISABLE=true`) this
 * is a local-only server, and the folder stays available as it always was.
 */
async function requireSignIn(req, res) {
  if (CMS_OFF) return { id: "local" };
  const auth = req.headers.authorization;
  if (!auth) {
    json(res, 401, { error: "Sign in to Yes Cloud to use the server folder." });
    return null;
  }
  // in this process: an unavailable session answer only means a missing or ended one
  try {
    const r = await fetch(`http://127.0.0.1:${PORT}/cloud/users/me`, {
      headers: { Authorization: auth, Accept: "application/json" },
      signal: AbortSignal.timeout(5000),
    });
    const body = await r.json().catch(() => null);
    if (r.ok && body?.user?.id) return body.user;
  } catch {
    // the server is shutting down; the session may still be good
    json(res, 503, { error: "Yes Cloud is starting or unavailable. Try again in a moment." });
    return null;
  }
  json(res, 401, { error: "Your Yes Cloud session has ended. Unlock the editor again." });
  return null;
}

async function api(req, res, url) {
  // The Windows and Android apps call this API from their own origin
  // (tauri://localhost), with the same session token as /cloud. There are no
  // cookies on this API (the token is a header), so any page may call it and
  // read only what its token allows.
  const origin = String(req.headers.origin || "");
  if (origin) {
    res.setHeader("Access-Control-Allow-Origin", origin === "null" ? "*" : origin);
    res.setHeader("Vary", "Origin");
  }
  if (req.method === "OPTIONS") {
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", String(req.headers["access-control-request-headers"] || "Authorization, Content-Type, Accept"));
    res.setHeader("Access-Control-Max-Age", "600");
    res.writeHead(204);
    return res.end();
  }
  let parts;
  try {
    parts = url.pathname.slice("/api/".length).split("/").filter(Boolean).map(decodeURIComponent);
  } catch {
    return json(res, 400, { error: "that address is not one I can read" });
  }
  const [head, ...rest] = parts;

  if (head === "health" && req.method === "GET") {
    // Yes Cloud is this process: when it is on, accounts work
    return json(res, 200, { yes: true, cloud: !CMS_OFF });
  }

  let account = null;
  if (head === "files" || head === "settings") {
    account = await requireSignIn(req, res);
    if (!account) return;
  }
  // Each signed-in account gets its own server folder and settings file. The
  // CMS is the identity provider; `local` is the no-CMS mode.
  const accountKey = account?.id === "local" ? null : String(account?.id ?? "").replace(/[^a-zA-Z0-9_-]/g, "");
  const designsDir = accountKey ? join(DESIGNS, accountKey) : DESIGNS;
  const settingsPath = accountKey ? join(DATA, "settings", `${accountKey}.json`) : SETTINGS;

  if (head === "files") {
    const method = req.method;
    // /api/files?path=a/b lists a folder; DELETE on it removes a folder and its content
    if (!rest.length && (method === "GET" || method === "DELETE")) {
      const parts = (url.searchParams.get("path") || "").split("/").filter(Boolean);
      const rel = relOk(parts);
      if (rel === null) return json(res, 400, { error: "the folder does not take that path" });
      const dir = insideFolder(designsDir, rel);
      if (!dir) return json(res, 400, { error: "the folder does not take that path" });
      if (method === "GET") {
        const info = await stat(dir).catch(() => null);
        if (rel && !info?.isDirectory()) return json(res, 404, { error: "there is no such folder in the folder" });
        return json(res, 200, { path: rel, ...(await listFolder(dir)) });
      }
      if (!rel) return json(res, 400, { error: "the main folder cannot be deleted" });
      const info = await stat(dir).catch(() => null);
      if (!info?.isDirectory()) return json(res, 404, { error: "there is no such folder in the folder" });
      await rm(dir, { recursive: true, force: false });
      return json(res, 200, { path: rel });
    }
    // POST /api/files/folders makes a folder; POST /api/files/rename renames a file or folder in place
    if (method === "POST" && rest.length === 1 && (rest[0] === "folders" || rest[0] === "rename")) {
      const data = await requestJson(req);
      if (!data || typeof data !== "object" || Array.isArray(data)) return json(res, 400, { error: "the request has to be JSON" });
      const clean = typeof data.name === "string" ? data.name.trim() : "";
      if (!partOk(clean)) return json(res, 400, { error: 'a name cannot be empty, start with a dot, or contain / \\ : * ? " < > |' });
      if (rest[0] === "folders") {
        const parentParts = (typeof data.path === "string" ? data.path : "").split("/").filter(Boolean);
        const parentRel = relOk(parentParts);
        if (parentRel === null) return json(res, 400, { error: "the folder does not take that path" });
        const parent = insideFolder(designsDir, parentRel);
        const target = parent ? insideFolder(parent, clean) : null;
        if (!target) return json(res, 400, { error: "the folder does not take that name" });
        if (await stat(target).catch(() => null)) return json(res, 400, { error: `${clean} is already in this folder.` });
        await mkdir(target, { recursive: true });
        return json(res, 200, { path: parentRel ? `${parentRel}/${clean}` : clean, name: clean });
      }
      const oldParts = (typeof data.path === "string" ? data.path : "").split("/").filter(Boolean);
      const rel = oldParts.length ? relOk(oldParts) : null;
      if (!rel) return json(res, 400, { error: "the folder does not take that path" });
      const oldPath = insideFolder(designsDir, rel);
      const info = oldPath ? await stat(oldPath).catch(() => null) : null;
      if (!oldPath || !info) return json(res, 404, { error: "there is no such file or folder in the folder" });
      if (oldParts[oldParts.length - 1] === clean) return json(res, 400, { error: "that is the same name" });
      const target = insideFolder(dirname(oldPath), clean);
      if (!target) return json(res, 400, { error: "the folder does not take that name" });
      if (await stat(target).catch(() => null)) return json(res, 400, { error: `${clean} is already in this folder.` });
      await rename(oldPath, target);
      const next = [...oldParts.slice(0, -1), clean].join("/");
      return json(res, 200, { from: rel, to: next, name: clean });
    }
    // a file at /api/files/<folder>/<name>: read it, write it, or delete it
    const rel = rest.length ? relOk(rest) : null;
    if (!rel) return json(res, 400, { error: "the folder does not take that name" });
    const file = insideFolder(designsDir, rel);
    if (!file) return json(res, 400, { error: "the folder does not take that name" });
    if (method === "GET") {
      const bytes = await readFile(file).catch(() => null);
      if (!bytes) return json(res, 404, { error: "there is no such file in the folder" });
      res.writeHead(
        200,
        headers({
          "Content-Type": MIME[extname(file).toLowerCase()] || "application/octet-stream",
          "Content-Length": bytes.length,
          "Cache-Control": "no-store",
        }),
      );
      return res.end(bytes);
    }
    if (method === "PUT") {
      await mkdir(dirname(file), { recursive: true });
      await writeAtomic(file, await body(req, FILE_LIMIT));
      return json(res, 200, { name: rel });
    }
    if (method === "DELETE") {
      const info = await stat(file).catch(() => null);
      if (!info?.isFile()) return json(res, 404, { error: "there is no such file in the folder" });
      await unlink(file).catch(() => {});
      return json(res, 200, { name: rel });
    }
    return json(res, 405, { error: "that is not something I can do with a file" });
  }

  if (head === "settings") {
    if (req.method === "GET") return json(res, 200, { settings: await readSettings(settingsPath) });
    if (req.method === "PUT") {
      let settings;
      try {
        settings = JSON.parse((await body(req, SETTINGS_LIMIT)).toString("utf8"));
      } catch {
        return json(res, 400, { error: "the settings have to be JSON" });
      }
      if (!settings || typeof settings !== "object" || Array.isArray(settings)) return json(res, 400, { error: "the settings have to be an object" });
      // the editor's localStorage: a name and what it holds (never a token)
      const out = {};
      for (const [k, v] of Object.entries(settings))
        if (!PRIVATE_SETTINGS.has(k) && typeof v === "string" && k.length <= 200 && v.length <= 4 * 1024 * 1024) out[k] = v;
      await mkdir(dirname(settingsPath), { recursive: true });
      await writeAtomic(settingsPath, Buffer.from(JSON.stringify(out)));
      return json(res, 200, { ok: true, keys: Object.keys(out).length });
    }
    return json(res, 405, { error: "that is not something I can do with the settings" });
  }

  return json(res, 404, { error: "there is no such endpoint" });
}

function send(res, file, rel) {
  // the build's hashed files never change under the same name
  const cache = rel.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-cache";
  // the desktop and phone apps read the font folders from here: their own
  // address is the app, not this server, so the browser needs this header
  const cors = rel.startsWith("/fonts/") ? { "Access-Control-Allow-Origin": "*" } : {};
  res.writeHead(200, headers({ ...cors, "Content-Type": MIME[extname(file).toLowerCase()] || "application/octet-stream", "Cache-Control": cache }));
  createReadStream(file)
    .on("error", () => res.destroy())
    .pipe(res);
}

/** The editor's files; a path with no file is the editor itself (it is one page). */
async function files(res, pathname) {
  let rel;
  try {
    rel = decodeURIComponent(pathname);
  } catch {
    return json(res, 400, { error: "that address is not one I can read" });
  }
  const file = resolve(WEB, `.${rel}`);
  const inside = file === WEB || file.startsWith(WEB + sep);
  const found = inside ? await stat(file).catch(() => null) : null;
  if (found?.isFile()) return send(res, file, rel);
  if (!extname(rel)) return send(res, join(WEB, "index.html"), "/index.html");
  return json(res, 404, { error: "there is no such file" });
}

/**
 * Yes Cloud (accounts, saved designs, releases): server/cloud.mjs answers it in
 * this process. An older /admin address goes to the panel's new home.
 */
function serveCloud(req, res, url) {
  if (CMS_OFF) return json(res, 404, { error: "Yes Cloud is switched off on this server" });
  if (url.pathname === "/admin" || url.pathname.startsWith("/admin/")) {
    res.writeHead(301, { Location: `/cloud/admin${url.pathname.slice("/admin".length)}${url.search}` });
    return res.end();
  }
  // the panel's cookie is Secure only when people reach the server over HTTPS
  const secure = req.headers["x-forwarded-proto"] === "https" || !!req.socket.encrypted;
  return cloud.serve(req, res, url, secure);
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", "http://localhost");
    if (url.pathname.startsWith("/api/")) await api(req, res, url);
    else if (url.pathname === "/cloud" || url.pathname.startsWith("/cloud/") || url.pathname === "/admin" || url.pathname.startsWith("/admin/"))
      await serveCloud(req, res, url);
    else if (req.method === "GET" || req.method === "HEAD") await files(res, url.pathname);
    else json(res, 405, { error: "that is not something I can do here" });
  } catch (e) {
    if (!res.headersSent) json(res, 500, { error: String(e?.message ?? e) });
    else res.destroy();
  }
});

await mkdir(DESIGNS, { recursive: true });
server.listen(PORT, HOST, () => {
  console.log(`Yes is on http://${HOST}:${PORT} — your designs and settings are in ${DATA}`);
});

// the platform's stop: finish what is being written, then go. Idle keep-alive
// connections must not hold the container open for the full stop timeout.
let stopping = false;
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => {
    if (stopping) return;
    stopping = true;
    console.log(`${signal}: stopping`);
    server.close(() => process.exit(0));
    server.closeIdleConnections?.();
    setTimeout(() => process.exit(0), 5000).unref();
  });
