// Yes's web server: the built editor, the folder that keeps your designs and
// settings, and Yes Cloud (accounts, saved designs and app releases) on the
// same origin under /payload. Durable data lives in DATA_DIR (designs,
// settings, media, the SQLite database).
//
//   PORT      the port it listens on (80 in the image)
//   HOST      the address it listens on (all of them in the image)
//   DATA_DIR  designs/<account>/, settings/ and db/ (see docker-compose.yml; /data in the image)
//   MEDIA_DIR saved designs and app releases (/data/media); SESSION_SECRET signs the admin panel
//
// The editor saves through it when the page is served by it (ui/src/lib/platform),
// and keeps its settings there too (ui/src/lib/serverSettings). Those routes and
// the optional AI use the same Yes Cloud sign-in as /payload: a public server
// must not let a stranger read or overwrite the designs in its data folder.
import { createServer } from "node:http";
import { createReadStream } from "node:fs";
import { mkdir, readdir, readFile, rename, stat, unlink, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { createCloud } from "./cloud.mjs";
import { databasePath, openDatabase } from "./store.mjs";

const WEB = resolve(dirname(fileURLToPath(import.meta.url)), "..", "ui", "dist");
const DATA = resolve(process.env.DATA_DIR || "/data");
const DESIGNS = join(DATA, "designs");
const SETTINGS = join(DATA, "settings.json");
const PORT = Number(process.env.PORT || 80);
const HOST = process.env.HOST || "0.0.0.0";
// Yes Cloud: accounts and saved designs, on this server under /payload. Its
// database is SQLite beside the designs, its files and the app's releases are
// in MEDIA_DIR, and SESSION_SECRET (PAYLOAD_SECRET is read as well) signs the
// admin panel's cookie: changing it only signs the panel out.
const CMS_OFF = process.env.CMS_DISABLE === "true";
const sessionSecret = process.env.SESSION_SECRET || process.env.PAYLOAD_SECRET || randomBytes(32).toString("base64");
// a machine's key for the release uploads (CI), so no administrator's account is needed
const apiKey = String(process.env.API_KEY || "").trim();
if (apiKey && apiKey.length < 32) {
  console.warn("API_KEY is shorter than 32 characters: use one like `openssl rand -base64 32`.");
}
if (!process.env.SESSION_SECRET && !process.env.PAYLOAD_SECRET) {
  console.warn("SESSION_SECRET is not set: a random one is used for the admin panel's cookie, so a restart signs it out.");
}
const MEDIA = resolve(process.env.MEDIA_DIR || join(DATA, "media"));
const cloud = CMS_OFF ? null : createCloud({ store: openDatabase(databasePath(DATA)), dataDir: DATA, mediaDir: MEDIA, secret: sessionSecret, apiKey });

// What the editor opens and saves: designs, machine files, pictures to
// digitize, fonts and thread lists, and the files it exports.
const EXT = new Set([
  "yes",
  "svg",
  "json",
  "dst",
  "pes",
  "pec",
  "jef",
  "exp",
  "vp3",
  "xxx",
  "u01",
  "u00",
  "u02",
  "tbf",
  "sew",
  "hus",
  "shv",
  "pcs",
  "pcd",
  "pcq",
  "pcm",
  "ksm",
  "max",
  "spx",
  "phb",
  "phc",
  "jpx",
  "dsb",
  "dsz",
  "zxy",
  "tap",
  "dat",
  "stx",
  "emd",
  "exy",
  "e00",
  "e01",
  "e02",
  "fxy",
  "f00",
  "f01",
  "f02",
  "zhs",
  "10o",
  "100",
  "bro",
  "gt",
  "inb",
  "mit",
  "new",
  "stc",
  "png",
  "jpg",
  "jpeg",
  "webp",
  "bmp",
  "gif",
  "ttf",
  "otf",
  "gpl",
  "txt",
  "col",
  "edr",
  "inf",
  "zip",
  "mp4",
  "webm",
]);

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

/** A name the folder accepts: no path in it, no dot at the front, a known extension. */
function nameOk(name) {
  return (
    name.length <= 120 && name[0] !== "." && name.trim() === name && !/[\\/:*?"<>|\u0000-\u001f]/.test(name) && EXT.has(extname(name).slice(1).toLowerCase())
  );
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
 * does the same on the desktop).
 */
async function writeAtomic(file, bytes) {
  const temp = `${file}.${randomBytes(6).toString("hex")}.tmp`;
  await writeFile(temp, bytes);
  await rename(temp, file);
}

/** The files in one account's folder, newest first. */
async function listDesigns(dir = DESIGNS) {
  const out = [];
  await mkdir(dir, { recursive: true }).catch(() => {});
  for (const e of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
    if (!e.isFile() || !nameOk(e.name)) continue;
    const s = await stat(join(dir, e.name)).catch(() => null);
    if (s) out.push({ name: e.name, size: s.size, modified: s.mtimeMs });
  }
  return out.sort((a, b) => b.modified - a.modified);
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

// The AI optimise option (ui/src/lib/ai.ts): a language model that suggests
// stitch settings for a design. Any OpenAI-compatible endpoint answers (OpenAI,
// a local server, or NVIDIA's Nemotron endpoints), and Gemini does too. The key
// stays here — the page asks /api/ai and never sees it.
//
//   AI_API_KEY      the key (OPENAI_API_KEY is read as well)
//   AI_BASE_URL     the endpoint: https://api.openai.com/v1, or a local server's
//                   http://127.0.0.1:11434/v1 (default: OpenAI's)
//   AI_MODEL        the model's name (default: gpt-4o-mini)
//   GEMINI_API_KEY  Gemini instead, with GEMINI_MODEL (default: gemini-2.0-flash)
//   NVIDIA_API_KEY  NVIDIA Nemotron instead, with NVIDIA_MODEL (default: the free
//                   nvidia/nemotron-3.5-lightning-30b-a3b endpoint). Its models
//                   think before they answer unless asked not to (see askAi).
//   AI_PROVIDER     which one when more than one is set:
//                   openai | gemini | nvidia
const AI_LIMIT = 200 * 1024;
const NVIDIA_BASE = "https://integrate.api.nvidia.com/v1";
const NVIDIA_MODEL = "nvidia/nemotron-3.5-lightning-30b-a3b";

/** The provider to ask, or null when no key is set: which, its key, endpoint and model. */
function aiSetup() {
  const env = process.env;
  const openai = {
    provider: "openai",
    key: env.AI_API_KEY || env.OPENAI_API_KEY || "",
    base: env.AI_BASE_URL || env.OPENAI_BASE_URL || "https://api.openai.com/v1",
    model: env.AI_MODEL || env.OPENAI_MODEL || "gpt-4o-mini",
  };
  const gemini = { provider: "gemini", key: env.GEMINI_API_KEY || "", model: env.GEMINI_MODEL || "gemini-2.0-flash" };
  // NVIDIA answers the same OpenAI chat-completions request as OpenAI does; it
  // only has its own address, key and model name.
  const nvidia = {
    provider: "nvidia",
    key: env.NVIDIA_API_KEY || "",
    base: env.NVIDIA_BASE_URL || NVIDIA_BASE,
    model: env.NVIDIA_MODEL || NVIDIA_MODEL,
  };
  const all = [openai, gemini, nvidia];
  const want = String(env.AI_PROVIDER || "").toLowerCase();
  return all.find((p) => p.provider === want && p.key) || all.find((p) => p.key) || null;
}

/** The provider's own error, word for word when it gives one. */
const aiError = (body) => (typeof body?.error?.message === "string" ? body.error.message : typeof body?.error === "string" ? body.error : "");

/** Ask the provider and give its answer as plain text. */
async function askAi(setup, system, user) {
  // a provider that never answers must not hold the request for ever
  const signal = AbortSignal.timeout(90_000);
  if (setup.provider === "gemini") {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(setup.model)}:generateContent?key=${encodeURIComponent(setup.key)}`;
    const r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: user }] }],
        generationConfig: { temperature: 0.2 },
      }),
    });
    const body = await r.json().catch(() => null);
    if (!r.ok) throw new Error(aiError(body) || `the provider answered ${r.status}`);
    const parts = body?.candidates?.[0]?.content?.parts ?? [];
    return parts.map((p) => p?.text ?? "").join("");
  }
  const base = setup.base.replace(/\/+$/, "");
  const url = /\/chat\/completions$/.test(base) ? base : `${base}/chat/completions`;
  // NVIDIA's Nemotron models reason before they answer. The reasoning counts
  // against the reply and can take all of it, leaving `content` null while the
  // thinking sits in `reasoning_content` — which looks like an empty answer.
  // Ask for the answer only; NVIDIA accepts the flag on its other chat models
  // too, and the ceiling keeps a model that ignores it from spending unbounded.
  const nvidia = setup.provider === "nvidia";
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${setup.key}` },
    signal,
    body: JSON.stringify({
      model: setup.model,
      temperature: 0.2,
      ...(nvidia ? { max_tokens: 2048, chat_template_kwargs: { enable_thinking: false } } : {}),
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
  });
  const body = await r.json().catch(() => null);
  if (!r.ok) throw new Error(aiError(body) || `the provider answered ${r.status}`);
  const message = body?.choices?.[0]?.message;
  const content = message?.content;
  const text = typeof content === "string" ? content : Array.isArray(content) ? content.map((p) => p?.text ?? "").join("") : "";
  if (!text && typeof message?.reasoning_content === "string" && message.reasoning_content)
    throw new Error(
      setup.provider === "nvidia"
        ? `the model (${setup.model}) answered with its reasoning only — set NVIDIA_MODEL to an instruction model, for example nvidia/nemotron-3.5-bolt-e4b`
        : `the model (${setup.model}) answered with its reasoning only — set AI_MODEL to an instruction model`,
    );
  return text;
}

/** Whether the CMS answers right now; a 5xx means it is not ready. */
/**
 * The `/api` folder and AI are for the signed-in account, checked by Yes
 * Cloud's own session endpoint (/payload/users/me). With no CMS
 * (`CMS_DISABLE=true`) this is a local-only server, and the folder stays
 * available as it always was.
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
    const r = await fetch(`http://127.0.0.1:${PORT}/payload/users/me`, {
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
  json(res, 401, { error: "Your Yes Cloud session has ended. Sign in again." });
  return null;
}

async function api(req, res, url) {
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
  if (head === "files" || head === "settings" || head === "ai") {
    account = await requireSignIn(req, res);
    if (!account) return;
  }
  // Each signed-in account gets its own server folder and settings file. The
  // CMS is the identity provider; `local` is the no-CMS mode.
  const accountKey = account?.id === "local" ? null : String(account?.id ?? "").replace(/[^a-zA-Z0-9_-]/g, "");
  const designsDir = accountKey ? join(DESIGNS, accountKey) : DESIGNS;
  const settingsPath = accountKey ? join(DATA, "settings", `${accountKey}.json`) : SETTINGS;

  if (head === "files") {
    if (!rest.length && req.method === "GET") return json(res, 200, { files: await listDesigns(designsDir) });
    const name = rest.join("/");
    if (rest.length !== 1 || !nameOk(name)) return json(res, 400, { error: "the folder does not take that name" });
    const file = join(designsDir, name);
    if (req.method === "GET") {
      const bytes = await readFile(file).catch(() => null);
      if (!bytes) return json(res, 404, { error: "there is no such file in the folder" });
      res.writeHead(
        200,
        headers({
          "Content-Type": MIME[extname(name).toLowerCase()] || "application/octet-stream",
          "Content-Length": bytes.length,
          "Cache-Control": "no-store",
        }),
      );
      return res.end(bytes);
    }
    if (req.method === "PUT") {
      await mkdir(designsDir, { recursive: true });
      await writeAtomic(file, await body(req, FILE_LIMIT));
      return json(res, 200, { name });
    }
    if (req.method === "DELETE") {
      await unlink(file).catch(() => {});
      return json(res, 200, { name });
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

  if (head === "ai") {
    const setup = aiSetup();
    if (req.method === "GET") return json(res, 200, setup ? { provider: setup.provider, model: setup.model } : { provider: null });
    if (req.method !== "POST") return json(res, 405, { error: "that is not something to ask the AI" });
    if (!setup)
      return json(res, 503, {
        error: "no AI is set up: give this server AI_API_KEY (any OpenAI-compatible endpoint), GEMINI_API_KEY or NVIDIA_API_KEY",
      });
    // the page's own origin only: a key on this machine is not for other sites to spend.
    // A proxy in front may rewrite Host (Dokploy, a tunnel), so the address in
    // SERVER_URL — the origin people actually visit — counts as this page too.
    const origin = req.headers.origin;
    if (origin) {
      let from = "?";
      try {
        from = new URL(origin).host;
      } catch {
        from = "?";
      }
      let publicHost = "";
      try {
        publicHost = new URL(process.env.SERVER_URL || "").host;
      } catch {
        publicHost = "";
      }
      if (from !== req.headers.host && from !== publicHost) return json(res, 403, { error: "that page may not use the AI" });
    }
    let ask;
    try {
      ask = JSON.parse((await body(req, AI_LIMIT)).toString("utf8"));
    } catch {
      return json(res, 400, { error: "the request has to be JSON" });
    }
    const system = typeof ask?.system === "string" ? ask.system.slice(0, 20000) : "";
    const user = typeof ask?.user === "string" ? ask.user.slice(0, 100000) : "";
    if (!user) return json(res, 400, { error: "the request has no design to look at" });
    try {
      const text = (await askAi(setup, system, user)).trim();
      if (!text) return json(res, 502, { error: "the provider answered nothing" });
      return json(res, 200, { text });
    } catch (e) {
      // the host's logs say why (a wrong model, a spent key), not just the page
      console.error(`AI request failed (${setup.provider} ${setup.model || "?"}): ${e?.message ?? e}`);
      return json(res, 502, { error: String(e?.message ?? e) });
    }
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
    res.writeHead(301, { Location: `/payload/admin${url.pathname.slice("/admin".length)}${url.search}` });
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
    else if (url.pathname === "/payload" || url.pathname.startsWith("/payload/") || url.pathname === "/admin" || url.pathname.startsWith("/admin/"))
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
