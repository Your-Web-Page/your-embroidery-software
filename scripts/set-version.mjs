// One version for a build: `node scripts/set-version.mjs 0.3.11` (the CI runs
// it for every release). It writes the version into the files the builds read,
// so the release tag, the file names, the app's About box and the container all
// say the same thing.

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { validVersion } from "./release-name.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const version = String(process.argv[2] ?? "").trim();

if (!validVersion(version)) {
  console.error(`"${version}" is not a version of three numbers, like 0.3.11.`);
  process.exit(1);
}

const fail = (why) => {
  console.error(why);
  process.exit(1);
};

/** The first `"version": "…"`, so the file keeps its own layout. */
function setJsonVersion(path) {
  const file = join(root, path);
  const text = readFileSync(file, "utf8");
  const next = text.replace(/("version"[ \t]*:[ \t]*")[^"]*(")/, `$1${version}$2`);
  if (next === text) fail(`${path} has no version to set.`);
  writeFileSync(file, next);
}

setJsonVersion("src-tauri/tauri.conf.json");
setJsonVersion("ui/package.json");

// the lock file carries the app's version twice: the package and its own entry
const lockPath = join(root, "ui/package-lock.json");
const lock = JSON.parse(readFileSync(lockPath, "utf8"));
lock.version = version;
if (lock.packages && lock.packages[""]) lock.packages[""].version = version;
writeFileSync(lockPath, `${JSON.stringify(lock, null, 2)}\n`);

// the workspace's own version ([workspace.package] in Cargo.toml)
const cargoPath = join(root, "Cargo.toml");
const cargo = readFileSync(cargoPath, "utf8");
const nextCargo = cargo.replace(/^version = "[^"]*"$/m, `version = "${version}"`);
if (nextCargo === cargo) fail("Cargo.toml has no workspace version to set.");
writeFileSync(cargoPath, nextCargo);

console.log(`Version: ${version}`);
