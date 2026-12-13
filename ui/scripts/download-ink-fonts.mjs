// Save the optional Ink/Stitch embroidery fonts into the app's own folder,
// packed like the bundled ones.
//
//   node ui/scripts/download-ink-fonts.mjs
//
// Reads public/downloads/nc-fonts.json (the fonts whose licence does not allow
// them to be bundled: non-commercial, so their authors' packs are downloaded
// on demand), fetches their files from the pinned inkstitch/embroidery-fonts
// commit into a temporary folder, packs each font with lib/inkFontPack.mjs
// (font.json.gz + one gzipped glyph chunk per variant file, its licence and
// its preview) into public/embroidery-fonts/<id>/, and writes
// public/embroidery-fonts/local.json, which lib/fonts.ts merges into the font
// list.
//
// Licence: these fonts may be used, not sold. They stay on this computer (the
// folder and its list are in .gitignore); remove them before you build an
// installer for other people.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import { VARIANTS, buildFont, fontMetrics, variantId } from "../src/lib/inkFontPack.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.resolve(here, "../public/embroidery-fonts");
const pack = JSON.parse(fs.readFileSync(path.resolve(here, "../public/downloads/nc-fonts.json"), "utf8"));

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "yes-ink-fonts-"));
const LICENSE = ["LICENSE", "license", "LICENSE.txt", "license.txt"];

/** The files of one variant: "<name>.svg" or every SVG in a "<name>" folder. */
function variantFiles(dir, v) {
  for (const name of v) {
    const file = path.join(dir, `${name}.svg`);
    if (fs.existsSync(file)) return [file];
    const sub = path.join(dir, name);
    if (fs.existsSync(sub) && fs.statSync(sub).isDirectory())
      return fs
        .readdirSync(sub)
        .filter((f) => f.endsWith(".svg"))
        .sort()
        .map((f) => path.join(sub, f));
  }
  return [];
}

const gz = (data) => zlib.gzipSync(JSON.stringify(data), { level: 9 });

const rows = [];
for (const item of pack.items) {
  // 1. the font's files, into a mirror of the repository
  let missing = false;
  for (const [rel] of item.files) {
    const dest = path.join(tmp, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    const r = await fetch(pack.base + rel);
    if (!r.ok) {
      console.warn(`${item.id}: ${rel} → ${r.status}`);
      missing = true;
      continue;
    }
    fs.writeFileSync(dest, new Uint8Array(await r.arrayBuffer()));
  }
  const dir = path.join(tmp, item.id);
  if (missing || !fs.existsSync(path.join(dir, "font.json"))) {
    console.warn(`skip ${item.id}: files did not download`);
    continue;
  }

  // 2. pack it like the bundled collection
  const meta = JSON.parse(fs.readFileSync(path.join(dir, "font.json"), "utf8"));
  const wanted = String(meta.default_variant ?? "ltr");
  const order = [VARIANTS.find((v) => v.includes(wanted)) ?? VARIANTS[0], ...VARIANTS];
  let files = [];
  let variant = "ltr";
  for (const v of order) {
    files = variantFiles(dir, v);
    if (files.length) {
      variant = v[0];
      break;
    }
  }
  if (!files.length) {
    console.warn(`skip ${item.id}: no glyph files`);
    continue;
  }
  const more = {};
  for (const v of VARIANTS) {
    if (v[0] === variant) continue;
    const extra = variantFiles(dir, v);
    if (extra.length) more[variantId(v[0])] = extra.map((f) => fs.readFileSync(f, "utf8"));
  }
  const built = buildFont(
    { name: item.id, ...meta },
    files.map((f) => fs.readFileSync(f, "utf8")),
    variant,
    more,
  );
  if (!built.font.chunks.length) {
    console.warn(`skip ${item.id}: no glyphs`);
    continue;
  }

  // 3. write it as the app reads the bundled fonts
  const fdir = path.join(out, item.id);
  fs.rmSync(fdir, { recursive: true, force: true });
  fs.mkdirSync(fdir, { recursive: true });
  for (const c of [...built.font.chunks, ...Object.values(built.font.variants ?? {}).flat()])
    fs.writeFileSync(path.join(fdir, c.file.replace(/\.json$/, ".json.gz")), gz(built.data[c.file] ?? {}));
  fs.writeFileSync(path.join(fdir, "font.json.gz"), gz(built.font));
  const lic = LICENSE.map((l) => path.join(dir, l)).find((f) => fs.existsSync(f));
  if (lic) fs.copyFileSync(lic, path.join(fdir, "LICENSE"));
  const preview = fs.existsSync(path.join(dir, "preview.png"));
  if (preview) fs.copyFileSync(path.join(dir, "preview.png"), path.join(fdir, "preview.png"));

  const m = fontMetrics({ name: item.id, ...meta });
  rows.push({
    id: item.id,
    name: String(meta.name ?? item.name),
    description: typeof meta.description === "string" ? meta.description : "",
    keywords: Array.isArray(meta.keywords) ? meta.keywords : [],
    license: meta.font_license ?? item.license ?? "Non-commercial use only",
    original: meta.original_font ?? "",
    url: meta.original_font_url ?? "",
    size: m.size,
    minScale: m.min_scale,
    maxScale: m.max_scale,
    glyphs: built.font.chunks.reduce((n, c) => n + c.glyphs.length, 0),
    colors: (built.font.colors ?? []).length,
    direction: m.text_direction,
    preview: !!preview,
    hasLicenseFile: !!lic,
  });
  console.log(`${item.id}: ${rows[rows.length - 1].name}`);
}

fs.rmSync(tmp, { recursive: true, force: true });
rows.sort((a, b) => a.name.localeCompare(b.name));
// the saved fonts stay on this computer: their licence allows use, not sharing
fs.writeFileSync(path.join(out, ".gitignore"), ["local.json", ...rows.map((r) => `${r.id}/`)].join("\n") + "\n");
fs.writeFileSync(
  path.join(out, "local.json"),
  JSON.stringify(
    {
      source: pack.source,
      version: pack.version,
      note: "Non-commercial Ink/Stitch embroidery fonts saved in the app's folder by scripts/download-ink-fonts.mjs. Their licence allows use, not sale: do not share them, and remove this list and their folders before you build an installer for other people.",
      fonts: rows,
    },
    null,
    1,
  ) + "\n",
);
console.log(`${rows.length} fonts → ui/public/embroidery-fonts (local.json)`);
