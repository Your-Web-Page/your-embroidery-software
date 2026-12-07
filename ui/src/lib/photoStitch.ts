// Photo stitch: a picture sampled into a small colour grid and sewn as one
// tatami fill per thread colour. It is an embroidery mosaic rather than a
// bitmap: each colour becomes a real fill object made of square cells, so the
// result plans, exports and edits like any other design.
//
// The grid is deliberately bounded (1,400 cells): a photo stitch is a
// textured interpretation, not a pixel-for-pixel copy.

import { defaultFill, rectPath, uid } from "./geometry";
import { rgbToHex, hexToRgb } from "./colorMath";
import type { DesignObject, FillParams, Thread, Vec2 } from "../types";

export type Rgb = [number, number, number];

export interface PhotoImage {
  name: string;
  bytes: Uint8Array;
}

export interface PhotoPalette {
  name: string;
  color: string;
  rgb: Rgb;
}

export interface PhotoStitchOptions {
  /** Finished width in mm. Height follows the picture's aspect ratio. */
  widthMm: number;
  /** Requested number of cells across; reduced to keep the grid bounded. */
  columns: number;
  /** Desired thread colours (2–8). */
  colors: number;
  /** Leave near-white and transparent pixels unstitched. */
  removeBackground: boolean;
  /** −100…100, photo-editor style. */
  brightness?: number;
  /** −100…100, photo-editor style (0 leaves the picture as it is). */
  contrast?: number;
  /** Centre of the finished picture in design mm. */
  center: Vec2;
  /** RGB palette. When omitted a palette is derived from the picture. */
  palette?: Rgb[];
  /** Names for the supplied palette (used for the new thread entries). */
  paletteNames?: string[];
  /** Hard limit on cells (default 1,400). */
  maxCells?: number;
}

export interface PhotoCell {
  col: number;
  row: number;
  /** Index into the palette. */
  color: number;
}

export interface PhotoStitchResult {
  objects: DesignObject[];
  threads: Thread[];
  palette: PhotoPalette[];
  cells: PhotoCell[];
  cols: number;
  rows: number;
  widthMm: number;
  heightMm: number;
  cellW: number;
  cellH: number;
  colors: number;
  skipped: number;
  estimatedStitches: number;
}

const MIN_COLS = 12;
const MAX_COLS = 64;
const DEFAULT_MAX_CELLS = 1400;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** A small, high-contrast fallback palette. */
export function defaultPhotoPalette(count = 6): PhotoPalette[] {
  const fixed: Rgb[] = [
    [24, 28, 36],
    [74, 89, 112],
    [126, 157, 180],
    [201, 188, 154],
    [173, 61, 55],
    [63, 112, 83],
    [222, 126, 62],
    [112, 69, 133],
  ];
  return fixed.slice(0, clamp(Math.round(count), 2, fixed.length)).map((rgb, i) => ({
    name: photoColorName(rgb, i),
    color: rgbToHex(rgb),
    rgb,
  }));
}

function mimeOf(name: string): string {
  const ext = name.split(".").pop()?.toLowerCase();
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  if (ext === "gif") return "image/gif";
  if (ext === "bmp") return "image/bmp";
  return "application/octet-stream";
}

/** Decode a picked image, in a webview or a browser. */
export async function decodePhoto(image: PhotoImage): Promise<ImageBitmap | HTMLImageElement> {
  const blob = new Blob([image.bytes as BlobPart], { type: mimeOf(image.name) });
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(blob);
    } catch {
      // older webviews cannot decode every format through createImageBitmap
    }
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const el = new Image();
    el.onload = () => {
      URL.revokeObjectURL(url);
      resolve(el);
    };
    el.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("The picture could not be decoded — try a PNG or JPEG"));
    };
    el.src = url;
  });
}

function imageSize(img: ImageBitmap | HTMLImageElement): { w: number; h: number } {
  return img instanceof HTMLImageElement ? { w: img.naturalWidth, h: img.naturalHeight } : { w: img.width, h: img.height };
}

function drawImage(img: ImageBitmap | HTMLImageElement, w: number, h: number): ImageData {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("This webview cannot read pictures into the editor");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, w, h);
  return ctx.getImageData(0, 0, w, h);
}

function adjust(v: number, brightness: number, contrast: number): number {
  // photo-editor style brightness/contrast, both in −100…100
  const b = brightness * 2.55;
  const c = contrast * 2.55;
  const f = (259 * (c + 255)) / (255 * (259 - c));
  return clamp(Math.round(f * (v - 128) + 128 + b), 0, 255);
}

function isBackground(r: number, g: number, b: number, a: number): boolean {
  if (a < 128) return true;
  // near-white paper/backdrop, including slightly warm product shots
  return Math.min(r, g, b) > 226 && Math.max(r, g, b) - Math.min(r, g, b) < 34 && (r + g + b) / 3 > 238;
}

function nearestPalette(rgb: Rgb, palette: Rgb[]): number {
  let best = 0;
  let bd = Infinity;
  for (let i = 0; i < palette.length; i++) {
    const p = palette[i];
    // a little more weight on green: eyes notice its error most
    const d = (rgb[0] - p[0]) ** 2 * 0.3 + (rgb[1] - p[1]) ** 2 * 0.59 + (rgb[2] - p[2]) ** 2 * 0.11;
    if (d < bd) {
      bd = d;
      best = i;
    }
  }
  return best;
}

function rgbToHsl([r, g, b]: Rgb): [number, number, number] {
  const rr = r / 255;
  const gg = g / 255;
  const bb = b / 255;
  const max = Math.max(rr, gg, bb);
  const min = Math.min(rr, gg, bb);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rr) h = (gg - bb) / d + (gg < bb ? 6 : 0);
  else if (max === gg) h = (bb - rr) / d + 2;
  else h = (rr - gg) / d + 4;
  return [h * 60, s, l];
}

/** A readable name for a photo shade, used as the new thread's name. */
export function photoColorName(rgb: Rgb, index = 0): string {
  const [h, s, l] = rgbToHsl(rgb);
  if (s < 0.13) {
    if (l < 0.16) return "Black";
    if (l < 0.32) return "Charcoal";
    if (l < 0.52) return "Slate";
    if (l < 0.72) return "Silver";
    if (l < 0.88) return "Ivory";
    return "White";
  }
  const light = l > 0.68 ? "Light " : l < 0.25 ? "Deep " : "";
  let base = "Grey";
  if (h < 15 || h >= 345) base = "Red";
  else if (h < 42) base = "Orange";
  else if (h < 65) base = "Gold";
  else if (h < 95) base = "Olive";
  else if (h < 150) base = "Green";
  else if (h < 185) base = "Teal";
  else if (h < 215) base = "Sky";
  else if (h < 255) base = "Blue";
  else if (h < 290) base = "Purple";
  else if (h < 320) base = "Plum";
  else base = "Rose";
  return `${light}${base}`.trim() + (index ? ` ${index + 1}` : "");
}

/** Unique names for a palette after k-means can return near-identical shades. */
function namePalette(colors: Rgb[]): PhotoPalette[] {
  const used = new Map<string, number>();
  return colors.map((rgb) => {
    const base = photoColorName(rgb);
    const n = (used.get(base) ?? 0) + 1;
    used.set(base, n);
    return { name: n === 1 ? base : `${base} ${n}`, color: rgbToHex(rgb), rgb };
  });
}

/** A compact palette learned from the picture; used when the design has too few threads. */
export async function photoPalette(image: PhotoImage, count: number): Promise<PhotoPalette[]> {
  const img = await decodePhoto(image);
  const { w, h } = imageSize(img);
  if (!w || !h) throw new Error("The picture is empty");
  const k = clamp(Math.round(count), 2, 8);
  // work from at most 72 × 72 pixels: enough for colour clustering, quick
  const scale = Math.min(1, 72 / Math.max(w, h));
  const data = drawImage(img, Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale))).data;
  const samples: Rgb[] = [];
  for (let i = 0; i < data.length; i += 4) {
    if (isBackground(data[i], data[i + 1], data[i + 2], data[i + 3])) continue;
    samples.push([data[i], data[i + 1], data[i + 2]]);
  }
  if (!samples.length) return defaultPhotoPalette(k);

  // deterministic k-means: seed by luminance quantiles, then refine
  samples.sort((a, b) => a[0] * 0.3 + a[1] * 0.59 + a[2] * 0.11 - (b[0] * 0.3 + b[1] * 0.59 + b[2] * 0.11));
  let centers = Array.from({ length: k }, (_, i) => samples[Math.min(samples.length - 1, Math.floor(((i + 0.5) / k) * samples.length))]);
  for (let pass = 0; pass < 9; pass++) {
    const sums = Array.from({ length: k }, () => [0, 0, 0, 0]);
    for (const p of samples) {
      const at = nearestPalette(p, centers);
      const s = sums[at];
      s[0] += p[0];
      s[1] += p[1];
      s[2] += p[2];
      s[3]++;
    }
    centers = centers.map((c, i) => {
      const s = sums[i];
      return s[3] ? [Math.round(s[0] / s[3]), Math.round(s[1] / s[3]), Math.round(s[2] / s[3])] : c;
    });
    // drop duplicate clusters (flat pictures collapse several centres)
    const uniq: Rgb[] = [];
    for (const c of centers) if (!uniq.some((u) => Math.abs(u[0] - c[0]) + Math.abs(u[1] - c[1]) + Math.abs(u[2] - c[2]) < 12)) uniq.push(c);
    if (uniq.length < k) centers = [...uniq, ...uniq.slice(0, k - uniq.length)];
  }
  return namePalette(centers);
}

/**
 * Turn a picture into real fill objects: one per thread colour, each containing
 * the square cells of that colour. The result is centred on `center`.
 */
export async function buildPhotoStitch(image: PhotoImage, opts: PhotoStitchOptions): Promise<PhotoStitchResult> {
  const img = await decodePhoto(image);
  const { w, h } = imageSize(img);
  if (!w || !h) throw new Error("The picture is empty");
  const aspect = h / Math.max(1, w);
  const maxCells = clamp(Math.round(opts.maxCells ?? DEFAULT_MAX_CELLS), 120, 2400);
  let cols = clamp(Math.round(opts.columns), MIN_COLS, MAX_COLS);
  let rows = Math.max(1, Math.round(cols * aspect));
  if (cols * rows > maxCells) {
    const f = Math.sqrt(maxCells / (cols * rows));
    cols = clamp(Math.floor(cols * f), MIN_COLS, MAX_COLS);
    rows = Math.max(1, Math.round(cols * aspect));
  }
  // a very tall picture still needs a sensible cell size: lower the row count
  const maxRows = Math.max(8, Math.floor(maxCells / cols));
  if (rows > maxRows) rows = maxRows;

  const widthMm = clamp(opts.widthMm, 10, 400);
  const heightMm = (widthMm * rows) / cols;
  const cellW = widthMm / cols;
  const cellH = heightMm / rows;
  if (cellW < 1 || cellH < 1) throw new Error("The cells would be smaller than 1 mm — use a wider picture or fewer columns");

  // supplied palette (design threads) or a palette learned from the picture
  let paletteRgb: Rgb[];
  let palette: PhotoPalette[];
  if (opts.palette?.length) {
    paletteRgb = opts.palette.slice(0, 8).map((p) => [clamp(Math.round(p[0]), 0, 255), clamp(Math.round(p[1]), 0, 255), clamp(Math.round(p[2]), 0, 255)]);
    palette = namePalette(paletteRgb).map((p, i) => ({
      ...p,
      name: opts.paletteNames?.[i]?.trim() || p.name,
    }));
  } else {
    palette = await photoPalette(image, opts.colors);
    paletteRgb = palette.map((p) => p.rgb);
  }

  const data = drawImage(img, cols, rows).data;
  const brightness = clamp(opts.brightness ?? 0, -100, 100);
  const contrast = clamp(opts.contrast ?? 0, -100, 100);
  const counts = new Array(paletteRgb.length).fill(0);
  const cells: PhotoCell[] = [];
  let skipped = 0;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const i = (row * cols + col) * 4;
      const a = data[i + 3];
      const r = adjust(data[i], brightness, contrast);
      const g = adjust(data[i + 1], brightness, contrast);
      const b = adjust(data[i + 2], brightness, contrast);
      if (opts.removeBackground && isBackground(r, g, b, a)) {
        skipped++;
        continue;
      }
      if (a < 16) {
        skipped++;
        continue;
      }
      const rgb: Rgb = [r, g, b];
      const color = nearestPalette(rgb, paletteRgb);
      counts[color]++;
      cells.push({ col, row, color });
    }
  }
  if (!cells.length) throw new Error("Every pixel was removed as background — turn Background removal off or adjust the picture");

  const used = counts.map((n, i) => ({ n, i })).filter((x) => x.n > 0);
  const threadByColor = new Map<number, Thread>();
  const threads: Thread[] = used.map(({ i }) => {
    const t: Thread = {
      id: uid("t"),
      name: palette[i]?.name || `Photo thread ${i + 1}`,
      color: palette[i]?.color || rgbToHex(paletteRgb[i]),
      brand: "",
      code: "",
    };
    threadByColor.set(i, t);
    return t;
  });
  // thread ids must follow the used colours, not the palette indexes
  const threadIdFor = (paletteIndex: number) => threadByColor.get(paletteIndex)?.id ?? threads[0].id;

  const x0 = opts.center[0] - widthMm / 2;
  const y0 = opts.center[1] - heightMm / 2;
  const rowSpacing = clamp(cellH * 0.2, 0.28, 0.58);
  const maxStitchLength = clamp(cellW * 0.82, 1.4, 2.6);
  const stitch: FillParams = {
    ...defaultFill(),
    method: "tatami",
    angle: 45,
    rowSpacing,
    endRowSpacing: 0,
    maxStitchLength,
    staggers: 1,
    underlay: false,
    pullComp: 0,
    randomLength: 0,
    skipLast: false,
  };
  const objects: DesignObject[] = used.map(({ i }) => {
    const paths = cells
      .filter((c) => c.color === i)
      // a hair of overlap between cells so adjacent colours leave no fabric gap
      .map((c) => rectPath(x0 + c.col * cellW, y0 + c.row * cellH, cellW + 0.03, cellH + 0.03));
    return {
      id: uid("photo"),
      name: `Photo · ${palette[i]?.name ?? `colour ${i + 1}`}`,
      thread: threadIdFor(i),
      visible: true,
      locked: false,
      paths,
      stitch: { type: "fill", ...stitch },
      trimAfter: false,
      stopAfter: false,
      note: `Photo stitch: ${cols} × ${rows} cells, ${paths.length} squares in this colour`,
    };
  });

  const cellArea = cellW * cellH;
  const estimatedStitches = Math.max(cells.length * 2, Math.round((cells.length * cellArea) / (rowSpacing * maxStitchLength * 1.08)));

  return {
    objects,
    threads,
    palette,
    cells,
    cols,
    rows,
    widthMm,
    heightMm,
    cellW,
    cellH,
    colors: used.length,
    skipped,
    estimatedStitches,
  };
}

/** A palette from design threads (their names and colours), for the dialog. */
export function paletteFromThreads(threads: { name: string; color: string }[], count: number): PhotoPalette[] {
  const out: PhotoPalette[] = [];
  for (const t of threads) {
    if (!/^#[0-9a-f]{6}$/i.test(t.color)) continue;
    if (out.some((p) => p.color.toLowerCase() === t.color.toLowerCase())) continue;
    out.push({ name: t.name || t.color.toUpperCase(), color: t.color.toLowerCase(), rgb: hexToRgb(t.color) });
    if (out.length >= count) break;
  }
  return out;
}
