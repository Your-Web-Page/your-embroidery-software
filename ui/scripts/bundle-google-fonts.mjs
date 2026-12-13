// Bundle the Google Fonts catalogue into ui/public/fonts/google/index.json.
//
//   node ui/scripts/bundle-google-fonts.mjs
//
// Family names and categories come from Google Fonts' own catalogue metadata.
// The file each family is downloaded from comes from the google/fonts
// repository, pinned to the commit of its main branch at the time this ran:
// the app fetches that file from raw.githubusercontent.com when the user picks
// the family (Fonts ▸ Google fonts) and stores it like an imported TTF.
//
// One file per family: its static Regular when it ships one (the safest for
// opentype.js), else its variable font, else any upright style. Names are
// matched on the family name without spaces or punctuation, which is how the
// repository names its directories.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const META = "https://fonts.google.com/metadata/fonts";
const REPO = "google/fonts";
const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.resolve(here, "../public/fonts/google");

async function getJson(url, headers = {}) {
  const r = await fetch(url, { headers: { Accept: "application/json", "User-Agent": "yes-font-bundler", ...headers } });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.json();
}

console.log("Google Fonts catalogue…");
const meta = await getJson(META);
const families = meta.familyMetadataList.map((f) => ({ name: f.family, category: f.category ?? "" }));

console.log("google/fonts tree…");
const head = await getJson(`https://api.github.com/repos/${REPO}/commits/main`);
const commit = head.sha;
const tree = await getJson(`https://api.github.com/repos/${REPO}/git/trees/${commit}?recursive=1`, { Accept: "application/vnd.github+json" });
if (tree.truncated) throw new Error("github returned a truncated tree: rerun, or list ofl/ apache/ ufl/ in pages");

// the .ttf files of every family folder: ofl/<id>, apache/<id>, ufl/<id>
const dirs = new Map();
for (const e of tree.tree) {
  const m = /^(ofl|apache|ufl)\/([^/]+)\/([^/]+\.ttf)$/.exec(e.path);
  if (!m) continue;
  const dir = `${m[1]}/${m[2]}`;
  dirs.set(dir, [...(dirs.get(dir) ?? []), m[3]]);
}
const byId = new Map([...dirs.keys()].map((dir) => [dir.split("/")[1], dir]));

const LICENSES = { ofl: "SIL Open Font License 1.1", apache: "Apache License 2.0", ufl: "Ubuntu Font Licence 1.0" };

/** Static Regular first, then the variable font, then any upright style. */
const rank = (f) => (/-Regular\.ttf$/i.test(f) ? 0 : /-Italic|-Oblique/i.test(f) ? 9 : /\[[a-z,]+\]/i.test(f) ? 1 : 2);
const pick = (files) => [...files].sort((a, b) => rank(a) - rank(b))[0];

const id = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const category = (c) => {
  const words = c.replace(/_/g, " ").toLowerCase();
  return words ? words[0].toUpperCase() + words.slice(1) : "";
};

const fonts = [];
const missing = [];
for (const f of families) {
  const dir = byId.get(id(f.name));
  if (!dir) {
    missing.push(f.name);
    continue;
  }
  const file = pick(dirs.get(dir));
  fonts.push({
    id: id(f.name),
    name: f.name,
    category: category(f.category),
    dir,
    file,
    license: LICENSES[dir.split("/")[0]] ?? "",
  });
}
fonts.sort((a, b) => a.name.localeCompare(b.name));

fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, "index.json"), JSON.stringify({ source: `https://github.com/${REPO}`, commit, fonts }, null, 0) + "\n");

const bytes = fs.statSync(path.join(out, "index.json")).size;
console.log(`${fonts.length} families · ${(bytes / 1000).toFixed(0)} kB → public/fonts/google/index.json`);
if (missing.length)
  console.log(`${missing.length} families have no folder in the repository: ${missing.slice(0, 8).join(", ")}${missing.length > 8 ? " …" : ""}`);
