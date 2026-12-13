// Save every Google Fonts family into the app's own folder.
//
//   node ui/scripts/download-google-fonts.mjs
//   node ui/scripts/download-google-fonts.mjs --limit 50     (a trial run)
//   node ui/scripts/download-google-fonts.mjs --force        (again, over what is there)
//
// Reads public/google-fonts/index.json (the catalogue, pinned to a commit),
// downloads each family's file from google/fonts into
// public/google-fonts/<id>/<file>, and writes public/google-fonts/files.json.
// lib/googleFonts.ts reads that list: a family in the folder is picked from
// the folder, with no download and no network.
//
// These fonts are free to share (SIL Open Font License, Apache 2.0 or the
// Ubuntu Font Licence). They are still large: the whole catalogue is about a
// gigabyte, so the folder is in .gitignore.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const num = (flag, fallback) => {
  const i = args.indexOf(flag);
  return i >= 0 ? Number(args[i + 1]) : fallback;
};
const limit = num("--limit", Infinity);
const jobs = num("--jobs", 8);
const force = args.includes("--force");

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.resolve(here, "../public/google-fonts");
const index = JSON.parse(fs.readFileSync(path.join(out, "index.json"), "utf8"));
// the saved files stay on this computer: they are large, and easy to fetch again
fs.writeFileSync(path.join(out, ".gitignore"), "files.json\n*/\n");
const rows = index.fonts.slice(0, limit);
const RAW = `https://raw.githubusercontent.com/google/fonts/${index.commit}/`;

/** One family: its file under <id>/, or the reason it failed. */
async function save(row) {
  const dir = path.join(out, row.id);
  const file = path.join(dir, row.file);
  if (!force && fs.existsSync(file) && fs.statSync(file).size > 0) return { row, ok: true };
  let last = "";
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetch(RAW + `${row.dir}/${row.file}`);
      if (!r.ok) throw new Error(`${r.status}`);
      const bytes = new Uint8Array(await r.arrayBuffer());
      if (!bytes.length) throw new Error("empty file");
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(file, bytes);
      return { row, ok: true };
    } catch (e) {
      last = e?.message ?? String(e);
      if (attempt < 2) await new Promise((res) => setTimeout(res, 500 * (attempt + 1)));
    }
  }
  return { row, ok: false, error: last };
}

const saved = [];
const failed = [];
let done = 0;
const queue = [...rows];
const writeList = () => {
  const fonts = saved
    .map((r) => ({ id: r.id, name: r.name, category: r.category, license: r.license, file: `${r.id}/${r.file}` }))
    .sort((a, b) => a.name.localeCompare(b.name));
  fs.writeFileSync(
    path.join(out, "files.json"),
    JSON.stringify(
      { source: "https://github.com/google/fonts", commit: index.commit, note: "Saved in the app's folder by scripts/download-google-fonts.mjs.", fonts },
      null,
      0,
    ) + "\n",
  );
};
await Promise.all(
  Array.from({ length: jobs }, async () => {
    for (;;) {
      const row = queue.shift();
      if (!row) return;
      const res = await save(row);
      if (res.ok) saved.push(row);
      else failed.push(res);
      done++;
      if (done % 50 === 0) {
        console.log(`${done}/${rows.length} · ${saved.length} saved · ${failed.length} failed`);
        writeList();
      }
    }
  }),
);
writeList();
const bytes = saved.reduce((n, r) => n + fs.statSync(path.join(out, r.id, r.file)).size, 0);
console.log(`${saved.length} families (${(bytes / 1e6).toFixed(1)} MB) → ui/public/google-fonts`);
if (failed.length) {
  console.log(`${failed.length} failed:`);
  for (const f of failed.slice(0, 10)) console.log(`  ${f.row.name}: ${f.error}`);
  if (failed.length > 10) console.log("  …");
}
