// Google Fonts (Fonts ▸ Google fonts).
//
// The catalogue is bundled (public/fonts/google/index.json, written by
// scripts/bundle-google-fonts.mjs): every family with the file it is
// downloaded from in the google/fonts repository, pinned to a commit. Picking
// a family fetches that file from raw.githubusercontent.com — the repository
// allows the browser to read it — and stores it like an imported TTF, so it is
// in Outline fonts from then on and is kept on this device.

import { fetchFont, registerFontName } from "./fonts";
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
    indexP = fetchFont(`${BASE}/index.json`)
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
  savedP ??= fetchFont(`${BASE}/files.json`)
    .then((r) => (r.ok ? (r.json() as Promise<{ fonts?: { id: string; file: string }[] }>) : { fonts: [] }))
    .then((j) => new Map((j.fonts ?? []).map((f) => [f.id, f.file])))
    .catch(() => new Map<string, string>());
  return savedP;
}

/**
 * The catalogue as font entries. A family is offered only when its file is in
 * the app's own folder: every font is stitched from there, not downloaded.
 */
export async function googleFontList(): Promise<FontEntry[]> {
  const ix = await googleFontIndex();
  const saved = await savedFiles();
  const out: FontEntry[] = [];
  for (const f of ix.fonts) {
    const file = saved.get(f.id);
    if (!file) continue; // not in the folder: not offered
    const key = `ttf:${BASE}/${file}`;
    registerFontName(key, f.name);
    out.push({
      key,
      name: f.name,
      kind: "outline",
      source: "bundled",
      description: f.category,
      license: f.license,
      url: `https://github.com/google/fonts/tree/${ix.commit}/${f.dir}`,
    });
  }
  return out;
}
