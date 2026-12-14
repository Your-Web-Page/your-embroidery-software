// Yes Cloud's API: accounts and their saved designs, plus the app releases the
// update check reads. server/main.mjs sends every /payload request here.
//
// The routes are the ones the editor already calls (lib/cloud.ts, lib/updates.ts):
//
//   POST   /payload/users               create an account (open sign-up)
//   POST   /payload/users/login         { email, password } → { token, exp, user }
//   GET    /payload/users/me            the signed-in account
//   POST   /payload/users/logout        ends this device's session
//   POST   /payload/users/me/password   change the signed-in account's password
//   GET    /payload/settings            the account's saved machines and hoops
//   PUT    /payload/settings            keep them: {"settings": {"yes.machines.v1": "[…]", …}}
//   GET    /payload/users               administrator: every account
//   POST   /payload/users/:id/role      administrator: make an account admin or designer
//   DELETE /payload/users/:id           administrator: delete an account and its designs
//   GET    /payload/projects            the account's saved designs (?limit=&page=)
//   POST   /payload/projects            upload one (a form: file, _payload {"title":…})
//   PUT    /payload/projects/:id/content  write the file in place (the editor's autosave)
//   POST   /payload/projects/:id/autosave {"autosave":true}  keep auto-saving this one
//   DELETE /payload/projects/:id        remove one
//   GET    /payload/projects/file/:name the file, to its owner or an administrator
//   GET    /payload/releases            published builds for ?where[platform][equals]=…
//   POST   /payload/releases/import     import a build from its public GitHub Release (admin or API_KEY)
//   GET    /payload/releases/import/:id  the import's status
//   POST   /payload/releases/sync       import the newest official GitHub Release (public)
//   GET    /payload/releases/sync/:id    the sync's status
//   GET    /payload/releases/file/:name an installer (admins may read drafts too)
//   /payload/admin and /payload/admin/… the admin panel's pages
//
// Accounts and designs are in the SQLite database (store.mjs); design and
// installer files are in MEDIA_DIR, like the design files in the server's folder.

import { createHash, createHmac, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, readFile, rename, stat, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { promisify } from "node:util";
import { EXTENSIONS, LABELS, PLATFORMS, releaseName, validVersion, versionInName, VERSION_PATTERN } from "../scripts/release-name.mjs";

/**
 * Two versions by their numbers (the server's copy of lib/updates.ts's rule):
 * positive when a is newer than b, so the newest build is found by its version,
 * not by which file was uploaded last.
 */
function compareVersions(a, b) {
  const numbers = (version) =>
    String(version)
      .trim()
      .replace(/^v/i, "")
      .split(/[-+]/)[0]
      .split(".")
      .map((part) => Number.parseInt(part, 10) || 0);
  const x = numbers(a);
  const y = numbers(b);
  for (let i = 0; i < Math.max(x.length, y.length, 3); i++) {
    const difference = (x[i] ?? 0) - (y[i] ?? 0);
    if (difference) return difference;
  }
  return 0;
}

const scrypt = promisify(scryptCallback);

/** Sessions do not expire: a device stays signed in until it signs out (or a password changes). */
export const SESSION = "until signed out";
const PASSWORD_MIN = 8;
// scrypt cost: the login server burns a fraction of a second per attempt, not a memory-hard minute
const SCRYPT = { N: 16384, r: 8, p: 1 };
const KEY_BYTES = 64;
const MAX_STRIKES = 5;
const LOCK_MS = 10 * 60 * 1000;
const MAX_FILE = 256 * 1024 * 1024;
// A build fetched from GitHub may be larger than an upload through the site:
// the Windows app is about 155 MB and the Android APK about 600 MB, and a
// reverse proxy in front of the server often refuses bodies over 100 MB.
const MAX_RELEASE = 2 * 1024 * 1024 * 1024;
const IMPORT_TTL = 60 * 60 * 1000;
// The public repository whose GitHub Releases are the app's updates. A
// self-hosted server can point this at its own fork.
const RELEASE_REPO = String(process.env.RELEASE_REPO || "Your-Web-Page/your-embroidery-software").trim();
const PROJECT_EXT = ".yes";
const INSTALLER_MIME = {
  apk: "application/vnd.android.package-archive",
  exe: "application/x-msdownload",
  msi: "application/x-msi",
  dmg: "application/x-apple-diskimage",
  appimage: "application/octet-stream",
  ipa: "application/octet-stream",
};

// ---------------------------------------------------------------------------
// Passwords and sessions

async function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const key = await scrypt(password, salt, KEY_BYTES, SCRYPT);
  return { salt, hash: key.toString("hex") };
}

async function passwordMatches(user, password) {
  const key = await scrypt(password, user.salt, KEY_BYTES, SCRYPT);
  const stored = Buffer.from(user.hash, "hex");
  return stored.length === key.length && timingSafeEqual(stored, key);
}

/** The session key kept in the database: the token itself is never stored. */
const sessionHash = (token) => createHash("sha256").update(token).digest("hex");

/** The token in an `Authorization: JWT …` (or `Bearer …`) header. */
function bearer(headers) {
  const auth = String(headers.authorization || "").trim();
  const m = /^(?:jwt|bearer)\s+(.+)$/i.exec(auth);
  return m ? m[1].trim() : "";
}

function userOut(u) {
  return { id: u.id, email: u.email, name: u.name ?? undefined, role: u.role, createdAt: u.created_at, updatedAt: u.updated_at };
}

function projectOut(doc) {
  return {
    id: doc.id,
    title: doc.title,
    designName: doc.design_name ?? undefined,
    appVersion: doc.app_version ?? undefined,
    filename: doc.filename,
    filesize: doc.filesize,
    owner: doc.owner_id,
    updatedAt: doc.updated_at,
    createdAt: doc.created_at,
    autosaved: doc.autosaved === 1,
  };
}

function releaseOut(doc) {
  return {
    id: doc.id,
    version: doc.version,
    platform: doc.platform,
    published: doc.published === 1,
    notes: doc.notes ?? "",
    filename: doc.filename,
    filesize: doc.filesize,
    createdAt: doc.created_at,
  };
}

// ---------------------------------------------------------------------------
// HTTP plumbing

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** The two headers the on-device AI models need for their threads (see main.mjs). */
const isolation = { "Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Embedder-Policy": "require-corp" };

function sendJson(res, status, body, extra = {}) {
  res.writeHead(status, { ...isolation, ...extra, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
}

/** A body up to `limit` bytes; larger ones are refused rather than drained. */
function readBody(req, limit) {
  return new Promise((done, fail) => {
    const chunks = [];
    let size = 0;
    req.on("data", (c) => {
      size += c.length;
      if (size > limit) {
        fail(new HttpError(413, "that file is too large"));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => done(Buffer.concat(chunks)));
    req.on("error", fail);
  });
}

/** A JSON body, `{}` when there is none. */
async function readJson(req, limit = 1024 * 1024) {
  const raw = await readBody(req, limit);
  if (!raw.length) return {};
  try {
    const value = JSON.parse(raw.toString("utf8"));
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("not an object");
    return value;
  } catch {
    throw new HttpError(400, "the request has to be JSON");
  }
}

/** One file from a multipart/form-data body: its field name, file name and bytes. */
function multipart(raw, boundary) {
  const delimiter = Buffer.from(`--${boundary}`);
  const parts = [];
  let at = raw.indexOf(delimiter);
  while (at !== -1) {
    const next = raw.indexOf(delimiter, at + delimiter.length);
    if (next === -1) break;
    const part = raw.subarray(at + delimiter.length, next);
    // each part opens with CRLF and closes with CRLF before the next delimiter
    parts.push(part.subarray(2, part.length - 2));
    at = next;
  }
  for (const part of parts) {
    const split = part.indexOf("\r\n\r\n");
    if (split === -1) continue;
    const head = part.subarray(0, split).toString("latin1");
    const name = /(?:^|[;\s])name="([^"]*)"/i.exec(head)?.[1];
    if (!name) continue;
    const filename = /(?:^|[;\s])filename="([^"]*)"/i.exec(head)?.[1] ?? null;
    parts.shift();
    return { name, filename, bytes: part.subarray(split + 4) };
  }
  throw new HttpError(400, "the upload has no file");
}

/** A name kept as it was, letters and numbers only at the edges; joined to a random id it cannot clash. */
function safeName(name, fallback) {
  const base = String(name || "")
    .replace(/\.[^.]*$/, "")
    .replace(/[^a-zA-Z0-9 ._-]+/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80)
    .replace(/^[.\-\s]+|[.\-\s]+$/g, "");
  return base || fallback;
}

const fileId = () => randomBytes(8).toString("hex");

/** `?where[platform][equals]=android&limit=20`: which releases the update check wants. */
function releaseQuery(search) {
  const params = new URLSearchParams(search);
  const platform = params.get("where[platform][equals]") || "";
  const limit = Math.min(100, Math.max(1, Number(params.get("limit")) || 50));
  return { platform, limit };
}

/** Whether a host is one GitHub serves a release asset from, or redirects to. */
function isGithubAssetHost(hostname) {
  const host = String(hostname || "").toLowerCase();
  return (
    host === "github.com" ||
    host === "www.github.com" ||
    host === "objects.githubusercontent.com" ||
    host === "release-assets.githubusercontent.com" ||
    host.endsWith(".githubusercontent.com")
  );
}

/**
 * A build's link in a public GitHub Release, or null. Only such a link is
 * imported: the server fetches it itself, so an arbitrary address would let a
 * caller reach the server's network. The link is a normal release download:
 *
 *   https://github.com/<owner>/<repo>/releases/download/<tag>/<file>
 */
export function githubReleaseAsset(value) {
  let url;
  try {
    url = new URL(String(value ?? "").trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password) return null;
  const host = url.hostname.toLowerCase();
  if (host !== "github.com" && host !== "www.github.com") return null;
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts.length !== 6 || parts[2] !== "releases" || parts[3] !== "download") return null;
  let filename;
  try {
    filename = decodeURIComponent(parts[5]);
  } catch {
    return null;
  }
  if (!filename || filename === "." || filename === ".." || /[\\/]/.test(filename)) return null;
  return { url: url.toString(), filename };
}

// ---------------------------------------------------------------------------
// What the API does

/**
 * The API, made once at start: it holds the database, the login strikes and
 * where files live.
 *
 *   store       the database (store.mjs)
 *   dataDir     /data: designs, settings
 *   mediaDir    /data/media: saved designs and installers
 *   secret      SESSION_SECRET (PAYLOAD_SECRET, the old variable's name, is read too): signs the admin panel's cookie
 *   apiKey      API_KEY, if set: a machine's key for the builds. It may publish, change and delete releases (CI uploads with it), and nothing else.
 */
export function createCloud({ store, dataDir, mediaDir, secret, apiKey = "" }) {
  const designsDir = join(mediaDir, "designs");
  const releasesDir = join(mediaDir, "releases");
  // imports the server fetches from GitHub: id → { status, message, doc, startedAt }
  const importJobs = new Map();
  // the newest release's sync, which anyone may ask for, and its statuses
  const syncJobs = new Map();
  let syncRunning = null;
  // wrong passwords, per account, until the lock runs out; in memory only, so a restart clears them
  const strikes = new Map();
  /**
   * The admin panel's cookie signature: tied to the account's password hash, so
   * a password change ends every panel session and one account's signature
   * cannot be paired with another account's address.
   */
  const adminSignature = (user) => createHmac("sha256", secret).update(`admin-panel:${user.email}:${user.hash}`).digest("hex");

  const locked = (id) => {
    const strike = strikes.get(id);
    return strike && strike.until > Date.now() ? strike : null;
  };

  function strikeFailed(id) {
    const now = Date.now();
    const strike = strikes.get(id);
    const count = strike && strike.until > now ? strike.count + 1 : 1;
    // a lock that ran out starts over; one that has not yet locks on the fifth wrong password
    strikes.set(id, count >= MAX_STRIKES ? { count, until: now + LOCK_MS } : { count, until: 0 });
  }

  /** The account this request is signed in as, or null. */
  function accountOf(req) {
    const token = bearer(req.headers);
    return token ? store.sessions.user(sessionHash(token)) : null;
  }

  function requireAccount(req) {
    const user = accountOf(req);
    if (!user) throw new HttpError(401, "Your Yes Cloud session has ended. Sign in again.");
    return user;
  }

  function requireAdmin(req) {
    const user = requireAccount(req);
    if (user.role !== "admin") throw new HttpError(403, "Only an administrator can do that.");
    return user;
  }

  /** Whether this request carries API_KEY as its `Authorization: Bearer <key>`. */
  function hasApiKey(req) {
    const key = String(apiKey || "");
    const sent = bearer(req.headers);
    if (!key || !sent) return false;
    // compared over digests, so neither the length nor the first wrong byte leaks in the time taken
    const a = createHash("sha256").update(sent).digest();
    const b = createHash("sha256").update(key).digest();
    return timingSafeEqual(a, b);
  }

  /**
   * An administrator, or a machine holding API_KEY. Without API_KEY set, only an
   * administrator's session works, as before.
   */
  function requireAdminOrKey(req) {
    if (hasApiKey(req)) return { id: "api-key", email: "api-key", role: "admin" };
    return requireAdmin(req);
  }

  function accountFromBody(body) {
    if (!body || typeof body !== "object" || Array.isArray(body)) return {};
    return { data: body.data && typeof body.data === "object" ? body.data : body, id: body.id };
  }

  // -- accounts

  async function createUser(req, res) {
    const { data } = accountFromBody(await readJson(req));
    const email = String(data.email ?? "")
      .trim()
      .toLowerCase();
    const password = String(data.password ?? "");
    const name = typeof data.name === "string" ? data.name.trim().slice(0, 120) : "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, "Use an email address such as name@example.com.");
    if (password.length < PASSWORD_MIN) throw new HttpError(400, `Use a password of at least ${PASSWORD_MIN} characters.`);
    if (store.users.byEmail(email)) throw new HttpError(400, "An account with that email address already exists.");
    // the first account on a fresh server owns it; sign-up stays open after that
    const role = store.users.count() === 0 ? "admin" : "user";
    const { salt, hash } = await hashPassword(password);
    let doc;
    try {
      doc = store.users.insert({ email, name, role, salt, hash });
    } catch {
      // a second sign-up with the same email between the check and the insert
      throw new HttpError(400, "An account with that email address already exists.");
    }
    sendJson(res, 200, { doc: userOut(doc), message: "That account is ready." });
  }

  async function login(req, res) {
    const { data } = accountFromBody(await readJson(req));
    const email = String(data.email ?? "")
      .trim()
      .toLowerCase();
    const password = String(data.password ?? "");
    const user = store.users.byEmail(email);
    const lockedUntil = user ? locked(user.id) : null;
    if (lockedUntil) throw new HttpError(423, "Too many wrong passwords. Try again in a few minutes.");
    // The same scrypt work for an unknown address and a known one, so the time
    // taken does not say who has an account.
    let matches = false;
    if (user) matches = await passwordMatches(user, password);
    else await hashPassword(password);
    const ok = user && matches;
    if (!ok) {
      if (user) strikeFailed(user.id);
      throw new HttpError(401, "The email or password provided is incorrect.");
    }
    strikes.delete(user.id);
    const token = randomBytes(32).toString("base64url");
    store.sessions.add(sessionHash(token), user.id);
    sendJson(res, 200, { token, exp: SESSION, user: userOut(user) });
  }

  function me(req, res) {
    const user = accountOf(req);
    sendJson(res, 200, { user: user ? userOut(user) : null });
  }

  function logout(req, res) {
    const token = bearer(req.headers);
    if (token) store.sessions.remove(sessionHash(token));
    sendJson(res, 200, { message: "You are signed out." });
  }

  /**
   * The account's saved machines: the machine setups, their needle boards and
   * their hoops, in the database, so a phone and a computer signed in to the
   * same account start from the same machines.
   */
  function getSettings(req, res) {
    const user = requireAccount(req);
    const doc = store.settings.get(user.id);
    sendJson(res, 200, { doc: doc ? { settings: JSON.parse(doc.json), updatedAt: doc.updated_at } : null });
  }

  /**
   * The keys an account keeps here: its machines (lib/machineData.mjs on the
   * editor's side). Anything else — a token, a design, another setting — is
   * refused, so this record stays small and holds nothing secret.
   */
  const SETTING_KEYS = new Set(["yes.machines.v1", "yes.machines.last", "yes.hoop.last"]);
  const SETTING_VALUE_MAX = 200_000;

  async function putSettings(req, res) {
    const user = requireAccount(req);
    const body = await readJson(req, 512 * 1024);
    const settings = body.settings;
    if (!settings || typeof settings !== "object" || Array.isArray(settings)) throw new HttpError(400, "settings has to be an object of saved values.");
    const entries = Object.entries(settings);
    if (!entries.length) throw new HttpError(400, "Send the settings to keep, or nothing changes.");
    for (const [key, value] of entries) {
      if (!SETTING_KEYS.has(key)) throw new HttpError(400, `"${key}" is not a setting the account keeps here.`);
      if (typeof value !== "string" || value.length > SETTING_VALUE_MAX) throw new HttpError(400, `"${key}" is not a saved value.`);
    }
    const doc = store.settings.save(user.id, JSON.stringify(Object.fromEntries(entries)));
    sendJson(res, 200, { doc: { settings: JSON.parse(doc.json), updatedAt: doc.updated_at } });
  }

  async function changePassword(req, res) {
    const user = requireAccount(req);
    const { data } = accountFromBody(await readJson(req));
    const current = String(data.currentPassword ?? "");
    const next = String(data.password ?? "");
    if (!(await passwordMatches(user, current))) throw new HttpError(400, "The current password is not right.");
    if (next.length < PASSWORD_MIN) throw new HttpError(400, `Use a password of at least ${PASSWORD_MIN} characters.`);
    const { salt, hash } = await hashPassword(next);
    store.users.update({ ...user, salt, hash });
    store.users.signOutEverywhere(user.id);
    sendJson(res, 200, { message: "Password changed. Sign in again on each device." });
  }

  function listUsers(req, res) {
    requireAdmin(req);
    const docs = store.users.list().map(userOut);
    sendJson(res, 200, { docs, totalDocs: docs.length });
  }

  /** How many saved designs an account has (the panel's column). */
  function projectCount(userId) {
    return store.projects.ofUser(userId).length;
  }

  function setRole(req, res, id) {
    const admin = requireAdmin(req);
    const user = store.users.byId(id);
    if (!user) throw new HttpError(404, "There is no such account.");
    return readJson(req).then((body) => {
      const role = accountFromBody(body).data.role;
      if (role !== "admin" && role !== "user") throw new HttpError(400, "A role is admin or user.");
      // the server keeps at least one administrator, and neither API nor panel lets one drop their own role
      const admins = store.users.list().filter((u) => u.role === "admin").length;
      if (user.role === "admin" && role === "user" && (admins <= 1 || user.id === admin.id))
        throw new HttpError(400, admins <= 1 ? "That is the last administrator." : "An administrator cannot make themselves a designer.");
      const doc = store.users.update({ ...user, role });
      sendJson(res, 200, { doc: userOut(doc) });
    });
  }

  async function removeUser(req, res, id) {
    const admin = requireAdmin(req);
    const user = store.users.byId(id);
    if (!user) throw new HttpError(404, "There is no such account.");
    if (store.users.list().filter((u) => u.role === "admin").length <= 1 && user.role === "admin")
      throw new HttpError(400, "That is the last administrator; make another account an administrator first.");
    // files first: a record that lost its file would be a broken download
    for (const doc of store.projects.ofUser(user.id)) await unlink(join(designsDir, doc.filename)).catch(() => {});
    store.users.remove(user.id);
    sendJson(res, 200, {
      doc: { id: user.id },
      message: `Deleted ${user.email} and their saved designs.${user.id === admin.id ? " You are signed out." : ""}`,
    });
  }

  // -- saved designs

  function listProjects(req, res, url) {
    const user = requireAccount(req);
    const params = new URLSearchParams(url.search);
    const limit = Math.min(200, Math.max(1, Number(params.get("limit")) || 100));
    const page = Math.max(1, Number(params.get("page")) || 1);
    // an administrator sees every account's designs; a designer only their own
    const docs = store.projects.list(user.role === "admin" ? null : user.id).map(projectOut);
    const start = (page - 1) * limit;
    sendJson(res, 200, { docs: docs.slice(start, start + limit), totalDocs: docs.length, page, limit });
  }

  async function uploadProject(req, res) {
    const user = requireAccount(req);
    const type = String(req.headers["content-type"] || "");
    const boundary = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(type);
    if (!/^multipart\/form-data/i.test(type) || !boundary) throw new HttpError(400, "Send the design as a form with a file.");
    const raw = await readBody(req, MAX_FILE + 512 * 1024);
    const part = multipart(raw, boundary[1] || boundary[2]);
    if (!part.filename || !/\.yes$/i.test(part.filename)) throw new HttpError(400, "The server takes .yes projects: export the design as a .yes file first.");
    if (!part.bytes.length) throw new HttpError(400, "The file is empty.");
    // the details come beside the file as _payload, or with the file's bytes when the form was built that way
    const meta = await readMeta(raw, boundary[1] || boundary[2]);
    const title =
      String(meta.title ?? "")
        .trim()
        .slice(0, 200) || "Untitled design";
    const designName = typeof meta.designName === "string" ? meta.designName.trim().slice(0, 200) : null;
    const appVersion = typeof meta.appVersion === "string" ? meta.appVersion.trim().slice(0, 40) : null;
    const filename = `${fileId()}-${safeName(part.filename, "design")}${PROJECT_EXT}`;
    await mkdir(designsDir, { recursive: true });
    const file = join(designsDir, filename);
    const temp = `${file}.${randomBytes(4).toString("hex")}.tmp`;
    await writeFile(temp, part.bytes);
    await rename(temp, file);
    let doc;
    try {
      doc = store.projects.insert({ ownerId: user.id, title, designName, appVersion, filename, filesize: part.bytes.length });
    } catch (e) {
      await unlink(file).catch(() => {});
      throw e;
    }
    sendJson(res, 200, { doc: projectOut(doc), message: "Saved." });
  }

  /** The `_payload` field of an upload: the JSON the editor sends beside the file. */
  async function readMeta(raw, boundary) {
    const delimiter = Buffer.from(`--${boundary}`);
    let at = raw.indexOf(delimiter);
    while (at !== -1) {
      const next = raw.indexOf(delimiter, at + delimiter.length);
      if (next === -1) break;
      const part = raw.subarray(at + delimiter.length, next).subarray(2, -2);
      const split = part.indexOf("\r\n\r\n");
      if (split !== -1 && /name="_payload"/i.test(part.subarray(0, split).toString("latin1"))) {
        try {
          const value = JSON.parse(part.subarray(split + 4).toString("utf8"));
          return value && typeof value === "object" && !Array.isArray(value) ? value : {};
        } catch {
          return {};
        }
      }
      at = next;
    }
    return {};
  }

  async function updateProject(req, res, id) {
    const user = requireAccount(req);
    const doc = store.projects.get(id);
    if (!doc || (user.role !== "admin" && doc.owner_id !== user.id)) throw new HttpError(404, "There is no such saved design.");
    const { data } = accountFromBody(await readJson(req));
    const title = typeof data.title === "string" ? data.title.trim().slice(0, 200) : doc.title;
    if (!title) throw new HttpError(400, "A saved design needs a title.");
    const designName =
      data.designName === undefined
        ? doc.design_name
        : String(data.designName ?? "")
            .trim()
            .slice(0, 200) || null;
    const updated = store.projects.update({ ...doc, title, design_name: designName });
    sendJson(res, 200, { doc: projectOut(updated) });
  }

  /**
   * Write a saved design's file in place, as its owner: what the editor's
   * autosave does. A design that is already saved automatically keeps doing
   * it; otherwise the caller passes ?autosave=1 to mark this one instead (one
   * design is auto-saved at a time, so switching the setting off elsewhere
   * really stops it).
   */
  async function writeProjectContent(req, res, id, url) {
    const user = requireAccount(req);
    const doc = store.projects.get(id);
    if (!doc || doc.owner_id !== user.id) throw new HttpError(404, "There is no such saved design.");
    const bytes = await readBody(req, MAX_FILE);
    if (!bytes.length) throw new HttpError(400, "The file is empty.");
    const autosave = doc.autosaved === 1 || new URLSearchParams(url.search).has("autosave");
    await mkdir(designsDir, { recursive: true });
    const file = join(designsDir, doc.filename);
    if (!(await stat(file).catch(() => null))) throw new HttpError(404, "That saved design has no file to write.");
    // written beside the old one and put in its place: a save cut off leaves the old file whole
    const temp = `${file}.${randomBytes(4).toString("hex")}.tmp`;
    await writeFile(temp, bytes);
    await rename(temp, file);
    if (autosave) store.projects.setAutosaved(user.id, doc.id);
    sendJson(res, 200, { doc: projectOut(store.projects.touch(doc.id, bytes.length)) });
  }

  /** Mark the design the editor keeps auto-saving for this account (or none). */
  async function markAutosaved(req, res, id) {
    const user = requireAccount(req);
    const doc = store.projects.get(id);
    if (!doc || doc.owner_id !== user.id) throw new HttpError(404, "There is no such saved design.");
    const { data } = accountFromBody(await readJson(req));
    store.projects.setAutosaved(user.id, data.autosave === false ? "" : doc.id);
    sendJson(res, 200, { doc: projectOut(store.projects.get(doc.id)) });
  }

  /** The design this account auto-saves, as the editor picks it up after the local copy. */
  function autosavedOf(req, res) {
    const user = requireAccount(req);
    const doc = store.projects.autosaved(user.id);
    sendJson(res, 200, { doc: doc ? projectOut(doc) : null });
  }

  async function removeProject(req, res, id) {
    const user = requireAccount(req);
    const doc = store.projects.get(id);
    if (!doc || (user.role !== "admin" && doc.owner_id !== user.id)) throw new HttpError(404, "There is no such saved design.");
    store.projects.remove(doc.id);
    await unlink(join(designsDir, doc.filename)).catch(() => {});
    sendJson(res, 200, { doc: { id: doc.id }, message: "Deleted." });
  }

  // -- releases

  function listReleases(req, res, url) {
    const user = accountOf(req);
    const { platform, limit } = releaseQuery(url.search);
    if (platform && !PLATFORMS.includes(platform)) return sendJson(res, 200, { docs: [], totalDocs: 0 });
    // anyone may see a published build; only an administrator sees a draft
    const docs = store.releases
      .list()
      .filter((r) => (!platform || r.platform === platform) && (r.published === 1 || user?.role === "admin"))
      // by version, so the newest build is the newest version rather than the last upload
      .sort((a, b) => compareVersions(b.version, a.version) || (a.created_at < b.created_at ? 1 : -1))
      .slice(0, limit)
      .map(releaseOut);
    sendJson(res, 200, { docs, totalDocs: docs.length });
  }

  /**
   * The newest published build of a platform as the app's update check reads it:
   * the version, the notes, and where the file is. `{"doc":null}` when there is
   * none, which is not an error. No sign-in is needed: it is the same
   * information the releases list gives.
   */
  function latestRelease(req, res, url) {
    // the check asks plainly: /payload/releases/latest?platform=windows
    const params = new URLSearchParams(url.search);
    const platform = params.get("platform") || params.get("where[platform][equals]") || "";
    if (!platform || !PLATFORMS.includes(platform)) throw new HttpError(400, "Say which platform's build you want: ?platform=windows or android.");
    const newest = store.releases
      .list()
      .filter((r) => r.platform === platform && r.published === 1)
      .sort((a, b) => compareVersions(b.version, a.version) || (a.created_at < b.created_at ? 1 : -1))[0];
    sendJson(res, 200, { doc: newest ? releaseOut(newest) : null });
  }

  /**
   * A build's file, named the one way (scripts/release-name.mjs): the same
   * version uploaded again replaces the file and the row, so a re-uploaded
   * build is never a second copy the check has to choose between.
   */
  async function storeReleaseFile({ platform, version, temp, bytes, notes, published }) {
    const filename = releaseName(platform, version);
    if (!filename) throw new HttpError(400, `A version is numbers like 0.3.4 (or 0.4.0-beta.2), not “${version}”.`);
    await mkdir(releasesDir, { recursive: true });
    // replaced beside the old file and put in its place: an upload cut off leaves the old build
    const file = join(releasesDir, filename);
    await rename(temp, file);
    const existing = store.releases.byVersion(platform, version);
    const doc = existing
      ? store.releases.update({ ...existing, notes, filename, filesize: bytes, published })
      : store.releases.insert({ version, platform, published, notes, filename, filesize: bytes });
    return doc;
  }

  async function storeRelease({ platform, version, bytes, notes, published }) {
    const filename = releaseName(platform, version);
    if (!filename) throw new HttpError(400, `A version is numbers like 0.3.4 (or 0.4.0-beta.2), not “${version}”.`);
    await mkdir(releasesDir, { recursive: true });
    const temp = join(releasesDir, `.upload-${randomBytes(6).toString("hex")}.tmp`);
    await writeFile(temp, bytes);
    try {
      return await storeReleaseFile({ platform, version, temp, bytes: bytes.length, notes, published });
    } catch (e) {
      await unlink(temp).catch(() => {});
      throw e;
    }
  }

  /** Fetch a build from GitHub to `file`, refusing a host outside GitHub and more than `maxBytes`. */
  async function downloadReleaseFile(url, file, maxBytes) {
    let answer;
    try {
      answer = await fetch(url, {
        redirect: "follow",
        headers: { "User-Agent": "Yes-Cloud" },
        signal: AbortSignal.timeout(30 * 60 * 1000),
      });
    } catch {
      throw new HttpError(502, "The server could not reach GitHub for that build.");
    }
    if (!answer.ok) throw new HttpError(502, `GitHub answered ${answer.status} for that build.`);
    let final;
    try {
      final = new URL(answer.url);
    } catch {
      throw new HttpError(502, "GitHub sent an address the server cannot read.");
    }
    if (!isGithubAssetHost(final.hostname)) throw new HttpError(400, "That link did not stay on GitHub.");
    const announced = Number(answer.headers.get("content-length") || 0);
    if (announced > maxBytes) throw new HttpError(413, "That build is larger than 2 GB.");
    if (!answer.body) throw new HttpError(502, "GitHub sent no build.");
    let size = 0;
    const limit = new Transform({
      transform(chunk, _encoding, done) {
        size += chunk.length;
        if (size > maxBytes) return done(new HttpError(413, "That build is larger than 2 GB."));
        done(null, chunk);
      },
    });
    try {
      await pipeline(Readable.fromWeb(answer.body), limit, createWriteStream(file, { flags: "wx" }));
    } catch (e) {
      if (e instanceof HttpError) throw e;
      throw new HttpError(502, "The download from GitHub stopped before the build was complete.");
    }
    return size;
  }

  function pruneImports() {
    const now = Date.now();
    for (const [id, job] of importJobs) if (now - job.startedAt > IMPORT_TTL) importJobs.delete(id);
    for (const [id, job] of syncJobs)
      if (job.status !== "downloading" && now - job.startedAt > IMPORT_TTL) {
        syncJobs.delete(id);
        if (syncRunning?.id === id) syncRunning = null;
      }
  }

  async function runImport(job, { platform, version, url, notes, published }) {
    let temp = "";
    try {
      await mkdir(releasesDir, { recursive: true });
      temp = join(releasesDir, `.import-${randomBytes(8).toString("hex")}.tmp`);
      const bytes = await downloadReleaseFile(url, temp, MAX_RELEASE);
      if (!bytes) throw new HttpError(400, "GitHub sent an empty build.");
      const doc = await storeReleaseFile({ platform, version, temp, bytes, notes, published });
      temp = ""; // the file now has the build's release name
      job.status = "done";
      job.doc = releaseOut(doc);
      job.message = `Published ${doc.filename}.`;
    } catch (e) {
      job.status = "error";
      job.message = e instanceof HttpError ? e.message : "The server could not import that build.";
      if (!(e instanceof HttpError)) console.error(`Yes Cloud import: ${e?.stack ?? e}`);
    } finally {
      if (temp) await unlink(temp).catch(() => {});
      job.finishedAt = Date.now();
    }
  }

  /**
   * Start importing a build from a public GitHub Release. The download runs
   * after the answer: a large build takes longer than a proxy waits, but the
   * CI can ask for its status until it is stored.
   */
  async function importRelease(req, res) {
    requireAdminOrKey(req);
    const { data } = accountFromBody(await readJson(req));
    const platform = String(data.platform ?? "").trim();
    const version = String(data.version ?? "")
      .trim()
      .replace(/^v/i, "")
      .slice(0, 40);
    if (!PLATFORMS.includes(platform)) throw new HttpError(400, "Say which platform the build is: windows or android.");
    if (!validVersion(version)) throw new HttpError(400, "A version is numbers like 0.3.4 (or 0.4.0-beta.2).");
    const asset = githubReleaseAsset(data.url);
    if (!asset) throw new HttpError(400, "Give a GitHub release download link: https://github.com/<owner>/<repo>/releases/download/<tag>/<file>.");
    const ext = (/\.[a-z0-9]+$/i.exec(asset.filename)?.[0] ?? "").slice(1).toLowerCase();
    if (ext !== EXTENSIONS[platform].toLowerCase()) throw new HttpError(400, `A ${platform} build is a .${EXTENSIONS[platform]}, not a .${ext || "file"}.`);
    pruneImports();
    const id = randomBytes(8).toString("hex");
    const job = { id, status: "downloading", message: `GitHub is sending ${asset.filename}…`, startedAt: Date.now() };
    importJobs.set(id, job);
    void runImport(job, {
      platform,
      version,
      url: asset.url,
      notes: String(data.notes ?? "").slice(0, 20000),
      published: data.published !== false,
    });
    sendJson(res, 202, { job: id, message: job.message });
  }

  function importStatus(req, res, id) {
    requireAdminOrKey(req);
    pruneImports();
    const job = importJobs.get(id);
    if (!job) throw new HttpError(404, "That import is no longer running. Start it again.");
    sendJson(res, 200, { done: job.status !== "downloading", ok: job.status === "done", message: job.message, doc: job.doc ?? null });
  }

  /** Whether a release's file is already stored and published. */
  async function releaseIsStored(platform, version) {
    const filename = releaseName(platform, version);
    if (!filename) return false;
    const doc = store.releases.byVersion(platform, version);
    if (!doc || doc.published !== 1) return false;
    const file = await stat(join(releasesDir, doc.filename)).catch(() => null);
    return !!file?.isFile();
  }

  /**
   * The newest official GitHub Release: its version, notes and the two
   * installers. It must be a normal release, not a draft or a pre-release, and
   * each installer must have the one release name the app expects.
   */
  async function newestGithubRelease() {
    let answer;
    try {
      answer = await fetch(`https://api.github.com/repos/${RELEASE_REPO}/releases/latest`, {
        headers: { Accept: "application/vnd.github+json", "User-Agent": "Yes-Cloud" },
        signal: AbortSignal.timeout(30_000),
      });
    } catch {
      throw new HttpError(502, "The server could not reach GitHub for the newest release.");
    }
    if (!answer.ok) throw new HttpError(502, `GitHub answered ${answer.status} for the newest release.`);
    let release;
    try {
      release = await answer.json();
    } catch {
      throw new HttpError(502, "GitHub sent a release the server cannot read.");
    }
    if (!release || release.prerelease === true) throw new HttpError(409, "The newest GitHub release is a pre-release.");
    const version = String(release.tag_name ?? "")
      .trim()
      .replace(/^v/i, "")
      .slice(0, 40);
    if (!validVersion(version)) throw new HttpError(502, "GitHub's newest release has no version.");
    const assets = [];
    for (const platform of ["windows", "android"]) {
      const filename = releaseName(platform, version);
      const asset = Array.isArray(release.assets) ? release.assets.find((a) => a?.name === filename && typeof a?.browser_download_url === "string") : null;
      if (!asset) continue;
      const link = githubReleaseAsset(asset.browser_download_url);
      if (link && link.filename === filename) assets.push({ platform, filename, url: link.url });
    }
    if (!assets.length) throw new HttpError(502, `GitHub's ${version} release has no Windows or Android build.`);
    return { version, notes: String(release.body ?? "").slice(0, 20000), assets };
  }

  async function runSync(job, latest, assets) {
    try {
      await mkdir(releasesDir, { recursive: true });
      for (const asset of assets) {
        if (await releaseIsStored(asset.platform, latest.version)) continue;
        job.message = `Fetching ${asset.filename}…`;
        const temp = join(releasesDir, `.sync-${randomBytes(8).toString("hex")}.tmp`);
        try {
          const bytes = await downloadReleaseFile(asset.url, temp, MAX_RELEASE);
          if (!bytes) throw new HttpError(400, "GitHub sent an empty build.");
          await storeReleaseFile({ platform: asset.platform, version: latest.version, temp, bytes, notes: latest.notes, published: true });
        } finally {
          await unlink(temp).catch(() => {});
        }
        job.message = `Stored ${asset.filename}.`;
      }
      job.status = "done";
      job.message = `Published ${latest.version}.`;
    } catch (e) {
      job.status = "error";
      job.message = e instanceof HttpError ? e.message : "The server could not import that release.";
      if (!(e instanceof HttpError)) console.error(`Yes Cloud sync: ${e?.stack ?? e}`);
    } finally {
      job.finishedAt = Date.now();
      syncRunning = null;
    }
  }

  /**
   * Put the newest official GitHub Release in the update feed. This is public
   * on purpose: it only mirrors the project's own releases, and the release
   * job's API key cannot be a single point of failure for every device. A
   * second call while a sync runs joins that job, and a version already stored
   * is answered without a new download.
   */
  async function syncRelease(req, res) {
    if (syncRunning) return sendJson(res, 202, { job: syncRunning.id, version: syncRunning.version, message: syncRunning.message });
    // Claim the sync before the first await: two calls at once must not both
    // start a download into the same files.
    const id = randomBytes(8).toString("hex");
    const job = { id, version: "", status: "downloading", message: "Checking GitHub for the newest release…", startedAt: Date.now() };
    syncRunning = job;
    syncJobs.set(id, job);
    try {
      const latest = await newestGithubRelease();
      job.version = latest.version;
      job.message = `Fetching ${latest.version} from GitHub…`;
      const missing = [];
      for (const asset of latest.assets) if (!(await releaseIsStored(asset.platform, latest.version))) missing.push(asset);
      if (!missing.length) {
        job.status = "done";
        job.message = `${latest.version} is already published.`;
        job.finishedAt = Date.now();
        syncRunning = null;
        return sendJson(res, 200, { done: true, ok: true, version: latest.version, message: job.message });
      }
      void runSync(job, latest, missing);
      return sendJson(res, 202, { job: id, version: latest.version, message: job.message });
    } catch (e) {
      job.status = "error";
      job.message = e instanceof HttpError ? e.message : "The server could not read the newest release.";
      job.finishedAt = Date.now();
      syncRunning = null;
      throw e;
    }
  }

  function syncStatus(req, res, id) {
    pruneImports();
    const job = syncJobs.get(id);
    if (!job) throw new HttpError(404, "That sync is no longer running. Ask for it again.");
    sendJson(res, 200, {
      done: job.status !== "downloading",
      ok: job.status === "done",
      version: job.version,
      message: job.message,
    });
  }

  async function createRelease(req, res) {
    requireAdminOrKey(req);
    const type = String(req.headers["content-type"] || "");
    const boundary = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(type);
    if (!/^multipart\/form-data/i.test(type) || !boundary) throw new HttpError(400, "Send the installer as a form with a file.");
    const raw = await readBody(req, MAX_FILE);
    const part = multipart(raw, boundary[1] || boundary[2]);
    const ext = (/\.([a-z0-9]+)$/i.exec(part.filename || "")?.[1] ?? "").toLowerCase();
    const platforms = PLATFORMS.filter((p) => EXTENSIONS[p].toLowerCase() === ext);
    if (!platforms.length) throw new HttpError(400, "Upload a build: .exe for Windows, .apk for Android, .ipa, .dmg or .AppImage.");
    const meta = await readMeta(raw, boundary[1] || boundary[2]);
    // the extension says the platform unless the form says it; one that cannot be both is refused
    const platform = String(meta.platform ?? "").trim() || platforms[0];
    const version = String(meta.version ?? "")
      .trim()
      .slice(0, 40);
    if (!platforms.includes(platform))
      throw new HttpError(400, `A ${platform} build is a ${LABELS[platform] ?? "known build"}, not a .${ext}: upload the build for the platform you chose.`);
    if (!validVersion(version)) throw new HttpError(400, "A version is numbers like 0.3.4 (or 0.4.0-beta.2).");
    const doc = await storeRelease({
      platform,
      version,
      bytes: part.bytes,
      notes: String(meta.notes ?? "").slice(0, 20000),
      published: meta.published !== false,
    });
    sendJson(res, 200, { doc: releaseOut(doc), message: `Published ${releaseName(platform, version)}.` });
  }

  async function updateRelease(req, res, id) {
    requireAdminOrKey(req);
    const doc = store.releases.get(id);
    if (!doc) throw new HttpError(404, "There is no such build.");
    const body = await readJson(req);
    const data = accountFromBody(body).data;
    const platform = typeof data.platform === "string" ? data.platform : doc.platform;
    const version = typeof data.version === "string" ? data.version.trim().slice(0, 40) : doc.version;
    const notes = typeof data.notes === "string" ? data.notes.slice(0, 20000) : doc.notes;
    const published = typeof data.published === "boolean" ? data.published : doc.published === 1;
    if (!PLATFORMS.includes(platform) || !validVersion(version)) throw new HttpError(400, "A build needs a platform and a version like 0.3.4.");
    let updated = doc;
    if (platform !== doc.platform || version !== doc.version) {
      const other = store.releases.byVersion(platform, version);
      if (other && other.id !== doc.id) throw new HttpError(400, `There is already a ${platform} build for ${version}.`);
      // the platform and version live in the row; rewriting them through insert order keeps the API small
      store.releases.remove(doc.id);
      updated = store.releases.insert({ ...doc, version, platform, published, notes });
    } else updated = store.releases.update({ ...doc, published, notes });
    sendJson(res, 200, { doc: releaseOut(updated) });
  }

  async function removeRelease(req, res, id) {
    requireAdminOrKey(req);
    const doc = store.releases.get(id);
    if (!doc) throw new HttpError(404, "There is no such build.");
    store.releases.remove(doc.id);
    await unlink(join(releasesDir, doc.filename)).catch(() => {});
    sendJson(res, 200, { doc: { id: doc.id }, message: "Deleted." });
  }

  /** An installer: anyone for a published build, an administrator for a draft. */
  function sendReleaseFile(req, res, filename) {
    const doc = store.releases.byFilename(filename);
    if (!doc) throw new HttpError(404, "There is no such build.");
    // the panel's Download is a plain link: its signed cookie counts as an administrator
    const admin = accountOf(req)?.role === "admin" || !!cookieEmail(req);
    if (doc.published !== 1 && !admin) throw new HttpError(404, "There is no such build.");
    const ext = (/\.([a-z0-9]+)$/i.exec(doc.filename)?.[1] ?? "").toLowerCase();
    return streamFile(res, join(releasesDir, doc.filename), INSTALLER_MIME[ext] || "application/octet-stream");
  }

  // -- files and uploads

  /** A file from the media folder, as the browser's download. */
  async function streamFile(res, file, type) {
    const s = await stat(file).catch(() => null);
    if (!s?.isFile()) throw new HttpError(404, "There is no such file.");
    const name = file.split(/[\\/]/).pop();
    const display = decodeURIComponent(name.replace(/^[0-9a-f]{16}-/, ""));
    res.writeHead(200, {
      ...isolation,
      "Content-Type": type,
      "Content-Length": s.size,
      "Content-Disposition": `attachment; filename="${display.replace(/["\\]/g, "")}"; filename*=UTF-8''${encodeURIComponent(display)}`,
      "Cache-Control": "private, no-store",
    });
    createReadStream(file)
      .on("error", () => res.destroy())
      .pipe(res);
  }

  // -- the admin panel

  function adminLoginPage(res, error = "") {
    res.writeHead(200, { ...isolation, "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
    res.end(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Yes Cloud</title><style>
body{font:15px/1.5 system-ui,sans-serif;background:#f6f7f9;color:#1f2937;display:grid;place-items:center;min-height:100vh;margin:0}
main{background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:28px;width:320px;box-shadow:0 1px 2px rgba(0,0,0,.05)}
h1{font-size:18px;margin:0 0 4px}p{margin:0 0 16px;color:#6b7280;font-size:13px}
label{display:block;margin:0 0 12px;font-size:13px}input{display:block;width:100%;box-sizing:border-box;margin-top:4px;padding:8px 10px;border:1px solid #d1d5db;border-radius:8px;font:inherit}
button{width:100%;padding:9px;border:0;border-radius:8px;background:#0f766e;color:#fff;font:inherit;cursor:pointer}.err{color:#b91c1c;font-size:13px}
</style></head><body><main><h1>Yes Cloud</h1><p>Sign in with an administrator's email and password.</p>
${error ? `<p class="err">${error}</p>` : ""}
<form method="post" action="/payload/admin/login"><label>Email<input name="email" type="email" required autofocus autocomplete="username"></label>
<label>Password<input name="password" type="password" required autocomplete="current-password"></label><button>Sign in</button></form></main></body></html>`);
  }

  function adminPage(req, res, notice = "") {
    const users = store.users.list();
    const projects = store.projects.list(null);
    const byId = new Map(users.map((u) => [u.id, u]));
    const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
    const when = (iso) => (iso ? new Date(iso).toLocaleString() : "");
    const kb = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} kB`);
    const userRows = users
      .map(
        (u) => `<tr><td>${esc(u.email)}</td><td>${esc(u.name || "")}</td>
<td><form method="post" action="/payload/admin/user/${u.id}/role"><select name="role"><option${u.role === "admin" ? " selected" : ""}>admin</option><option${u.role === "user" ? " selected" : ""}>user</option></select><button class="sm">Set</button></form></td>
<td>${when(u.created_at)}</td><td>${projectCount(u.id)}</td>
<td><form method="post" action="/payload/admin/user/${u.id}/delete" onsubmit="return confirm('Delete this account and its saved designs?')"><button class="sm danger">Delete</button></form></td></tr>`,
      )
      .join("");
    const projectRows =
      projects
        .map(
          (
            p,
          ) => `<tr><td>${esc(p.title)}</td><td>${esc(byId.get(p.owner_id)?.email || "owner removed")}</td><td>${kb(p.filesize)}</td><td>${when(p.updated_at)}</td>
<td><a class="btn" href="/payload/projects/file/${encodeURIComponent(p.filename)}" download>Download</a> <form class="in" method="post" action="/payload/admin/project/${p.id}/delete" onsubmit="return confirm('Delete this saved design?')"><button class="sm danger">Delete</button></form></td></tr>`,
        )
        .join("") || `<tr><td colspan="5" class="muted">Nothing saved yet.</td></tr>`;
    const releaseForm = `<form class="grid" method="post" action="/payload/admin/releases" enctype="multipart/form-data">
<label>Build<input type="file" name="file" accept=".exe,.apk,.ipa,.dmg,.AppImage" required></label>
<label>Version<input name="version" placeholder="0.4.0 (from the file name when left empty)"></label>
<label>Platform<select name="platform"><option value="" selected>from the file</option>${PLATFORMS.map((p) => `<option>${p}</option>`).join("")}</select></label>
<label class="wide">Notes<textarea name="notes" rows="2" placeholder="What changed in this build"></textarea></label>
<button>Upload and publish</button></form>`;
    const releaseRows =
      store.releases
        .list()
        .map(
          (
            r,
          ) => `<tr><td>${esc(r.version)}</td><td>${esc(r.platform)}</td><td><code>${esc(releaseName(r.platform, r.version) ?? r.filename)}</code></td><td>${r.published ? "published" : "draft"}</td><td>${kb(r.filesize)}</td><td>${when(r.created_at)}</td>
<td><form class="in" method="post" action="/payload/admin/release/${r.id}/published"><button class="sm">${r.published ? "Unpublish" : "Publish"}</button></form> <a class="btn" href="/payload/releases/file/${encodeURIComponent(r.filename)}" download>Download</a> <form class="in" method="post" action="/payload/admin/releases/${r.id}/delete" onsubmit="return confirm('Delete this build?')"><button class="sm danger">Delete</button></form></td></tr>`,
        )
        .join("") || `<tr><td colspan="7" class="muted">No builds uploaded yet.</td></tr>`;
    res.writeHead(200, { ...isolation, "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
    res.end(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Yes Cloud admin</title><style>
body{font:14px/1.5 system-ui,sans-serif;background:#f6f7f9;color:#1f2937;margin:0;padding:24px}
main{max-width:1040px;margin:0 auto}h1{font-size:20px;margin:0 0 4px}h2{font-size:15px;margin:28px 0 8px}
p.top{color:#6b7280;margin:0 0 8px}table{width:100%;border-collapse:collapse;background:#fff;border:1px solid #e5e7eb;border-radius:10px;overflow:hidden}
th,td{text-align:left;padding:8px 10px;border-bottom:1px solid #f1f2f4;vertical-align:middle}th{font-size:12px;text-transform:uppercase;letter-spacing:.04em;color:#6b7280;background:#fafafa}
tr:last-child td{border-bottom:0}.muted{color:#9ca3af}form.in{display:inline}button,a.btn{display:inline-block;padding:5px 10px;border:1px solid #d1d5db;border-radius:7px;background:#fff;color:#1f2937;font:inherit;font-size:13px;cursor:pointer;text-decoration:none}
button.sm{padding:3px 8px;font-size:12px}.danger{color:#b91c1c;border-color:#fecaca}select,input,textarea{font:inherit;padding:5px 7px;border:1px solid #d1d5db;border-radius:7px}
.out{float:right;display:inline-flex;gap:8px;align-items:center;color:#6b7280;font-size:13px}
.notice{background:#ecfdf5;border:1px solid #a7f3d0;color:#065f46;padding:8px 12px;border-radius:8px;margin:12px 0;font-size:13px}
.grid{display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;background:#fff;border:1px solid #e5e7eb;border-radius:10px;padding:12px}
.grid label{font-size:12px;color:#6b7280;display:flex;flex-direction:column;gap:4px}.grid .wide{grid-column:1 / -1}.grid button{grid-column:1 / -1;background:#0f766e;color:#fff;border:0;padding:8px;font-size:14px}
</style></head><body><main><form class="out" method="post" action="/payload/admin/logout"><span>${esc(cookieEmail(req)?.email ?? "Signed in")}</span><button class="sm">Sign out</button></form>
<h1>Yes Cloud</h1><p class="top">Accounts, their saved designs and the app's releases. <a href="/">Open Yes</a></p>
${notice ? `<div class="notice">${esc(notice)}</div>` : ""}
<h2>Accounts</h2><table><tr><th>Email</th><th>Name</th><th>Role</th><th>Created</th><th>Designs</th><th></th></tr>${userRows}</table>
<h2>Saved designs</h2><table><tr><th>Title</th><th>Owner</th><th>Size</th><th>Updated</th><th></th></tr>${projectRows}</table>
<h2>App releases</h2>${releaseForm}<table style="margin-top:10px"><tr><th>Version</th><th>Platform</th><th>File</th><th>State</th><th>Size</th><th>Uploaded</th><th></th></tr>${releaseRows}</table>
</main></body></html>`);
  }

  /**
   * The panel's sign-in cookie: kept by the browser, so a reload does not ask
   * again. It holds the account's email as well as the signature, and the email
   * only counts if that account is still an administrator (a demoted one loses
   * the panel at once).
   */
  const adminCookieHeader = (user, secure) =>
    `yes_admin=${adminSignature(user)}.${Buffer.from(user.email).toString("base64url")}; Path=/payload; HttpOnly; SameSite=Lax; Max-Age=${365 * 24 * 60 * 60}${secure ? "; Secure" : ""}`;

  /** The signed-in administrator from the panel's cookie, or null. */
  function cookieEmail(req) {
    const value = String(req.headers.cookie || "")
      .split(/;\s*/)
      .find((c) => c.startsWith("yes_admin="))
      ?.slice("yes_admin=".length);
    const [signature, encoded] = (value || "").split(".");
    if (!signature || !encoded) return null;
    const user = store.users.byEmail(Buffer.from(encoded, "base64url").toString("utf8"));
    if (!user || user.role !== "admin") return null;
    const sent = Buffer.from(signature, "hex");
    const wanted = Buffer.from(adminSignature(user), "hex");
    return sent.length === wanted.length && timingSafeEqual(sent, wanted) ? user : null;
  }

  async function adminRoute(req, res, parts, secure) {
    const sub = parts[0] ?? "";
    if (sub === "logout") {
      res.writeHead(303, { "Set-Cookie": "yes_admin=; Path=/payload; HttpOnly; SameSite=Lax; Max-Age=0", Location: "/payload/admin" });
      return res.end();
    }
    if (sub === "login") {
      if (req.method !== "POST") return adminLoginPage(res);
      const form = new URLSearchParams((await readBody(req, 64 * 1024)).toString("utf8"));
      const email = String(form.get("email") || "")
        .trim()
        .toLowerCase();
      const user = store.users.byEmail(email);
      const lockedNow = user ? locked(user.id) : null;
      if (lockedNow) return adminLoginPage(res, "Too many wrong passwords. Try again in a few minutes.");
      const ok = user && user.role === "admin" && (await passwordMatches(user, String(form.get("password") || "")));
      if (!ok) {
        if (user) strikeFailed(user.id);
        // a designer's password is right but has no administrator rights: the same page either way
        return adminLoginPage(res, "That email and password are not an administrator's.");
      }
      strikes.delete(user.id);
      res.writeHead(303, { "Set-Cookie": adminCookieHeader(user, secure), Location: "/payload/admin" });
      return res.end();
    }
    // everything below needs the cookie; a form post with no cookie gets the form back
    // (the CI publishes a build with the server's API_KEY and Accept: application/json)
    const viaKey = hasApiKey(req);
    const script = String(req.headers.accept || "").includes("application/json") || viaKey;
    // the panel's forms: /payload/admin/user/:id/role, …/project/:id/delete, …/release/:id/published, …/releases (upload)
    const [id, action] = [parts[1], parts[2]];
    // a wrong API_KEY is a refused script, not a page: the key is never asked for by a form
    if (req.headers.authorization && !viaKey && !accountOf(req))
      return sendJson(res, 401, { message: "That API key was not accepted. Check that the server's API_KEY is the same value as YES_API_KEY." });
    // The key is for publishing builds, not for running the panel: it cannot
    // read accounts or designs, or change or delete either.
    if (viaKey) {
      // the panel deletes with /releases/:id/delete and publishes with /release/:id/published
      const releaseAction =
        req.method === "POST" &&
        ((sub === "releases" && !id) || ((sub === "release" || sub === "releases") && (action === "published" || action === "delete")));
      if (!releaseAction) return sendJson(res, 403, { message: "That API key may only publish, change and delete builds." });
    }
    if (script) requireAdminOrKey(req);
    if (!script && !cookieEmail(req)) return adminLoginPage(res);
    const back = (notice) => {
      if (!script) return (adminPage(req, res, notice), undefined);
      // a successful change is 200 even when its message does not start with a verb
      const done = /^(Deleted|Replaced|Published)/.test(notice) || / is now (published|a draft|an administrator|a designer)\.$/.test(notice);
      sendJson(res, done ? 200 : 400, { message: notice });
    };
    if (req.method === "POST" && sub === "user" && action === "role") {
      const form = new URLSearchParams((await readBody(req, 64 * 1024)).toString("utf8"));
      const role = form.get("role") === "admin" ? "admin" : "user";
      const user = store.users.byId(id);
      if (!user) return back("There is no such account.");
      if (user.role === "admin" && role === "user" && store.users.list().filter((u) => u.role === "admin").length <= 1)
        return back("That is the last administrator.");
      if (user.role === "admin" && role === "user" && cookieEmail(req)?.id === user.id) return back("An administrator cannot make themselves a designer.");
      store.users.update({ ...user, role });
      return back(`${user.email} is now a${role === "admin" ? "n administrator" : " designer"}.`);
    }
    if (req.method === "POST" && sub === "user" && action === "delete") {
      const user = store.users.byId(id);
      if (!user) return back("There is no such account.");
      if (user.role === "admin" && store.users.list().filter((u) => u.role === "admin").length <= 1)
        return back("That is the last administrator; make another account an administrator first.");
      for (const doc of store.projects.ofUser(user.id)) await unlink(join(designsDir, doc.filename)).catch(() => {});
      store.users.remove(user.id);
      return back(`Deleted ${user.email} and ${projectCount(user.id)} saved designs.`);
    }
    if (req.method === "POST" && sub === "project" && action === "delete") {
      const doc = store.projects.get(id);
      if (!doc) return back("There is no such saved design.");
      store.projects.remove(doc.id);
      await unlink(join(designsDir, doc.filename)).catch(() => {});
      return back(`Deleted “${doc.title}”.`);
    }
    if (req.method === "POST" && sub === "releases" && !id) {
      const type = String(req.headers["content-type"] || "");
      const boundary = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(type);
      if (!/^multipart\/form-data/i.test(type) || !boundary) return back("Choose an installer to upload.");
      const raw = await readBody(req, MAX_FILE);
      const form = multipartFields(raw, boundary[1] || boundary[2]);
      const file = form.files.find((f) => f.filename);
      if (!file) return back("Choose an installer to upload.");
      const ext = (/\.([a-z0-9]+)$/i.exec(file.filename)?.[1] ?? "").toLowerCase();
      const platforms = PLATFORMS.filter((p) => EXTENSIONS[p].toLowerCase() === ext);
      if (!platforms.length) return back("Upload a build: .exe for Windows, .apk for Android, .ipa, .dmg or .AppImage.");
      const platform = String(form.fields.platform ?? "").trim() || platforms[0];
      // the version can come from the file CI named (Yes-0.3.5-android.apk)
      const version = (String(form.fields.version ?? "").trim() || versionInName(file.filename)).slice(0, 40);
      if (!platforms.includes(platform))
        return back(`A ${platform} build is a ${LABELS[platform] ?? "known build"}, not a .${ext}: upload the build for the platform you chose.`);
      if (!validVersion(version)) return back("A version is numbers like 0.3.4 (or 0.4.0-beta.2).");
      let existed = false;
      try {
        existed = !!store.releases.byVersion(platform, version);
        await storeRelease({
          platform,
          version,
          bytes: file.bytes,
          notes: String(form.fields.notes ?? "").slice(0, 20000),
          published: true,
        });
      } catch (e) {
        if (e instanceof HttpError) return back(e.message);
        throw e;
      }
      return back(`${existed ? "Replaced" : "Published"} ${releaseName(platform, version)}.`);
    }
    if (req.method === "POST" && (sub === "release" || sub === "releases") && action === "published") {
      const doc = store.releases.get(id);
      if (!doc) return back("There is no such build.");
      store.releases.update({ ...doc, published: doc.published !== 1 });
      return back(`${doc.platform} ${doc.version} is now ${doc.published === 1 ? "a draft" : "published"}.`);
    }
    if (req.method === "POST" && (sub === "release" || sub === "releases") && action === "delete") {
      const doc = store.releases.get(id);
      if (!doc) return back("There is no such build.");
      store.releases.remove(doc.id);
      await unlink(join(releasesDir, doc.filename)).catch(() => {});
      return back(`Deleted ${doc.platform} ${doc.version}.`);
    }
    if (req.method !== "GET") return back("Nothing happened: that is not one of the panel's forms.");
    adminPage(req, res);
  }

  /** Every field of a multipart form, with its files kept apart. */
  function multipartFields(raw, boundary) {
    const fields = {};
    const files = [];
    const delimiter = Buffer.from(`--${boundary}`);
    let at = raw.indexOf(delimiter);
    while (at !== -1) {
      const next = raw.indexOf(delimiter, at + delimiter.length);
      if (next === -1) break;
      const part = raw.subarray(at + delimiter.length, next).subarray(2, -2);
      const split = part.indexOf("\r\n\r\n");
      if (split !== -1) {
        const head = part.subarray(0, split).toString("latin1");
        const name = /(?:^|[;\s])name="([^"]*)"/i.exec(head)?.[1];
        const filename = /(?:^|[;\s])filename="([^"]*)"/i.exec(head)?.[1];
        if (name) {
          if (filename) files.push({ name, filename, bytes: part.subarray(split + 4) });
          else fields[name] = part.subarray(split + 4).toString("utf8");
        }
      }
      at = next;
    }
    return { fields, files };
  }

  // -- the routes

  /**
   * Serve one /payload request. Returns false for a path the API does not own.
   * `secure` marks the admin panel's cookie Secure (the request came over HTTPS).
   */
  async function handle(req, res, url, secure = false) {
    // The Windows and Android apps ask from their own origin (tauri://localhost)
    // for the server's: a browser sends the preflight first, and the JSON-type
    // headers need the origin echoed back and Authorization allowed. There are
    // no cookies on this API (the token is a header) and no credentials are
    // allowed, so any page may call it and read the token's own answers only.
    const origin = String(req.headers.origin || "");
    if (origin) {
      res.setHeader("Access-Control-Allow-Origin", origin === "null" ? "*" : origin);
      res.setHeader("Vary", "Origin");
    }
    if ((req.method || "GET") === "OPTIONS") {
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", String(req.headers["access-control-request-headers"] || "Authorization, Content-Type, Accept"));
      res.setHeader("Access-Control-Max-Age", "600");
      res.writeHead(204);
      res.end();
      return true;
    }
    const parts = url.pathname
      .slice("/payload".length)
      .split("/")
      .filter(Boolean)
      .map((p) => {
        try {
          return decodeURIComponent(p);
        } catch {
          return p;
        }
      });
    const [head, ...rest] = parts;
    const method = req.method || "GET";

    if (head === "admin") return void (await adminRoute(req, res, rest, secure));

    if (!head) {
      sendJson(res, 200, { message: "Yes Cloud: accounts and saved designs. The panel is at /payload/admin." });
      return true;
    }

    if (head === "users") {
      if (!rest.length) {
        if (method === "POST") return void (await createUser(req, res));
        if (method === "GET") return void listUsers(req, res);
      }
      if (rest.length === 1 && rest[0] === "login" && method === "POST") return void (await login(req, res));
      if (rest.length === 1 && rest[0] === "logout" && method === "POST") return void logout(req, res);
      if (rest.length === 2 && rest[0] === "me" && rest[1] === "password" && method === "POST") return void (await changePassword(req, res));
      if (rest.length === 1 && rest[0] === "me" && method === "GET") return void me(req, res);
      if (rest.length === 2 && rest[1] === "role" && method === "POST") return void (await setRole(req, res, rest[0]));
      if (rest.length === 1 && method === "DELETE") return void (await removeUser(req, res, rest[0]));
      if (rest.length === 1 && method === "GET") {
        requireAdmin(req);
        const doc = store.users.byId(rest[0]);
        if (!doc) throw new HttpError(404, "There is no such account.");
        return void sendJson(res, 200, { doc: userOut(doc) });
      }
      throw new HttpError(405, "That is not something the accounts API does.");
    }

    if (head === "settings") {
      if (!rest.length && method === "GET") return void getSettings(req, res);
      if (!rest.length && method === "PUT") return void (await putSettings(req, res));
      throw new HttpError(405, "That is not something the settings API does.");
    }

    if (head === "projects") {
      if (!rest.length && method === "GET") return void listProjects(req, res, url);
      if (!rest.length && method === "POST") return void (await uploadProject(req, res));
      if (rest.length === 1 && rest[0] === "autosaved" && method === "GET") return void autosavedOf(req, res);
      if (rest.length === 2 && rest[0] !== "file" && rest[0] !== "autosaved") {
        if (rest[1] === "content" && method === "PUT") return void (await writeProjectContent(req, res, rest[0], url));
        if (rest[1] === "autosave" && method === "POST") return void (await markAutosaved(req, res, rest[0]));
      }
      if (rest.length === 2 && rest[0] === "file" && method === "GET") {
        const doc = store.projects.byFilename(rest[1]);
        const user = accountOf(req);
        // the admin panel's signed cookie can download any design; a session its owner's
        const admin = user?.role === "admin" || !!cookieEmail(req);
        if (!doc || (!admin && (!user || doc.owner_id !== user.id)))
          return void sendJson(res, 401, { message: "Your Yes Cloud session has ended. Sign in again." });
        return void (await streamFile(res, join(designsDir, doc.filename), "application/json; charset=utf-8"));
      }
      if (rest.length >= 1 && rest.length <= 2 && rest[0] !== "file") {
        if (method === "PATCH") return void (await updateProject(req, res, rest[0]));
        if (method === "DELETE") return void (await removeProject(req, res, rest[0]));
      }
      throw new HttpError(405, "That is not something the saved designs API does.");
    }

    if (head === "releases") {
      if (!rest.length && method === "GET") return void listReleases(req, res, url);
      if (rest.length === 1 && rest[0] === "latest" && method === "GET") return void latestRelease(req, res, url);
      if (rest.length === 1 && rest[0] === "sync" && method === "POST") return void (await syncRelease(req, res));
      if (rest.length === 2 && rest[0] === "sync" && method === "GET") return void syncStatus(req, res, rest[1]);
      if (rest.length === 1 && rest[0] === "import" && method === "POST") return void (await importRelease(req, res));
      if (rest.length === 2 && rest[0] === "import" && method === "GET") return void importStatus(req, res, rest[1]);
      if (!rest.length && method === "POST") return void (await createRelease(req, res));
      if (rest.length === 2 && rest[0] === "file" && method === "GET") return void (await sendReleaseFile(req, res, rest[1]));
      if (rest.length === 1) {
        if (method === "PATCH") return void (await updateRelease(req, res, rest[0]));
        if (method === "DELETE") return void (await removeRelease(req, res, rest[0]));
      }
      throw new HttpError(405, "That is not something the releases API does.");
    }

    throw new HttpError(404, "There is no such endpoint.");
  }

  /** A request answered by the API, or by its own error reply when it throws. */
  async function serve(req, res, url, secure = false) {
    try {
      await handle(req, res, url, secure);
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 500;
      if (!(e instanceof HttpError)) console.error(`Yes Cloud: ${e?.stack ?? e}`);
      if (!res.headersSent) sendJson(res, status, { message: status === 500 ? "Yes Cloud could not finish that request." : e.message });
      else res.destroy();
    }
  }

  return { serve };
}
