// Bring accounts, saved designs and app releases over from the database an
// earlier version of Yes Cloud kept (payload.db), once. New installs need
// nothing: the server makes its own database and tables on first start.
//
//   node server/import-old.mjs [old payload.db]        (default: <DATA_DIR>/db/payload.db)
//
// Passwords cannot come across: an earlier copy hashed them with a scheme and its
// own secret, and nothing here can check those hashes. Each account is brought
// over fixed, so it is given a new password; the end of the run says how many
// there are. Files stay where they are (MEDIA_DIR).

import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { databasePath, openDatabase } from "./store.mjs";

const DATA = resolve(process.env.DATA_DIR || join(process.cwd(), "data"));
const oldPath = resolve(process.argv[2] || join(DATA, "db", "payload.db"));
if (!existsSync(oldPath)) {
  console.log(`There is no ${oldPath}; nothing to bring over.`);
  process.exit(0);
}

const old = new DatabaseSync(oldPath);
const store = openDatabase(databasePath(DATA));

const rows = (sql) => {
  try {
    return old.prepare(sql).all();
  } catch {
    return [];
  }
};

const oldUsers = rows("SELECT id, email, name, role, created_at FROM users");
const oldProjects = rows("SELECT id, title, owner_id, design_name, app_version, filename, filesize, created_at, updated_at FROM projects");
const oldReleases = rows("SELECT id, version, platform, published, notes, filename, filesize, created_at FROM releases");

let users = 0;
let projects = 0;
let releases = 0;
let skipped = 0;
// the old id → the new id, so designs keep their owner
const moved = new Map();
for (const u of oldUsers) {
  if (!u.email) continue;
  const existing = store.users.byEmail(u.email);
  if (existing) {
    moved.set(u.id, existing.id);
    continue;
  }
  // a hash no password produces: the account exists, and signs in again after an
  // administrator gives it a password (or is deleted, and signs up again)
  const salt = Array.from({ length: 16 }, () =>
    Math.floor(Math.random() * 256)
      .toString(16)
      .padStart(2, "0"),
  ).join("");
  const hash = "imported";
  const doc = store.users.insert({ email: u.email, name: u.name, role: u.role === "admin" ? "admin" : "user", salt, hash });
  moved.set(u.id, doc.id);
  users++;
  skipped++;
}

for (const p of oldProjects) {
  if (!p.filename || store.projects.byFilename(p.filename)) continue;
  const owner = moved.get(p.owner_id);
  if (!owner) continue;
  store.projects.insert({
    ownerId: owner,
    title: p.title || "Untitled design",
    designName: p.design_name,
    appVersion: p.app_version,
    filename: p.filename,
    filesize: p.filesize || 0,
  });
  projects++;
}

for (const r of oldReleases) {
  if (!r.filename || store.releases.byFilename(r.filename)) continue;
  store.releases.insert({
    version: r.version,
    platform: r.platform,
    published: r.published === 1 || r.published === true,
    notes: r.notes,
    filename: r.filename,
    filesize: r.filesize || 0,
  });
  releases++;
}

console.log(`Brought over ${users} accounts, ${projects} saved designs and ${releases} builds from ${oldPath}.`);
console.log(
  `The designs and installers stay where they are (MEDIA_DIR, ${process.env.MEDIA_DIR || join(DATA, "media")}), which is where this server reads them.`,
);
if (skipped)
  console.log(
    `\n${skipped} account(s) need a new password: this server checks passwords with its own scheme, so the old ones cannot be kept. Use the admin panel (/payload/admin, as an administrator) to delete them and let people sign up again, or change the password of an account you can still sign in to as.`,
  );
