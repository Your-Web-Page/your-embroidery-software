// A design bigger than the hoop: cut it into rows and columns of pieces, and
// give each piece what it needs to be sewn and to place the next one.
//
// Every piece is its own tile plus half the overlap on each shared seam, so the
// two pieces of a seam sew the same stitches there and the seam cannot open.
// A piece is written as one machine file, moved so its entry mark is the needle
// start (you hoop the fabric with the needle on that mark), and it ends with
// the frame line: a single running
// stitch around the piece, which the machine's laser follows for the next hoop.
// A small square with a cross marks the entry point of a piece; each piece also
// sews the marks of the piece to its right and the piece below it, so the next
// hoop already carries the target of its start point.

import { FLAG, type DstStitch, type PlanData } from "../types";
import { planBounds as stitchBounds } from "./planBounds";

export interface SplitOptions {
  rows: number;
  cols: number;
  /** Doubled stitches along each shared seam, mm. */
  overlap: number;
  /** A square with a cross at the entry point of each piece. */
  marks: boolean;
  /** The frame line around each piece, sewn last. */
  frame: boolean;
  /** Side of the mark's square, mm. */
  markSize: number;
  /** Distance of the mark from the piece's top-left corner, mm. */
  markInset: number;
}

export const SPLIT_DEFAULTS: SplitOptions = { rows: 3, cols: 3, overlap: 1, marks: true, frame: true, markSize: 8, markInset: 5 };

/** The frame line's and the marks' stitch length, mm. */
const RUN = 2.5;
const MARK_RUN = 1.8;

export interface SplitBox {
  row: number;
  col: number;
  /** Plan coordinates, mm: the piece's sewing area, its overlap included. */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface Piece {
  box: SplitBox;
  /** 0-based place in sewing order: row by row, left to right. */
  n: number;
  width: number;
  height: number;
  /** The piece's records, moved so the piece's centre is (0, 0). */
  stitches: DstStitch[];
  /** Needle penetrations in the piece. */
  count: number;
}

export const isSew = (flags: number) => (flags & FLAG.COMMANDS) === 0;
export const boxWidth = (b: SplitBox) => b.x1 - b.x0;
export const boxHeight = (b: SplitBox) => b.y1 - b.y0;
export const clampSplit = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(Number.isFinite(v) ? v : lo)));

/** The area a piece must fit: the hoop, capped by the machine's field when that is smaller. */
export interface SewArea {
  /** The hoop's name, with a note when the machine's field is the limit. */
  name: string;
  width: number;
  height: number;
}

/**
 * The area pieces are split to fit: the hoop chosen in the design, but never
 * more than the machine's own field. A custom hoop can be larger than the
 * machine reaches, and a piece that size cannot be sewn.
 */
export function sewArea(hoop: { name: string; width: number; height: number }, field?: { width: number; height: number }): SewArea {
  const width = field && field.width > 0 ? Math.min(hoop.width, field.width) : hoop.width;
  const height = field && field.height > 0 ? Math.min(hoop.height, field.height) : hoop.height;
  const capped = width < hoop.width - 1e-6 || height < hoop.height - 1e-6;
  return { name: capped ? `${hoop.name} (machine field)` : hoop.name, width, height };
}

/** The box that holds every stitch of the plan, as the split's first box (lib/planBounds does the walk). */
export function planBounds(plan: PlanData): SplitBox | null {
  const box = stitchBounds(plan);
  return box ? { row: 0, col: 0, x0: box.x, y0: box.y, x1: box.x + box.w, y1: box.y + box.h } : null;
}

/**
 * The pieces of a design, row by row. A seam gets `overlap` mm of doubled
 * stitches: each piece reaches half of it across the seam. The design's own
 * outer edges get no overlap.
 */
export function splitBoxes(bounds: SplitBox, opts: SplitOptions): SplitBox[] {
  const rows = clampSplit(opts.rows, 1, 20);
  const cols = clampSplit(opts.cols, 1, 20);
  const w = bounds.x1 - bounds.x0;
  const h = bounds.y1 - bounds.y0;
  const tw = w / cols;
  const th = h / rows;
  const o = Math.max(0, opts.overlap) / 2;
  const out: SplitBox[] = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const x = bounds.x0 + c * tw;
      const y = bounds.y0 + r * th;
      out.push({
        row: r,
        col: c,
        x0: x - (c > 0 ? o : 0),
        y0: y - (r > 0 ? o : 0),
        x1: x + tw + (c < cols - 1 ? o : 0),
        y1: y + th + (r < rows - 1 ? o : 0),
      });
    }
  return out;
}

/** Where the needle starts a piece and where its square with a cross sits: near the top-left corner. */
export function entryPoint(box: SplitBox, opts: SplitOptions): [number, number] {
  const half = opts.markSize / 2;
  return [box.x0 + opts.markInset + half, box.y0 + opts.markInset + half];
}

type Pt = { x: number; y: number };

/** The part of the segment a → b inside the box (Liang–Barsky), or null. */
export function clipSegment(a: Pt, b: Pt, box: SplitBox): [Pt, Pt] | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let t0 = 0;
  let t1 = 1;
  const p = [-dx, dx, -dy, dy];
  const q = [a.x - box.x0, box.x1 - a.x, a.y - box.y0, box.y1 - a.y];
  for (let i = 0; i < 4; i++) {
    if (p[i] === 0) {
      if (q[i] < 0) return null;
      continue;
    }
    const r = q[i] / p[i];
    if (p[i] < 0) {
      if (r > t1) return null;
      if (r > t0) t0 = r;
    } else {
      if (r < t0) return null;
      if (r < t1) t1 = r;
    }
  }
  return [
    { x: a.x + dx * t0, y: a.y + dy * t0 },
    { x: a.x + dx * t1, y: a.y + dy * t1 },
  ];
}

const same = (a: Pt, b: Pt) => Math.abs(a.x - b.x) < 1e-9 && Math.abs(a.y - b.y) < 1e-9;

/**
 * The parts of one run of stitches that lie in the box, cut at its edges. A
 * stitch that crosses the whole box without stopping keeps the crossing part.
 */
export function clipRun(pts: readonly Pt[], box: SplitBox): Pt[][] {
  const out: Pt[][] = [];
  let cur: Pt[] | null = null;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const seg = clipSegment(a, b, box);
    if (!seg) {
      if (cur) out.push(cur);
      cur = null;
      continue;
    }
    const [p0, p1] = seg;
    if (cur && same(cur[cur.length - 1], p0)) cur.push(p1);
    else {
      if (cur) out.push(cur);
      cur = [p0, p1];
    }
    if (!same(p1, b)) {
      out.push(cur);
      cur = null;
    }
  }
  if (cur) out.push(cur);
  return out.filter((r) => r.length >= 2 && !r.every((p) => same(p, r[0])));
}

/** A run of stitches between two machine commands, with the colour block it belongs to. */
export interface Run {
  pts: Pt[];
  block: number;
}

/** The plan's stitches as runs between its commands; `block` counts colour changes. */
export function coverRuns(plan: PlanData): Run[] {
  const runs: Run[] = [];
  let pts: Pt[] = [];
  let block = 0;
  const flush = () => {
    if (pts.length >= 2) runs.push({ pts, block });
    pts = [];
  };
  for (let i = 0; i < plan.flags.length; i++) {
    const f = plan.flags[i];
    if (!isSew(f)) {
      flush();
      if (f & FLAG.COLOR_CHANGE) block++;
      continue;
    }
    pts.push({ x: plan.coords[2 * i], y: plan.coords[2 * i + 1] });
  }
  flush();
  return runs;
}

/** Points along a polyline, `step` mm apart, ends kept. */
export function resample(pts: readonly Pt[], step: number, closed = false): Pt[] {
  const line = closed ? [...pts, pts[0]] : pts;
  const out: Pt[] = [line[0]];
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1];
    const b = line[i];
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    const n = Math.max(1, Math.round(d / step));
    for (let k = 1; k <= n; k++) out.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n });
  }
  return out;
}

/** A square with a cross through it, centred on a point: the entry mark of a piece. */
export function markPaths(centre: Pt, size: number): Pt[][] {
  const h = size / 2;
  const square = [
    { x: centre.x - h, y: centre.y - h },
    { x: centre.x + h, y: centre.y - h },
    { x: centre.x + h, y: centre.y + h },
    { x: centre.x - h, y: centre.y + h },
  ];
  const arm = h * 0.8;
  return [
    resample(square, MARK_RUN, true),
    resample(
      [
        { x: centre.x - arm, y: centre.y },
        { x: centre.x + arm, y: centre.y },
      ],
      MARK_RUN,
    ),
    resample(
      [
        { x: centre.x, y: centre.y - arm },
        { x: centre.x, y: centre.y + arm },
      ],
      MARK_RUN,
    ),
  ];
}

/** The four sides of the piece, one running stitch. */
export function framePath(box: SplitBox): Pt[] {
  const corners = [
    { x: box.x0, y: box.y0 },
    { x: box.x1, y: box.y0 },
    { x: box.x1, y: box.y1 },
    { x: box.x0, y: box.y1 },
  ];
  return resample(corners, RUN, true);
}

/** A run as records: a trim first (the machine cuts, so no thread crosses the gap), then the stitches. */
const pushRun = (out: DstStitch[], pts: readonly Pt[], trim = true) => {
  if (trim) out.push({ x: pts[0].x, y: pts[0].y, flags: FLAG.TRIM });
  for (const p of pts) out.push({ x: p.x, y: p.y, flags: 0 });
};

/** The two pieces a piece builds the template for: its right neighbour and the one below. */
export function nextBoxes(box: SplitBox, boxes: readonly SplitBox[]): SplitBox[] {
  const out: SplitBox[] = [];
  const right = boxes.find((b) => b.row === box.row && b.col === box.col + 1);
  const below = boxes.find((b) => b.col === box.col && b.row === box.row + 1);
  if (right) out.push(right);
  if (below) out.push(below);
  return out;
}

/** Every record a piece sews: its part of the design, the entry marks, then the frame line last. */
export function pieceStitches(box: SplitBox, boxes: readonly SplitBox[], runs: readonly Run[], opts: SplitOptions): DstStitch[] {
  const out: DstStitch[] = [];
  let block = 0;
  let first = true;
  for (const run of runs) {
    for (const poly of clipRun(run.pts, box)) {
      // a colour change only when the block really changes: the file starts on block 0
      if (run.block !== block) {
        out.push({ x: poly[0].x, y: poly[0].y, flags: FLAG.COLOR_CHANGE });
        block = run.block;
      }
      pushRun(out, poly, !first);
      first = false;
    }
  }
  if (opts.marks) {
    for (const nb of nextBoxes(box, boxes)) {
      const [x, y] = entryPoint(nb, opts);
      for (const path of markPaths({ x, y }, opts.markSize)) pushRun(out, path);
    }
    const [ex, ey] = entryPoint(box, opts);
    for (const path of markPaths({ x: ex, y: ey }, opts.markSize)) pushRun(out, path);
  }
  if (opts.frame) pushRun(out, framePath(box));
  return out;
}

/**
 * Move a piece's records so its entry mark is the needle start (0, 0): at the
 * machine you hoop the fabric with the needle on that mark, so the file must
 * start there — that is what places every other stitch of the piece.
 */
export function originAtEntry(box: SplitBox, stitches: DstStitch[], opts: SplitOptions): DstStitch[] {
  const [ex, ey] = entryPoint(box, opts);
  return stitches.map((s) => ({ x: s.x - ex, y: s.y - ey, flags: s.flags }));
}

/** Every piece of the design, ready to write. */
export function splitPieces(plan: PlanData, opts: SplitOptions): Piece[] {
  const bounds = planBounds(plan);
  if (!bounds) return [];
  const boxes = splitBoxes(bounds, opts);
  const runs = coverRuns(plan);
  return boxes.map((box, n) => {
    const stitches = originAtEntry(box, pieceStitches(box, boxes, runs, opts), opts);
    return {
      box,
      n,
      width: boxWidth(box),
      height: boxHeight(box),
      stitches,
      count: stitches.filter((s) => s.flags === 0 || (s.flags & FLAG.COMMANDS) === 0).length,
    };
  });
}

/** How many stitches of the plan fall in each box (the dialog's piece list). */
export function countsPerBox(plan: PlanData, boxes: readonly SplitBox[]): number[] {
  const out = boxes.map(() => 0);
  for (let i = 0; i < plan.flags.length; i++) {
    if (!isSew(plan.flags[i])) continue;
    const x = plan.coords[2 * i];
    const y = plan.coords[2 * i + 1];
    for (let b = 0; b < boxes.length; b++) {
      const k = boxes[b];
      if (x >= k.x0 && x <= k.x1 && y >= k.y0 && y <= k.y1) out[b]++;
    }
  }
  return out;
}

/** `design_r2c3.dst` — row and column count from 1, the way the dialog lists them. */
export function boxFileName(base: string, box: { row: number; col: number }): string {
  return `${base}_r${box.row + 1}c${box.col + 1}.dst`;
}

/** The sheet that goes in the archive: the order, the marks and what to do at the machine. */
export function sewOrderText(name: string, pieces: readonly Piece[], opts: SplitOptions, hoop: string): string {
  const lines: string[] = [];
  if (!pieces.length) return `${name} — no pieces\n`;
  // the split clamps rows and columns, so the sheet says what was really cut
  const rows = Math.max(...pieces.map((p) => p.box.row)) + 1;
  const cols = Math.max(...pieces.map((p) => p.box.col)) + 1;
  lines.push(
    `${name} — ${pieces.length} piece${pieces.length === 1 ? "" : "s"} (${rows} ${rows === 1 ? "row" : "rows"} × ${cols} ${cols === 1 ? "column" : "columns"})`,
  );
  lines.push("");
  lines.push(`Hoop: ${hoop}`);
  lines.push(`Overlap: ${opts.overlap} mm of doubled stitches on each shared seam`);
  if (opts.marks)
    lines.push(
      `Entry mark: a ${opts.markSize} mm square with a cross, ${opts.markInset} mm from the piece's top-left corner.`,
      "A piece's file also carries the next pieces' marks, so it reaches past its frame line: split it to fit that larger size.",
    );
  lines.push("");
  lines.push("Sew in this order:");
  for (const p of pieces) {
    const r = p.box.row + 1;
    const c = p.box.col + 1;
    lines.push(`  ${p.n + 1}. row ${r}, column ${c} — ${boxFileName(name, p.box)} — ${p.width.toFixed(1)} × ${p.height.toFixed(1)} mm, ${p.count} stitches`);
  }
  lines.push("");
  lines.push(`Each file sews: the design${opts.marks ? ", then the entry marks" : ""}${opts.frame ? ", then the frame line last." : "."}`);
  lines.push("");
  lines.push("At the machine:");
  lines.push(`  1. Hoop the fabric for piece 1.${opts.frame ? " The piece's frame line must sit inside the hoop." : ""}`);
  lines.push(
    opts.frame
      ? "  2. Move the needle with the laser along the sewn frame line. Run X and Y: the laser must stay on the line."
      : "  2. Line the fabric up on the hoop's own marks, or on the edge of the design.",
  );
  lines.push(
    opts.marks
      ? "  3. Put the needle on the entry mark (the square with the cross). That is the start point."
      : "  3. Put the needle at the file's start point.",
  );
  const stays = [opts.frame ? "frame line" : "", opts.marks ? "entry marks" : ""].filter(Boolean).join(" and ");
  lines.push(`  4. Sew the file.${stays ? ` The ${stays} stay on the fabric.` : ""}`);
  lines.push(
    opts.marks && opts.frame
      ? "  5. Move the fabric to the next piece, put the needle on its entry mark and align on the sewn frame line again."
      : opts.marks
        ? "  5. Move the fabric to the next piece and put the needle on its entry mark."
        : opts.frame
          ? "  5. Move the fabric to the next piece and align on the sewn frame line again."
          : "  5. Move the fabric to the next piece and line the fabric up again.",
  );
  return `${lines.join("\n")}\n`;
}
