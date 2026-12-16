// The print sheet (Ink/Stitch "Print PDF"): client and operator views of a
// design as printable HTML pages — overview with the job details, a detailed
// page per colour, the operator's colour table with per-colour estimates and
// notes, a full-page pattern and a free information sheet. Printed from an
// iframe, so "Save as PDF" in the print dialog makes the PDF.

import { FLAG, type PlanData, type SubPath, type Thread } from "../types";
import { flattenSubPath } from "./bezier";

export type PrintView = "clientOverview" | "clientDetailed" | "operatorOverview" | "operatorDetailed" | "pattern" | "actualSize" | "info";

/** Paper sizes for the print preview and the actual-size template (mm). */
export type Paper = "a4" | "a3" | "letter";
export const PAPERS: Record<Paper, { label: string; w: number; h: number; css: string }> = {
  a4: { label: "A4", w: 210, h: 297, css: "A4" },
  a3: { label: "A3", w: 297, h: 420, css: "A3" },
  letter: { label: "Letter", w: 215.9, h: 279.4, css: "letter" },
};

/** Page margin (mm) and the bands the actual-size template uses. */
const PAGE_MARGIN = 12;
const TILE_PAD = 3;
const TILE_HEAD = 7;
const TILE_FOOT = 6;
/** Distance from the drawing to the dashed cut line around it (mm). */
export const CUT_OFFSET_MM = 10;
const CUT_OFFSET = CUT_OFFSET_MM;

/** SVG path (mm, relative to the design's top-left box corner) around shapes offset by the cut line. */
export function cutLinePath(shapes: SubPath[], x0: number, y0: number): string {
  const n = (v: number) => String(+v.toFixed(2));
  const parts: string[] = [];
  for (const sp of shapes) {
    if (!sp.closed) continue;
    const pts = flattenSubPath(sp, 0.15);
    if (pts.length > 1 && Math.hypot(pts[pts.length - 1][0] - pts[0][0], pts[pts.length - 1][1] - pts[0][1]) < 0.01) pts.pop();
    if (pts.length < 3) continue;
    parts.push(`M ${pts.map(([x, y]) => `${n(x - x0)} ${n(y - y0)}`).join(" L ")} Z`);
  }
  return parts.join(" ");
}

export interface Tile {
  row: number;
  col: number;
  /** Top-left of the tile in design coordinates (mm). */
  x: number;
  y: number;
  /** 1-based page number, row by row. */
  sheet: number;
}

export interface TileLayout {
  cols: number;
  rows: number;
  /** Size of the design window on each page (mm). */
  tileW: number;
  tileH: number;
  /** Overlap between neighbouring sheets (mm). */
  overlap: number;
  tiles: Tile[];
}

/** Split a design into actual-size sheets for `paper`, with `overlapMm` shared at each join. */
export function planTiles(designW: number, designH: number, paper: Paper, overlapMm: number): TileLayout {
  const p = PAPERS[paper] ?? PAPERS.a4;
  const tileW = p.w - 2 * PAGE_MARGIN - 2 * TILE_PAD;
  // 1 mm less than the page content box, so rounding never pushes a sheet onto an extra blank page
  const tileH = p.h - 2 * PAGE_MARGIN - TILE_HEAD - TILE_FOOT - 2 * TILE_PAD - 1;
  const w = Math.max(0.1, designW);
  const h = Math.max(0.1, designH);
  const overlap = Math.max(0, Math.min(Number.isFinite(overlapMm) ? overlapMm : 0, Math.min(tileW, tileH) / 2));
  const cols = w <= tileW ? 1 : Math.ceil((w - overlap) / (tileW - overlap));
  const rows = h <= tileH ? 1 : Math.ceil((h - overlap) / (tileH - overlap));
  const tiles: Tile[] = [];
  for (let row = 0; row < rows; row++)
    for (let col = 0; col < cols; col++) tiles.push({ row, col, x: col * (tileW - overlap), y: row * (tileH - overlap), sheet: row * cols + col + 1 });
  return { cols, rows, tileW, tileH, overlap, tiles };
}

export interface PrintSettings {
  /** Ink/Stitch print layouts. */
  views: Record<PrintView, boolean>;
  paper: Paper;
  /** Pictures shaded as sewn, or as stitch lines. */
  realistic: boolean;
  /** Estimated times on the client pages too (Ink/Stitch "display time on"). */
  clientTimes: boolean;
  /** Ink/Stitch time factors: seconds added in total, per colour change, per trim. */
  timeAdditional: number;
  timeColorChange: number;
  timeTrim: number;
  /** Machine speed (stitches per minute). */
  spm: number;
  /** Operator detailed view: thumbnail size (mm, Ink/Stitch 15–110). */
  thumbnail: number;
  showFooter: boolean;
  footer: string;
  /** Logo as a data URL. */
  logo: string;
  /** Custom information sheet (plain text). */
  infoText: string;
  /** Actual-size template: overlap between neighbouring sheets (mm). */
  actualOverlap: number;
  /** Actual-size template: crop corners, cut lines, join marks and the centre cross. */
  actualMarks: boolean;
  /** Actual-size pattern: grid spacing (mm). */
  alignGrid: number;
}

export const PRINT_DEFAULTS: PrintSettings = {
  // Ink/Stitch: the operator views
  views: { clientOverview: false, clientDetailed: false, operatorOverview: true, operatorDetailed: true, pattern: false, actualSize: false, info: false },
  paper: typeof navigator !== "undefined" && /^en-(US|CA)|^es-(MX|US)/.test(navigator.language) ? "letter" : "a4",
  realistic: true,
  clientTimes: false,
  timeAdditional: 0,
  timeColorChange: 10,
  timeTrim: 10,
  spm: 700,
  thumbnail: 20,
  showFooter: true,
  footer: "Made with Yes",
  logo: "",
  infoText: "",
  actualOverlap: 5,
  actualMarks: true,
  alignGrid: 10,
};

/** The job's words: Ink/Stitch's editable fields. */
export interface PrintJob {
  title: string;
  client: string;
  purchaseOrder: string;
  /** Operator notes per colour block. */
  notes: string[];
  date: Date;
}

export interface BlockStats {
  thread: Thread;
  stitches: number;
  trims: number;
  stops: number;
  /** Top thread (m). */
  threadM: number;
}

/** Stitches, trims, stops and thread of every colour block (Ink/Stitch color_block). */
export function blockStats(plan: PlanData): BlockStats[] {
  const out: BlockStats[] = plan.threads.map((t, i) => ({ thread: t, stitches: 0, trims: 0, stops: 0, threadM: plan.stats.threadPerColorM[i] ?? 0 }));
  let k = 0;
  for (let i = 0; i < plan.flags.length; i++) {
    const f = plan.flags[i];
    if (f & FLAG.COLOR_CHANGE) {
      k++;
      continue;
    }
    const b = out[k];
    if (!b) continue;
    if (f & FLAG.TRIM) b.trims++;
    else if (f & FLAG.STOP) b.stops++;
    else if (!(f & FLAG.COMMANDS)) b.stitches++;
  }
  return out;
}

/** Seconds a colour block takes: its stitches at the machine speed, its trims (Ink/Stitch print). */
export const blockSeconds = (b: BlockStats, s: PrintSettings) => (b.stitches / Math.max(1, s.spm)) * 60 + b.trims * s.timeTrim;

/** The whole job: every block, the colour changes and the time added (Ink/Stitch print). */
export const jobSeconds = (blocks: BlockStats[], s: PrintSettings) =>
  blocks.reduce((t, b) => t + blockSeconds(b, s), 0) + Math.max(0, blocks.length - 1) * s.timeColorChange + s.timeAdditional;

/** "1 h 05 min", "12 min 30 s". */
export function duration(sec: number): string {
  const t = Math.max(0, Math.round(sec));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  if (h) return `${h} h ${String(m).padStart(2, "0")} min`;
  if (m) return `${m} min ${String(s).padStart(2, "0")} s`;
  return `${s} s`;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const rgbOf = (hex: string) => {
  const v = parseInt(hex.replace("#", ""), 16) || 0;
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
};
/** Black or white text on a colour (Ink/Stitch font_color). */
const inkOn = (hex: string) => {
  const [r, g, b] = rgbOf(hex);
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? "#000" : "#fff";
};
const threadLabel = (t: Thread) => [t.brand, t.code ? `#${t.code}` : ""].filter(Boolean).join(" ");

export interface SheetInput {
  name: string;
  width: number;
  height: number;
  blocks: BlockStats[];
  /** Total thread (m): top and bobbin. */
  threadM: number;
  bobbinM: number;
  /** Trims the machine leaves uncut (lib/cuts.ts): jumps to snip by hand. */
  handTrims?: number;
  /** Data URLs: the whole design and every colour block. */
  overview: string;
  blockPictures: string[];
  /** Actual-size template: one cropped data URL per tile, in `planTiles` order. */
  actualPictures?: string[];
  /** Full-page pattern: the whole design without a picture margin, matching `cutPath`. */
  patternPicture?: string;
  /** Dashed cut line around the drawing offset 10 mm, in design box mm (SVG path). */
  cutPath?: string;
  /** Fabric / stabiliser / needle advice. */
  materials: [string, string][];
  /** Needle for each colour block in sewing order (DST assignments). */
  needles?: (number | null)[];
}

/** The print sheet as an HTML document. */
export function sheetHtml(input: SheetInput, job: PrintJob, s: PrintSettings): string {
  const { blocks } = input;
  const colours = new Set(blocks.map((b) => b.thread.color.toLowerCase())).size;
  const stops = blocks.reduce((n, b) => n + b.stops, 0);
  const trims = blocks.reduce((n, b) => n + b.trims, 0);
  const stitches = blocks.reduce((n, b) => n + b.stitches, 0);
  const total = duration(jobSeconds(blocks, s));
  const paper = PAPERS[s.paper] ?? PAPERS.a4;
  const [pw, ph] = [paper.w, paper.h];
  const date = job.date.toLocaleDateString();
  const head = `<header>
  ${s.logo ? `<img class="logo" src="${s.logo}" alt="">` : ""}
  <div class="headline">
    <h1>${esc(job.title || input.name || "Untitled")}</h1>
    ${job.client ? `<p><span>Client:</span> ${esc(job.client)}</p>` : ""}
    ${job.purchaseOrder ? `<p><span>Purchase order #:</span> ${esc(job.purchaseOrder)}</p>` : ""}
  </div>
  <div class="date">${esc(date)}</div>
</header>`;
  const details = (time: boolean) => `<div class="details">
  <dl><dt>Unique colours</dt><dd>${colours}</dd><dt>Colour blocks</dt><dd>${blocks.length}</dd><dt>Total stops</dt><dd>${stops}</dd><dt>Total trims</dt><dd>${trims}</dd>${input.handTrims ? `<dt>Snip by hand</dt><dd>${input.handTrims} jump${input.handTrims === 1 ? "" : "s"}</dd>` : ""}</dl>
  <dl><dt>Design box size</dt><dd>${input.width.toFixed(1)} × ${input.height.toFixed(1)} mm</dd><dt>Total stitch count</dt><dd>${stitches.toLocaleString()}</dd><dt>Total thread used</dt><dd>${input.threadM.toFixed(1)} m top · ${input.bobbinM.toFixed(1)} m bobbin</dd></dl>
  ${time ? `<dl class="time"><dt>Job estimated time</dt><dd>${total}</dd><dt>Machine speed</dt><dd>${s.spm} stitches/min</dd></dl>` : ""}
</div>`;
  const swatch = (b: BlockStats, i: number) => `<div class="swatch" style="background:${b.thread.color};color:${inkOn(b.thread.color)}">
  <b>${i + 1}. ${esc(b.thread.name)}</b>
  ${blocks.length < 13 ? `<span>rgb ${rgbOf(b.thread.color).join(", ")}</span>` : ""}
  ${threadLabel(b.thread) && blocks.length < 13 ? `<span>${esc(threadLabel(b.thread))}</span>` : ""}
  ${blocks.length < 49 ? `<span>${b.stitches.toLocaleString()} stitches</span>` : ""}
  ${blocks.length < 13 ? `<span>${b.trims} trims · ${b.stops} stops</span>` : ""}
</div>`;
  const pages: string[] = [];
  if (s.views.clientOverview)
    pages.push(`<section class="page">${head}${details(s.clientTimes)}
<figure class="big"><img src="${input.overview}" alt=""></figure>
<div class="palette">${blocks.map(swatch).join("")}</div>
<div class="signature">Client signature</div></section>`);
  if (s.views.clientDetailed)
    blocks.forEach((b, i) =>
      pages.push(`<section class="page">${head}
<div class="details"><dl><dt>Colour ${i + 1}</dt><dd>${esc(b.thread.name)}</dd><dt>rgb</dt><dd>${rgbOf(b.thread.color).join(", ")}</dd><dt>Colour code</dt><dd>${esc(threadLabel(b.thread) || "—")}</dd></dl>
<dl><dt># stitches</dt><dd>${b.stitches.toLocaleString()}</dd><dt># trims</dt><dd>${b.trims}</dd><dt>Stop after?</dt><dd>${b.stops ? "yes" : "no"}</dd></dl>
${s.clientTimes ? `<dl class="time"><dt>Estimated time</dt><dd>${duration(blockSeconds(b, s))}</dd></dl>` : ""}</div>
<figure class="big"><img src="${input.blockPictures[i]}" alt=""><i class="chip" style="background:${b.thread.color}"></i></figure></section>`),
    );
  if (s.views.operatorOverview)
    pages.push(`<section class="page">${head}${details(true)}
<figure class="big"><img src="${input.overview}" alt=""></figure>
${input.materials.length ? `<dl class="materials">${input.materials.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>` : ""}</section>`);
  if (s.views.operatorDetailed) {
    const th = Math.max(10, Math.min(110, s.thumbnail));
    const rows = blocks
      .map(
        (b, i) => `<tr>
  <td class="sw" style="background:${b.thread.color};color:${inkOn(b.thread.color)}">#${i + 1}</td>
  <td class="th"><img src="${input.blockPictures[i]}" alt="" style="width:${th}mm;height:${th}mm"></td>
  <td><b>${esc(b.thread.name)}</b><span>rgb ${rgbOf(b.thread.color).join(", ")}</span><span>${esc(threadLabel(b.thread))}</span><span>Needle ${input.needles?.[i] ?? "—"}</span></td>
  <td><span>${b.stitches.toLocaleString()} stitches</span><span>${b.threadM.toFixed(1)} m thread</span><span>${duration(blockSeconds(b, s))}</span></td>
  <td><span>${b.trims} trims</span><span>${b.stops} stops</span></td>
  <td class="notes">${esc(job.notes[i] ?? "").replace(/\n/g, "<br>")}</td>
</tr>`,
      )
      .join("");
    pages.push(`<section class="page">${head}
<table class="opd"><thead><tr><th></th><th></th><th>Colour / needle</th><th>Thread consumption</th><th>Stops and trims</th><th>Notes</th></tr></thead><tbody>
<tr class="sum"><td class="sw">##</td><td class="th"><img src="${input.overview}" alt="" style="width:${th}mm;height:${th}mm"></td>
<td><span>Unique colours: ${colours}</span><span>Colour blocks: ${blocks.length}</span></td>
<td><span>${input.width.toFixed(1)} × ${input.height.toFixed(1)} mm</span><span>${stitches.toLocaleString()} stitches</span><span>${total}</span></td>
<td><span>${stops} stops</span><span>${trims} trims</span></td><td></td></tr>
${rows}</tbody></table></section>`);
  }
  const W = Math.max(0.1, input.width);
  const H = Math.max(0.1, input.height);
  const cutSvg = (style = "", cls = "cutlines") =>
    input.cutPath
      ? `<svg class="${cls}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"${style ? ` style="${style}"` : ""}><path d="${input.cutPath}" /></svg>`
      : "";
  // grid for the actual-size sheets
  const gridStep = Math.max(1, Math.min(100, Math.round(Number.isFinite(s.alignGrid) ? s.alignGrid : 10)));
  const gn = (v: number) => String(+v.toFixed(3));
  const gridMinor = gridStep >= 2 ? `repeating-linear-gradient(to right, rgba(31,111,235,.16) 0 0.1mm, transparent 0.1mm ${gn(gridStep / 2)}mm), repeating-linear-gradient(to bottom, rgba(31,111,235,.16) 0 0.1mm, transparent 0.1mm ${gn(gridStep / 2)}mm), ` : "";
  const gridImage = `background-image:${gridMinor}repeating-linear-gradient(to right, rgba(31,111,235,.42) 0 0.15mm, transparent 0.15mm ${gn(gridStep)}mm), repeating-linear-gradient(to bottom, rgba(31,111,235,.42) 0 0.15mm, transparent 0.15mm ${gn(gridStep)}mm)`;
  // the grid runs over the whole sheet, in step with the design origin so it lines up across sheets
  const gridAt = (offX: number, offY: number, t: { x: number; y: number }) => {
    const gx = (((offX - t.x) % gridStep) + gridStep) % gridStep;
    const gy = (((offY - t.y) % gridStep) + gridStep) % gridStep;
    return `<i class="aligngrid" style="${gridImage};background-position:${gn(gx)}mm ${gn(gy)}mm"></i>`;
  };
  if (s.views.pattern)
    pages.push(
      `<section class="page pattern"><figure class="full"><div class="fullwrap"><img src="${input.patternPicture ?? input.overview}" alt="">${cutSvg()}<i class="centercross"></i></div></figure></section>`,
    );
  if (s.views.actualSize) {
    // real-size sheets: the design at 1:1, cut into a grid when it is larger than the paper
    const L = planTiles(input.width, input.height, s.paper, s.actualOverlap);
    const multi = L.tiles.length > 1;
    const n = (v: number) => String(+v.toFixed(3));
    const title = esc(job.title || input.name || "Untitled");
    for (let i = 0; i < L.tiles.length; i++) {
      const t = L.tiles[i];
      const boxW = L.cols === 1 ? W : L.tileW;
      const boxH = L.rows === 1 ? H : L.tileH;
      const offX = (L.tileW - boxW) / 2;
      const offY = (L.tileH - boxH) / 2;
      const cw = Math.min(W - t.x, L.tileW);
      const ch = Math.min(H - t.y, L.tileH);
      const label = multi ? `Sheet ${t.sheet} of ${L.tiles.length} · Row ${t.row + 1}, Column ${t.col + 1}` : "Actual size (1:1)";
      let cues = "";
      if (s.actualMarks) {
        const crop = (cls: string, x: number, y: number) => `<i class="crop ${cls}" style="left:${n(x)}mm;top:${n(y)}mm"></i>`;
        cues += crop("tl", offX - TILE_PAD, offY - TILE_PAD) + crop("tr", offX + boxW, offY - TILE_PAD);
        cues += crop("bl", offX - TILE_PAD, offY + boxH) + crop("br", offX + boxW, offY + boxH);
        // dashed cut line 10 mm around the whole drawing (following its shape), and a cross at its centre
        const cutAt = cutSvg(`left:${n(offX - t.x)}mm;top:${n(offY - t.y)}mm;width:${n(W)}mm;height:${n(H)}mm`);
        cues += `<span class="marks">${cutAt}<i class="centercross" style="left:${n(offX + W / 2)}mm;top:${n(offY + H / 2)}mm"></i></span>`;
        if (multi) {
          // dashed cut lines where this sheet is trimmed, and + marks where the overlap sheets line up
          if (t.col < L.cols - 1) cues += `<i class="cutline v" style="left:${n(offX + L.tileW - L.overlap)}mm;top:${n(offY)}mm;height:${n(boxH)}mm"></i>`;
          if (t.row < L.rows - 1) cues += `<i class="cutline h" style="top:${n(offY + L.tileH - L.overlap)}mm;left:${n(offX)}mm;width:${n(boxW)}mm"></i>`;
          if (L.overlap > 0) {
            const seen = new Set<string>();
            const cross = (x: number, y: number) => {
              const k = `${x.toFixed(2)}:${y.toFixed(2)}`;
              if (seen.has(k)) return;
              seen.add(k);
              cues += `<i class="align" style="left:${n(x)}mm;top:${n(y)}mm"></i>`;
            };
            if (L.cols > 1) {
              if (t.col > 0) cross(offX + L.overlap / 2, offY + boxH / 2);
              if (t.col < L.cols - 1) cross(offX + L.tileW - L.overlap / 2, offY + boxH / 2);
            }
            if (L.rows > 1) {
              if (t.row > 0) cross(offX + boxW / 2, offY + L.overlap / 2);
              if (t.row < L.rows - 1) cross(offX + boxW / 2, offY + L.tileH - L.overlap / 2);
            }
          }
        }
      }
      const hint = !multi ? "" : L.overlap > 0 ? "Cut along the dashed lines and line up the + marks" : "Join the sheets at the corner marks";
      const pic = input.actualPictures?.[i] ?? input.overview;
      pages.push(`<section class="page actual">
<div class="ahead"><span>${label}</span><span>${title} · ${W.toFixed(1)} × ${H.toFixed(1)} mm</span></div>
<div class="apad"><div class="abody">${gridAt(offX, offY, t)}<div class="clip" style="left:${n(offX)}mm;top:${n(offY)}mm;width:${n(cw)}mm;height:${n(ch)}mm"><img src="${pic}" alt="" style="width:${n(cw)}mm;height:${n(ch)}mm"></div>${cues}</div></div>
<div class="afoot"><span class="scalebar"></span><span>50 mm scale check · print at 100% (not “fit to page”) · ${gridStep} mm grid</span>${hint ? `<span class="hint">${hint}</span>` : ""}</div></section>`);
    }
  }
  if (s.views.info) pages.push(`<section class="page">${head}<div class="info">${esc(s.infoText || "").replace(/\n/g, "<br>")}</div></section>`);
  // the fixed footer would print over the actual-size sheets, so it is left out when they are selected
  const footer = s.showFooter && s.footer && !s.views.actualSize ? `<footer>${esc(s.footer)}</footer>` : "";
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(job.title || input.name)}</title><style>
@page { size: ${paper.css}; margin: 12mm; }
* { box-sizing: border-box; }
html, body { margin: 0; }
body { font: 10pt/1.35 system-ui, "Segoe UI", Roboto, sans-serif; color: #222; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.page { width: ${pw - 24}mm; break-after: page; padding-bottom: 8mm; }
.page:last-of-type { break-after: auto; }
header { display: flex; align-items: flex-start; gap: 5mm; border-bottom: 0.4mm solid #222; padding-bottom: 3mm; margin-bottom: 4mm; }
.logo { max-height: 18mm; max-width: 40mm; object-fit: contain; }
.headline { flex: 1; }
h1 { margin: 0 0 1mm; font-size: 17pt; }
.headline p { margin: 0; } .headline span { color: #666; }
.date { color: #666; white-space: nowrap; }
.details { display: flex; gap: 6mm; margin-bottom: 4mm; }
.details dl, .materials { display: grid; grid-template-columns: auto auto; gap: 0.6mm 3mm; margin: 0; align-content: start; }
.details dt, .materials dt { color: #666; } .details dd, .materials dd { margin: 0; font-weight: 600; }
.details .time dd { font-size: 12pt; }
figure { margin: 0; display: flex; align-items: center; justify-content: center; position: relative; }
figure.big { height: 150mm; border: 0.3mm solid #ddd; border-radius: 2mm; margin-bottom: 4mm; }
figure.big img { max-width: 92%; max-height: 92%; object-fit: contain; }
figure .chip { position: absolute; left: 3mm; top: 3mm; width: 10mm; height: 10mm; border-radius: 1.5mm; border: 0.3mm solid #ccc; }
.pattern figure.full { height: ${ph - 34}mm; padding: ${CUT_OFFSET}mm; } .fullwrap { position: relative; display: flex; max-width: 100%; max-height: 100%; min-width: 0; min-height: 0; } .fullwrap img { max-width: 100%; max-height: 100%; object-fit: contain; display: block; }
.fullwrap .centercross { left: 50%; top: 50%; }
.cutlines { position: absolute; overflow: visible; pointer-events: none; }
.fullwrap .cutlines { inset: 0; width: 100%; height: 100%; }
.cutlines path { fill: none; stroke: #b3261e; stroke-width: 0.3mm; stroke-dasharray: 1.5 1; vector-effect: non-scaling-stroke; }
.marks { position: absolute; inset: 0; overflow: hidden; pointer-events: none; }
.centercross { position: absolute; width: 6mm; height: 6mm; transform: translate(-50%, -50%); }
.centercross::before { content: ""; position: absolute; left: 0; right: 0; top: 50%; border-top: 0.3mm solid #1f6feb; }
.centercross::after { content: ""; position: absolute; top: 0; bottom: 0; left: 50%; border-left: 0.3mm solid #1f6feb; }
.palette { display: grid; grid-template-columns: repeat(${blocks.length > 12 ? 6 : 4}, 1fr); gap: 2mm; }
.swatch { border-radius: 1.5mm; padding: 2mm; min-height: 14mm; display: flex; flex-direction: column; font-size: 8pt; border: 0.3mm solid #ccc; break-inside: avoid; }
.swatch b { font-size: 9pt; }
.signature { margin-top: 12mm; border-top: 0.3mm solid #222; width: 70mm; padding-top: 1mm; color: #666; }
.materials { margin-top: 2mm; }
table.opd { width: 100%; border-collapse: collapse; }
.opd th { text-align: left; font-size: 8pt; color: #666; font-weight: 600; border-bottom: 0.3mm solid #222; padding: 1mm; }
.opd td { border-bottom: 0.2mm solid #ddd; padding: 1.5mm 1mm; vertical-align: top; }
.opd tr { break-inside: avoid; }
.opd td span { display: block; } .opd td b { display: block; }
.opd .sw { width: 13mm; font-weight: 700; text-align: center; vertical-align: middle; }
.opd .sum .sw { background: #eee; }
.opd .th img { display: block; object-fit: contain; }
.opd .notes { width: 40mm; white-space: pre-wrap; }
.info { white-space: normal; font-size: 11pt; }
.page.actual { padding-bottom: 0; }
.ahead { height: 7mm; display: flex; align-items: center; justify-content: space-between; gap: 4mm; font-size: 8pt; color: #444; }
.apad { padding: 3mm; }
.abody { position: relative; width: ${planTiles(1, 1, s.paper, 0).tileW}mm; height: ${planTiles(1, 1, s.paper, 0).tileH}mm; }
.clip { position: absolute; overflow: hidden; }
.clip img { position: absolute; left: 0; top: 0; max-width: none; display: block; }
.crop { position: absolute; width: 3mm; height: 3mm; }
.crop.tl { border-right: 0.25mm solid #444; border-bottom: 0.25mm solid #444; }
.crop.tr { border-left: 0.25mm solid #444; border-bottom: 0.25mm solid #444; }
.crop.bl { border-right: 0.25mm solid #444; border-top: 0.25mm solid #444; }
.crop.br { border-left: 0.25mm solid #444; border-top: 0.25mm solid #444; }
.cutline { position: absolute; }
.cutline.v { border-left: 0.3mm dashed #b3261e; }
.cutline.h { border-top: 0.3mm dashed #b3261e; }
.align { position: absolute; width: 4mm; height: 4mm; transform: translate(-50%, -50%); }
.align::before { content: ""; position: absolute; left: 0; right: 0; top: 50%; border-top: 0.3mm solid #1f6feb; }
.align::after { content: ""; position: absolute; top: 0; bottom: 0; left: 50%; border-left: 0.3mm solid #1f6feb; }
.aligngrid { position: absolute; inset: 0; pointer-events: none; }
.afoot { height: 6mm; display: flex; align-items: center; gap: 3mm; font-size: 7pt; color: #444; white-space: nowrap; }
.afoot .hint { margin-left: auto; }
.scalebar { flex: none; width: 50mm; height: 2mm; border: 0.25mm solid #222; border-top: 0; }
footer { position: fixed; bottom: 0; left: 0; right: 0; text-align: center; font-size: 8pt; color: #888; }
@media screen {
  html { background: transparent; }
  body { padding: 0; zoom: var(--zoom, 1); }
  .page { width: ${pw}mm; min-height: ${ph}mm; padding: 12mm; margin: 0 auto 8mm; background: #fff; box-shadow: 0 1mm 4mm rgba(0,0,0,.18); position: relative; break-after: auto; }
  footer { display: none; }
  .page.actual::after { content: none; }
  .page::after { content: ${JSON.stringify(s.showFooter ? s.footer : "").replace(/</g, "\\3c ")}; position: absolute; bottom: 5mm; left: 0; right: 0; text-align: center; font-size: 8pt; color: #888; }
}
</style></head><body>${pages.join("\n") || `<section class="page"><p>Choose at least one layout.</p></section>`}${footer}</body></html>`;
}
