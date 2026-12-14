// Yes Cloud's data: one SQLite file (Node's own node:sqlite, so nothing to
// install) holding accounts, their saved designs, their machines and hoops and
// the app releases. The
// tables are made on first start; a database made by an earlier version keeps
// its rows.
//
//   DATABASE_URL  file:/data/db/yes.db (default: <DATA_DIR>/db/yes.db, or ./yes.db here)
//
// The file is on the data volume in the image, so rebuilds and updates keep it.

import { randomBytes } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

/** The database file behind `DATABASE_URL` (`file:` counts as a path), created if missing. */
export function databasePath(dataDir) {
  const url = String(process.env.DATABASE_URL || "").trim();
  if (/^postgres(ql)?:\/\//i.test(url)) throw new Error("Yes Cloud keeps its accounts in SQLite, not Postgres: unset DATABASE_URL, or give a file: path.");
  const file = url.startsWith("file:") ? url.slice("file:".length) : url || resolve(dataDir, "db", "yes.db");
  const path = resolve(file);
  mkdirSync(dirname(path), { recursive: true });
  return path;
}

/** The schema. Every statement is `IF NOT EXISTS`, so it runs on every start. */
const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL COLLATE NOCASE UNIQUE,
  name TEXT,
  role TEXT NOT NULL DEFAULT 'user',
  salt TEXT NOT NULL,
  hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user_id);
CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  design_name TEXT,
  app_version TEXT,
  filename TEXT NOT NULL UNIQUE,
  filesize INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  -- the editor auto-saving this design (PUT …/content), so switching it off can stop it
  autosaved INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS projects_owner ON projects (owner_id, updated_at);
CREATE TABLE IF NOT EXISTS releases (
  id TEXT PRIMARY KEY,
  version TEXT NOT NULL,
  platform TEXT NOT NULL,
  published INTEGER NOT NULL DEFAULT 1,
  notes TEXT,
  filename TEXT NOT NULL UNIQUE,
  filesize INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS releases_platform ON releases (platform, created_at);
CREATE TABLE IF NOT EXISTS account_settings (
  owner_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;

export function openDatabase(path) {
  const db = new DatabaseSync(path);
  // WAL: a reading request does not wait for a save, and a backup can copy the
  // file while the server runs
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
  db.exec(SCHEMA);
  // a database made before a column was added gets it (SQLite cannot add one IF NOT EXISTS)
  const columns = db
    .prepare("PRAGMA table_info(projects)")
    .all()
    .map((c) => c.name);
  if (!columns.includes("autosaved")) db.exec("ALTER TABLE projects ADD COLUMN autosaved INTEGER NOT NULL DEFAULT 0");
  return queries(db);
}

/** The statements Yes Cloud runs, prepared once. */
function queries(db) {
  const q = {
    countUsers: db.prepare("SELECT COUNT(*) AS n FROM users"),
    userByEmail: db.prepare("SELECT * FROM users WHERE email = ?"),
    userById: db.prepare("SELECT * FROM users WHERE id = ?"),
    insertUser: db.prepare("INSERT INTO users (email, name, role, salt, hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)"),
    updateUser: db.prepare("UPDATE users SET email = ?, name = ?, role = ?, salt = ?, hash = ?, updated_at = ? WHERE id = ?"),
    deleteUser: db.prepare("DELETE FROM users WHERE id = ?"),
    deleteSessionsOf: db.prepare("DELETE FROM sessions WHERE user_id = ?"),
    clearSessions: db.prepare("DELETE FROM sessions"),
    meta: db.prepare("SELECT value FROM meta WHERE key = ?"),
    setMeta: db.prepare("INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"),
    listUsers: db.prepare("SELECT * FROM users ORDER BY created_at, id"),
    insertSession: db.prepare("INSERT INTO sessions (token_hash, user_id, created_at) VALUES (?, ?, ?)"),
    sessionUser: db.prepare("SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?"),
    deleteSession: db.prepare("DELETE FROM sessions WHERE token_hash = ?"),
    project: db.prepare("SELECT * FROM projects WHERE id = ?"),
    projectByFilename: db.prepare("SELECT * FROM projects WHERE filename = ?"),
    projectsOf: db.prepare("SELECT * FROM projects WHERE owner_id = ? ORDER BY updated_at DESC"),
    allProjects: db.prepare("SELECT * FROM projects ORDER BY updated_at DESC"),
    insertProject: db.prepare(
      "INSERT INTO projects (id, owner_id, title, design_name, app_version, filename, filesize, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    ),
    updateProject: db.prepare("UPDATE projects SET title = ?, design_name = ?, filename = ?, filesize = ?, updated_at = ? WHERE id = ?"),
    autosaved: db.prepare("SELECT * FROM projects WHERE owner_id = ? AND autosaved = 1 ORDER BY updated_at DESC LIMIT 1"),
    deleteProject: db.prepare("DELETE FROM projects WHERE id = ?"),
    release: db.prepare("SELECT * FROM releases WHERE id = ?"),
    releaseByFilename: db.prepare("SELECT * FROM releases WHERE filename = ?"),
    releaseByVersion: db.prepare("SELECT * FROM releases WHERE platform = ? AND version = ?"),
    insertRelease: db.prepare("INSERT INTO releases (id, version, platform, published, notes, filename, filesize, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"),
    updateRelease: db.prepare("UPDATE releases SET published = ?, notes = ?, filename = ?, filesize = ? WHERE id = ?"),
    deleteRelease: db.prepare("DELETE FROM releases WHERE id = ?"),
    publishedReleases: db.prepare("SELECT * FROM releases WHERE published = 1 AND platform = ? ORDER BY created_at DESC LIMIT ?"),
    allReleases: db.prepare("SELECT * FROM releases ORDER BY created_at DESC"),
    accountSettings: db.prepare("SELECT * FROM account_settings WHERE owner_id = ?"),
    saveAccountSettings: db.prepare(
      "INSERT INTO account_settings (owner_id, json, updated_at) VALUES (?, ?, ?) ON CONFLICT(owner_id) DO UPDATE SET json = excluded.json, updated_at = excluded.updated_at",
    ),
  };
  return {
    db,
    users: {
      count: () => q.countUsers.get().n,
      byEmail: (email) => q.userByEmail.get(email) ?? null,
      byId: (id) => q.userById.get(Number(id)) ?? null,
      list: () => q.listUsers.all(),
      insert: (u) => {
        const now = new Date().toISOString();
        const r = q.insertUser.run(u.email, u.name ?? null, u.role, u.salt, u.hash, now, now);
        return q.userById.get(Number(r.lastInsertRowid));
      },
      update: (u) => {
        q.updateUser.run(u.email, u.name ?? null, u.role, u.salt, u.hash, new Date().toISOString(), u.id);
        return q.userById.get(Number(u.id));
      },
      remove: (id) => q.deleteUser.run(Number(id)),
      signOutEverywhere: (id) => q.deleteSessionsOf.run(Number(id)),
    },
    sessions: {
      add: (tokenHash, userId) => q.insertSession.run(tokenHash, Number(userId), new Date().toISOString()),
      user: (tokenHash) => q.sessionUser.get(tokenHash) ?? null,
      remove: (tokenHash) => q.deleteSession.run(tokenHash),
      clear: () => q.clearSessions.run(),
    },
    meta: {
      get: (key) => q.meta.get(String(key))?.value ?? null,
      set: (key, value) => q.setMeta.run(String(key), String(value)),
    },
    projects: {
      get: (id) => q.project.get(String(id)) ?? null,
      byFilename: (filename) => q.projectByFilename.get(String(filename)) ?? null,
      list: (ownerId) => (ownerId == null ? q.allProjects.all() : q.projectsOf.all(Number(ownerId))),
      insert: (p) => {
        const now = new Date().toISOString();
        const id = randomBytes(8).toString("hex");
        q.insertProject.run(id, Number(p.ownerId), p.title, p.designName ?? null, p.appVersion ?? null, p.filename, p.filesize, now, now);
        return q.project.get(id);
      },
      update: (p) => {
        q.updateProject.run(p.title, p.designName ?? null, p.filename, p.filesize, new Date().toISOString(), p.id);
        return q.project.get(p.id);
      },
      /** The file changed (the editor's autosave): same record, new size and time. */
      touch: (id, filesize) => {
        const doc = q.project.get(String(id));
        if (!doc) return null;
        q.updateProject.run(doc.title, doc.design_name ?? null, doc.filename, filesize, new Date().toISOString(), doc.id);
        return q.project.get(doc.id);
      },
      /** Mark one design as the one the editor keeps auto-saving for this account. */
      setAutosaved: (ownerId, id) => {
        db.prepare("UPDATE projects SET autosaved = CASE WHEN id = ? THEN 1 ELSE 0 END WHERE owner_id = ?").run(String(id), Number(ownerId));
      },
      /** The design the editor auto-saves for this account, if one is marked. */
      autosaved: (ownerId) => q.autosaved.get(Number(ownerId)) ?? null,
      remove: (id) => q.deleteProject.run(String(id)),
      ofUser: (ownerId) => q.projectsOf.all(Number(ownerId)),
    },
    releases: {
      get: (id) => q.release.get(String(id)) ?? null,
      byFilename: (filename) => q.releaseByFilename.get(String(filename)) ?? null,
      byVersion: (platform, version) => q.releaseByVersion.get(String(platform), String(version)) ?? null,
      list: () => q.allReleases.all(),
      published: (platform, limit) => q.publishedReleases.all(String(platform), Number(limit)),
      insert: (r) => {
        const id = randomBytes(8).toString("hex");
        q.insertRelease.run(id, r.version, r.platform, r.published ? 1 : 0, r.notes ?? null, r.filename, r.filesize, new Date().toISOString());
        return q.release.get(id);
      },
      update: (r) => {
        q.updateRelease.run(r.published ? 1 : 0, r.notes ?? null, r.filename, r.filesize, r.id);
        return q.release.get(r.id);
      },
      remove: (id) => q.deleteRelease.run(String(id)),
    },
    /** The account's own saved values (its machines): one JSON object per account. */
    settings: {
      get: (ownerId) => q.accountSettings.get(Number(ownerId)) ?? null,
      save: (ownerId, json) => {
        q.saveAccountSettings.run(Number(ownerId), String(json), new Date().toISOString());
        return q.accountSettings.get(Number(ownerId)) ?? null;
      },
    },
  };
}
