// Google Fonts (Fonts ▸ Google fonts).
//
// The catalogue is bundled (public/fonts/google/index.json, written by
// scripts/bundle-google-fonts.mjs): every family with the file it is
// downloaded from in the google/fonts repository, pinned to a commit. Picking
// a family fetches that file from raw.githubusercontent.com — the repository
// allows the browser to read it — and stores it like an imported TTF, so it is
// in Outline fonts from then on and is kept on this device.

import { importFontFile, registerFontName } from "./fonts";
import type { FontEntry } from "./fonts";

/** Row of public/fonts/google/index.json. */
export interface GoogleFontRow {
  id: string;
  name: string;
  /** Sans serif, Serif, Display, Handwriting, Monospace. */
  category: string;
  /** Folder in the google/fonts repository. */
  dir: string;
  /** The file downloaded for this family (its Regular, or its variable font). */
  file: string;
  license: string;
}

export interface GoogleFontIndex {
  source: string;
  commit: string;
  fonts: GoogleFontRow[];
}

const BASE = "/fonts/google";

let indexP: Promise<GoogleFontIndex> | null = null;
export function googleFontIndex(): Promise<GoogleFontIndex> {
  if (!indexP) {
    indexP = fetch(`${BASE}/index.json`)
      .then((r) => {
        if (!r.ok) throw new Error(`The Google Fonts catalogue is missing (${r.status})`);
        return r.json() as Promise<GoogleFontIndex>;
      })
      .catch((e) => {
        indexP = null;
        throw e;
      });
  }
  return indexP;
}

/** The families saved in the app's folder, by id (public/fonts/google/files.json). */
let savedP: Promise<Map<string, string>> | null = null;
function savedFiles(): Promise<Map<string, string>> {
  savedP ??= fetch(`${BASE}/files.json`)
    .then((r) => (r.ok ? (r.json() as Promise<{ fonts?: { id: string; file: string }[] }>) : { fonts: [] }))
    .then((j) => new Map((j.fonts ?? []).map((f) => [f.id, f.file])))
    .catch(() => new Map<string, string>());
  return savedP;
}

/** The catalogue rows by their font key, for the picker's downloads. */
const rows = new Map<string, GoogleFontRow & { commit: string }>();

/**
 * The catalogue as font entries. `installed` holds the imported fonts' file
 * names: a family already downloaded shows as installed and is picked from
 * Outline fonts.
 */
export async function googleFontList(installed: Set<string>): Promise<FontEntry[]> {
  const ix = await googleFontIndex();
  const saved = await savedFiles();
  rows.clear();
  for (const f of ix.fonts) rows.set(`gfont:${f.id}`, { ...f, commit: ix.commit });
  return ix.fonts.map((f) => {
    // in the app's own folder: picked from the folder, with no download
    const file = saved.get(f.id);
    if (file) {
      const key = `ttf:${BASE}/${file}`;
      registerFontName(key, f.name);
      return {
        key,
        name: f.name,
        kind: "outline" as const,
        source: "bundled" as const,
        description: f.category,
        license: f.license,
        url: `https://github.com/google/fonts/tree/${ix.commit}/${f.dir}`,
      };
    }
    return {
      key: `gfont:${f.id}`,
      name: f.name,
      kind: "outline" as const,
      source: "download" as const,
      download: "google",
      installed: installed.has(f.file),
      file: f.file,
      description: f.category,
      license: f.license,
      url: `https://github.com/google/fonts/tree/${ix.commit}/${f.dir}`,
    };
  });
}

/** The previews already loaded: family + sample text → its webfont. */
const previews = new Map<string, Promise<string>>();

/**
 * The family drawn in itself, for the font list: Google Fonts' CSS API answers
 * with a subset of the family covering the sample text, and the browser caches
 * it, so a card shows its own lettering without downloading the font.
 * Resolves with the family name to use as the `font-family`.
 */
export function googlePreview(family: string, text: string): Promise<string> {
  const key = `${family}|${text}`;
  let p = previews.get(key);
  if (!p) {
    const name = encodeURIComponent(family).replace(/%20/g, "+");
    p = fetch(`https://fonts.googleapis.com/css2?family=${name}&display=swap&text=${encodeURIComponent(text)}`)
      .then((r) => {
        if (!r.ok) throw new Error(`${family}: ${r.status}`);
        return r.text();
      })
      .then(async (sheet) => {
        const url = /url\((https:[^)]+)\)/.exec(sheet)?.[1];
        if (!url) throw new Error(`${family}: no font file in its stylesheet`);
        const face = new FontFace(family, `url(${url})`);
        await face.load();
        document.fonts.add(face);
        return family;
      });
    // a card that comes back to the list tries again
    p.catch(() => previews.delete(key));
    previews.set(key, p);
  }
  return p;
}

/**
 * Download a family and store it as an imported font; returns its font key
 * (`file:<name>.ttf`). Throws when the file is not a font opentype.js can read.
 */
export async function downloadGoogleFont(key: string): Promise<string> {
  const row = rows.get(key);
  if (!row) throw new Error("That font is not in the catalogue — reopen the font list");
  const r = await fetch(`https://raw.githubusercontent.com/google/fonts/${row.commit}/${row.dir}/${row.file}`);
  if (!r.ok) throw new Error(`${row.name}: the download failed (${r.status})`);
  return importFontFile(row.file, new Uint8Array(await r.arrayBuffer()));
}
