// Copy the fonts installed on this computer into the app's own font folder,
// ui/public/fonts/local, with a manifest the editor reads.
//
//   node ui/scripts/bundle-system-fonts.mjs                 (this PC's fonts)
//   node ui/scripts/bundle-system-fonts.mjs <folder>
//   node ui/scripts/bundle-system-fonts.mjs <folder> --max-mb 8
//
// Every font in the folder appears in Lettering ▸ Outline fonts (see
// lib/fonts.ts, bundledOutline), so lettering works the same on every
// computer and without the browser's "allow system fonts" permission.
//
// Licence: these files belong to their publishers. Most Windows fonts may not
// be shared, and may not be shipped inside an installer. The folder is listed
// in .gitignore and stays on this computer; delete it before you build an
// installer for other people.

import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const opentype = require("opentype.js");

const args = process.argv.slice(2);
let maxMb = 8;
const flag = args.indexOf("--max-mb");
if (flag >= 0) {
  maxMb = Number(args[flag + 1]);
  args.splice(flag, 2);
}
const src = args[0] ?? path.join(process.env.WINDIR || "C:\\Windows", "Fonts");

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.resolve(here, "../public/fonts/local");

if (!fs.existsSync(src)) {
  console.error(`usage: node ui/scripts/bundle-system-fonts.mjs <font folder>\n${src} is not a folder`);
  process.exit(1);
}

/** A name-table value: opentype.js gives a string or a record by language. */
const text = (v) => (typeof v === "string" ? v : v ? (v.en ?? Object.values(v).find(Boolean) ?? "") : "");

const files = fs
  .readdirSync(src)
  .filter((f) => /\.(ttf|otf)$/i.test(f))
  .sort();

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

const fonts = [];
const seen = new Set();
let bytes = 0;
let skippedBig = 0;
let skippedBad = 0;
for (const name of files) {
  const file = path.join(src, name);
  const size = fs.statSync(file).size;
  if (size > maxMb * 1024 * 1024) {
    skippedBig++;
    continue;
  }
  let font;
  try {
    const buf = fs.readFileSync(file);
    font = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  } catch {
    skippedBad++; // not a font this app can read
    continue;
  }
  const n = font.names ?? {};
  const family = text(n.fontFamily) || text(n.preferredFamily) || text(n.fullName) || name.replace(/\.(ttf|otf)$/i, "");
  const style = text(n.fontSubfamily) || text(n.preferredSubfamily) || "Regular";
  const full = text(n.fullName) || `${family} ${style}`;
  // the name a person looks for: the family, plus the style when it is not the plain one
  const label = /^(regular|book|normal)$/i.test(style) ? family : `${family} ${style}`;
  const lower = name.toLowerCase();
  if (seen.has(lower)) continue; // the same family twice under two names
  seen.add(lower);
  fs.copyFileSync(file, path.join(out, lower));
  bytes += size;
  fonts.push({
    name: label,
    file: `local/${lower}`,
    fullName: full,
    family,
    style,
    glyphs: (font.glyphNames ?? []).length,
    // no licence text comes with an installed font: the user's own copy only
    license: "Installed on this computer — not for sharing",
  });
}

fonts.sort((a, b) => a.name.localeCompare(b.name));
const manifest = {
  source: src,
  copied: new Date().toISOString().slice(0, 10),
  note: "Fonts from this computer, kept in the app's own folder. Their licences allow use on this computer only: do not share them, and remove this folder before you build an installer for other people.",
  fonts,
};
fs.writeFileSync(path.join(out, "index.json"), JSON.stringify(manifest, null, 1) + "\n");

console.log(
  `${fonts.length} fonts (${(bytes / 1e6).toFixed(1)} MB) → ui/public/fonts/local` +
    (skippedBig ? `\n${skippedBig} skipped: larger than ${maxMb} MB (--max-mb to keep them)` : "") +
    (skippedBad ? `\n${skippedBad} skipped: not a readable TTF/OTF` : ""),
);
