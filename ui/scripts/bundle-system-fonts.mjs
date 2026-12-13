// Copy the fonts installed on this computer (the Windows Fonts folder) into
// ui/public/fonts/windows, with a manifest the editor reads.
//
//   node ui/scripts/bundle-system-fonts.mjs                 (this PC's fonts)
//   node ui/scripts/bundle-system-fonts.mjs <folder>
//   node ui/scripts/bundle-system-fonts.mjs <folder> --max-mb 8
//
// A collection (.ttc, several faces in one file) gives one font file per
// face, so every face is in the list. Bitmap fonts (.fon) are not fonts this
// app can stitch, so they are left out.
//
// Every font in the folder appears in Lettering ▸ Outline fonts (see
// lib/fonts.ts, bundledOutline), so lettering works the same on every
// computer and without the browser's "allow system fonts" permission.
//
// Licence: these files belong to their publishers. Most Windows fonts may not
// be shared, and may not be shipped inside an installer. This project keeps the
// folder in the repository on purpose; delete it before you build an installer
// for other people.

import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const opentype = require("opentype.js");

const args = process.argv.slice(2);
let maxMb = 64;
const flag = args.indexOf("--max-mb");
if (flag >= 0) {
  maxMb = Number(args[flag + 1]);
  args.splice(flag, 2);
}
const src = args[0] ?? path.join(process.env.WINDIR || "C:\\Windows", "Fonts");

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.resolve(here, "../public/fonts/windows");

if (!fs.existsSync(src)) {
  console.error(`usage: node ui/scripts/bundle-system-fonts.mjs <font folder>\n${src} is not a folder`);
  process.exit(1);
}

/** A name-table value: opentype.js gives a string or a record by language. */
const text = (v) => (typeof v === "string" ? v : v ? (v.en ?? Object.values(v).find(Boolean) ?? "") : "");

const files = fs
  .readdirSync(src)
  .filter((f) => /\.(ttf|otf|ttc)$/i.test(f))
  .sort();

/**
 * The faces of a TrueType collection (.ttc): one standalone font per face.
 * Its tables are shared between the faces, so each face is rebuilt as its own
 * sfnt file (header, table records, then the table data).
 */
function ttcFaces(buf) {
  if (buf.toString("latin1", 0, 4) !== "ttcf") return null;
  const num = buf.readUInt32BE(8);
  const faces = [];
  for (let i = 0; i < num; i++) {
    const off = buf.readUInt32BE(12 + i * 4);
    const numTables = buf.readUInt16BE(off + 4);
    const tables = [];
    for (let t = 0; t < numTables; t++) {
      const rec = off + 12 + t * 16;
      const tag = buf.toString("latin1", rec, rec + 4);
      const checksum = buf.readUInt32BE(rec + 4);
      const at = buf.readUInt32BE(rec + 8);
      const len = buf.readUInt32BE(rec + 12);
      tables.push({ tag, checksum, len, data: buf.subarray(at, at + len) });
    }
    let size = 12 + numTables * 16;
    for (const t of tables) size += Math.ceil(t.len / 4) * 4;
    const out = Buffer.alloc(size);
    buf.copy(out, 0, off, off + 4); // sfntVersion
    out.writeUInt16BE(numTables, 4);
    const pow = Math.floor(Math.log2(numTables || 1));
    out.writeUInt16BE(16 * 2 ** pow, 6); // searchRange
    out.writeUInt16BE(pow, 8); // entrySelector
    out.writeUInt16BE(numTables * 16 - 16 * 2 ** pow, 10); // rangeShift
    let at = 12 + numTables * 16;
    tables.forEach((t, k) => {
      const rec = 12 + k * 16;
      out.write(t.tag, rec, 4, "latin1");
      out.writeUInt32BE(t.checksum, rec + 4);
      out.writeUInt32BE(at, rec + 8);
      out.writeUInt32BE(t.len, rec + 12);
      t.data.copy(out, at);
      at += Math.ceil(t.len / 4) * 4;
    });
    // the head table's checkSumAdjustment covers the whole file
    const head = tables.findIndex((t) => t.tag === "head");
    if (head >= 0) {
      const headAt = out.readUInt32BE(12 + head * 16 + 8);
      out.writeUInt32BE(0, headAt + 8);
      let sum = 0;
      for (let i = 0; i < out.length; i += 4) sum = (sum + out.readUInt32BE(i)) >>> 0;
      out.writeUInt32BE((0xb1b0afba - sum) >>> 0, headAt + 8);
    }
    faces.push(out);
  }
  return faces;
}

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
  const buf = fs.readFileSync(file);
  const lower = name.toLowerCase();
  const faces = /\.ttc$/i.test(name) ? ttcFaces(buf) : null;
  if (faces && !faces.length) {
    skippedBad++;
    continue;
  }
  const items = faces
    ? faces.map((face, i) => ({ outName: `${lower.replace(/\.ttc$/, "")}-${i}.ttf`, data: face }))
    : [{ outName: lower, data: buf }];
  for (const item of items) {
    let font;
    try {
      font = opentype.parse(item.data.buffer.slice(item.data.byteOffset, item.data.byteOffset + item.data.byteLength));
    } catch {
      skippedBad++; // not a font this app can read
      continue;
    }
    const n = font.names ?? {};
    const family = text(n.fontFamily) || text(n.preferredFamily) || text(n.fullName) || name.replace(/\.(ttf|otf|ttc)$/i, "");
    const style = text(n.fontSubfamily) || text(n.preferredSubfamily) || "Regular";
    const full = text(n.fullName) || `${family} ${style}`;
    // the name a person looks for: the family, plus the style when it is not the plain one
    const label = /^(regular|book|normal)$/i.test(style) ? family : `${family} ${style}`;
    if (seen.has(item.outName)) continue; // the same file twice
    seen.add(item.outName);
    fs.writeFileSync(path.join(out, item.outName), item.data);
    bytes += item.data.length;
    fonts.push({
      name: label,
      file: item.outName,
      fullName: full,
      family,
      style,
      glyphs: (font.glyphNames ?? []).length,
      // no licence text comes with an installed font: the user's own copy only
      license: "From the Windows Fonts folder",
    });
  }
}

fonts.sort((a, b) => a.name.localeCompare(b.name));
const manifest = {
  source: src,
  copied: new Date().toISOString().slice(0, 10),
  note: "Fonts from this computer's Windows Fonts folder, kept in the app's own folder. They belong to their publishers: remove this folder before you build an installer for other people.",
  fonts,
};
fs.writeFileSync(path.join(out, "index.json"), JSON.stringify(manifest, null, 1) + "\n");

console.log(
  `${fonts.length} fonts (${(bytes / 1e6).toFixed(1)} MB) → ui/public/fonts/windows` +
    (skippedBig ? `\n${skippedBig} skipped: larger than ${maxMb} MB (--max-mb to keep them)` : "") +
    (skippedBad ? `\n${skippedBad} skipped: not a readable TTF/OTF` : ""),
);
