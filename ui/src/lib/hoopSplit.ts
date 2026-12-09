// Dividing a design that is bigger than the hoop (multi-hoop sewing): the
// design is cut along a grid of seams. The sections then move apart by a gap,
// so each one fits its hoop.
//
// Every section gets a crosshair at each corner a cut made, stitched last, so
// the next hoop can be aligned on it with a laser.
//
// Fills are cut at the seams (lib/cut). Satins, running lines, appliqué and
// locked objects keep their shape and go whole into the hoop their middle
// falls in — a satin cut in two would lose its rails, so those are reported
// and cut by hand with the cutter where they straddle a seam.

import type { DesignObject, StitchDocument, Vec2 } from "../types";
import { cutFills } from "./cut";
import { boxCentre, defaultRunning, objectBounds, transformObject, unionBoxes, uid, type Box } from "./geometry";
import { layerSetOf } from "./fillLayers";
import { pruneGroups } from "./layerRows";

/** The most seams each way (a 12 × 12 grid). */
const MAX_GRID = 12;
/** The crosshair's arm, mm: the whole cross is twice this. */
const CROSS_ARM = 10;
/** How far a crosshair's lines run past the corner, past the arm, mm. */
const CROSS_RUN = 2;
/** How far the alignment crosshair sits outside the section's cut edge, mm. */
const ALIGN_AWAY = 12;
/**
 * The names of the two crosshairs a section can hold:
 * - the alignment crosshair (`ALIGN_CROSSHAIR`), out in the gap beside the
 *   section. It is stitched last and removed: its lines are what the next
 *   hoop's laser follows.
 * - the start crosshair (`SECTION_CROSSHAIR`), at the section's cut corner,
 *   stitched first. It is where the sewing begins, on top of where the last
 *   hoop ended.
 */
export const SECTION_CROSSHAIR = "Start crosshair";
export const ALIGN_CROSSHAIR = "Alignment crosshair";

/** The crosshair's arm length, mm (each line is twice this plus its run past each end). */
export const crosshairArm = () => CROSS_ARM;

/** One section's size, mm. */
export function sectionFootprint(box: Box, cols: number, rows: number): { w: number; h: number } {
  return { w: box.w / cols, h: box.h / rows };
}

export interface HoopSplitOptions {
  /** Sections across and down. */
  cols: number;
  rows: number;
  /** The gap left between two sections, mm. */
  gap?: number;
  /** Stitch a crosshair at each corner a cut made, last in each section. */
  crosshairs: boolean;
}

export const DEFAULT_HOOP_GAP = 10;
export const DEFAULT_HOOP_SPLIT: HoopSplitOptions = { cols: 2, rows: 2, gap: DEFAULT_HOOP_GAP, crosshairs: true };

export interface HoopSection {
  /** "Hoop 2 · bottom left". */
  name: string;
  /** The section's objects in sewing order. */
  ids: string[];
}

export interface HoopSplitResult {
  doc: StitchDocument;
  sections: HoopSection[];
  /** Fills divided at a seam. */
  cut: number;
  /** Shapes still crossing a seam (satins, lines, appliqué, locked objects). */
  whole: number;
  /** The gap left between two sections, mm. */
  gap: number;
  /** Start crosshairs, where the sewing begins in each section. */
  crosshairs: number;
  /** Alignment crosshairs, in the gap beside each section and stitched last. */
  alignments: number;
  /** Sections with no crosshair: none fit beside a seam. */
  withoutCrosshair: string[];
}

const clampInt = (v: number) => Math.max(1, Math.min(MAX_GRID, Math.round(Number.isFinite(v) ? v : 1)));

/**
 * How many sections a design needs to fit a hoop: the fewest whose sections are
 * no bigger than the hoop.
 */
export function gridFor(b: Box, hoop: { width: number; height: number }): { cols: number; rows: number } {
  const fit = (size: number, across: number) => {
    for (let n = 1; n <= MAX_GRID; n++) if (size / n <= across + 1e-9) return n;
    return MAX_GRID;
  };
  return { cols: fit(b.w, hoop.width), rows: fit(b.h, hoop.height) };
}

interface SeamGrid {
  box: Box;
  cellW: number;
  cellH: number;
  xs: number[];
  ys: number[];
}

/** The design's box and its seam lines for a cols × rows split. */
function seamGrid(doc: StitchDocument, cols: number, rows: number): SeamGrid | null {
  const box = unionBoxes(doc.objects.filter((x) => x.visible).map(objectBounds));
  if (!box) return null;
  const xs = Array.from({ length: cols - 1 }, (_, i) => box.x + (box.w * (i + 1)) / cols);
  const ys = Array.from({ length: rows - 1 }, (_, i) => box.y + (box.h * (i + 1)) / rows);
  const { w: cellW, h: cellH } = sectionFootprint(box, cols, rows);
  return { box, cellW, cellH, xs, ys };
}

/**
 * Visible shapes the split keeps whole that cross a seam, for the dialog's
 * warning: a satin, a line or a locked fill cannot be cut at the seam, so it
 * would sew across the gap between two sections.
 */
export function wholeCrossingSeams(doc: StitchDocument, cols: number, rows: number): number {
  const grid = seamGrid(doc, clampInt(cols), clampInt(rows));
  if (!grid) return 0;
  const { xs, ys } = grid;
  return crossingSeams(doc.objects, xs, ys).filter((x) => x.locked || x.stitch.type !== "fill").length;
}

/** A column's place: "left", "centre", "right", or its number past three. */
function columnName(col: number, cols: number): string {
  if (cols > 3) return `column ${col + 1}`;
  if (cols === 1) return "";
  return col === 0 ? "left" : col === cols - 1 ? "right" : "centre";
}

/** A row's place: "top", "middle", "bottom", or its number past three. */
function rowName(row: number, rows: number): string {
  if (rows > 3) return `row ${row + 1}`;
  if (rows === 1) return "";
  return row === 0 ? "top" : row === rows - 1 ? "bottom" : "middle";
}

/** "Hoop 3 · top right": where a section sits in the design. */
export function sectionName(col: number, row: number, cols: number, rows: number): string {
  const hoop = `Hoop ${row * cols + col + 1}`;
  const where = [rowName(row, rows), columnName(col, cols)].filter(Boolean).join(" ");
  return where ? `${hoop} · ${where}` : hoop;
}

/** Does a vertical seam at x cross the box? */
const crossesVertical = (b: Box, x: number) => b.x < x - 1e-6 && b.x + b.w > x + 1e-6;

/** Does a horizontal seam at y cross the box? */
const crossesHorizontal = (b: Box, y: number) => b.y < y - 1e-6 && b.y + b.h > y + 1e-6;

/** Does the seam a→c (axis-aligned) cross the box? */
const crossesSeam = (b: Box, a: Vec2, c: Vec2) => (a[0] === c[0] ? crossesVertical(b, a[0]) : crossesHorizontal(b, a[1]));

/** Visible shapes whose box crosses one of the grid's seam lines. */
function crossingSeams(objects: DesignObject[], xs: number[], ys: number[]): DesignObject[] {
  return objects.filter((x) => {
    if (!x.visible) return false;
    const b = objectBounds(x);
    return !!b && (xs.some((s) => crossesVertical(b, s)) || ys.some((s) => crossesHorizontal(b, s)));
  });
}

/** The cut piece's name without the " a"/" b" halves piled up by each seam. */
const baseName = (name: string) => name.replace(/( [ab])+$/, "");

/**
 * A section's crosshairs, mm, from the corners its cuts made.
 *
 * A section has a seam on its left or right (a column seam), on its top or
 * bottom (a row seam), or both. A seam's cut line carries on past the section,
 * so a crosshair on it has its lines along the cut — and the neighbouring
 * section has a crosshair there too, facing it across the gap.
 *
 * - Where a column seam and a row seam meet, the section's cut corner:
 *   - the **start** crosshair, an arm's reach in from the corner. It is where
 *     the sewing begins. A section with no such corner (a cut only one way)
 *     gets two, one at each end of the cut.
 *   - the **alignment** crosshair, outside the corner in the gap, beside the
 *     cut lines: the next hoop is lined up on it with the laser.
 * - The design's outer edges are never cut, so they get neither.
 *
 * Without a gap the crosshairs sit half a section in instead, away from the
 * design.
 */
function sectionCrosshairs(
  col: number,
  row: number,
  x0: number,
  y0: number,
  w: number,
  h: number,
  cols: number,
  rows: number,
  gap: number,
): { start: Vec2[]; align: Vec2[] } {
  const across = col > 0 || col < cols - 1;
  const down = row > 0 || row < rows - 1;
  if (!across && !down) return { start: [], align: [] };
  // the section's own cut sides: which side of it a cut is on
  const left = col > 0;
  const right = col < cols - 1;
  const above = row > 0;
  const below = row < rows - 1;
  // the cut corner, an arm's reach in; without that on this side, half a section in
  const cx = left ? x0 + (gap > 0 ? CROSS_ARM : w / 2) : right ? x0 + w - (gap > 0 ? CROSS_ARM : w / 2) : x0 + w / 2;
  const cy = above ? y0 + (gap > 0 ? CROSS_ARM : h / 2) : below ? y0 + h - (gap > 0 ? CROSS_ARM : h / 2) : y0 + h / 2;
  // the alignment crosshair sits outside the cut corner, in the gap: its lines
  // are on the cut lines', so a laser along them shows the hoop is straight.
  // Without a gap there is no room outside, so it goes inside instead.
  const ax = left ? x0 - ALIGN_AWAY : right ? x0 + w + ALIGN_AWAY : cx;
  const ay = above ? y0 - ALIGN_AWAY : below ? y0 + h + ALIGN_AWAY : cy;
  const out: Vec2 = gap > 0 ? [ax, ay] : [cx, cy];
  // both seams meet: one corner each
  if ((left || right) && (above || below)) return { start: [[cx, cy]], align: [out] };
  // one seam only: the start crosshairs sit at both ends of the cut
  if (left || right)
    return {
      start: [
        [cx, y0 + CROSS_ARM],
        [cx, y0 + h - CROSS_ARM],
      ],
      align: [out],
    };
  return {
    start: [
      [x0 + CROSS_ARM, cy],
      [x0 + w - CROSS_ARM, cy],
    ],
    align: [out],
  };
}

/**
 * A crosshair: two straight running lines through a corner the cut made, one
 * along the seam and one across it, meeting on the corner. Each line runs
 * past the cross's arm at both ends, so its last stitch crosses the corner
 * point and leaves no break there.
 *
 * A start crosshair is sewn from its centre out, so its first stitch is the
 * point the section is measured from: the needle starts exactly there. The
 * alignment crosshair is two full lines, sewn last for the laser.
 */
function crosshair(p: Vec2, thread: string, name: string, fromCentre = false): DesignObject {
  const reach = CROSS_ARM + CROSS_RUN;
  const line = (a: Vec2, c: Vec2) => ({ closed: false, nodes: [{ p: a }, { p: c }] });
  const paths = fromCentre
    ? [line(p, [p[0] + reach, p[1]]), line(p, [p[0] - reach, p[1]]), line(p, [p[0], p[1] - reach]), line(p, [p[0], p[1] + reach])]
    : [line([p[0] - reach, p[1]], [p[0] + reach, p[1]]), line([p[0], p[1] - reach], [p[0], p[1] + reach])];
  return {
    id: uid(),
    name,
    thread,
    visible: true,
    locked: false,
    paths,
    stitch: { type: "running", ...defaultRunning() },
    trimAfter: false,
    stopAfter: false,
  };
}

/**
 * Divide `doc` into `cols × rows` hoop sections. Null when there is nothing
 * visible to divide, or when a single section was asked for.
 */
export function splitForHoops(doc: StitchDocument, o: HoopSplitOptions): HoopSplitResult | null {
  const cols = clampInt(o.cols);
  const rows = clampInt(o.rows);
  if (cols === 1 && rows === 1) return null;
  const grid = seamGrid(doc, cols, rows);
  if (!grid || grid.box.w < 1e-6 || grid.box.h < 1e-6) return null;
  const { box: b, cellW, cellH, xs, ys } = grid;
  const pad = 10 + Math.max(b.w, b.h); // past the design, so each seam meets every edge it crosses

  // fills are cut seam by seam, so each piece is cut by every line that crosses it
  let out = doc;
  const seams: [Vec2, Vec2][] = [
    ...xs.map(
      (x) =>
        [
          [x, b.y - pad],
          [x, b.y + b.h + pad],
        ] as [Vec2, Vec2],
    ),
    ...ys.map(
      (y) =>
        [
          [b.x - pad, y],
          [b.x + b.w + pad, y],
        ] as [Vec2, Vec2],
    ),
  ];
  for (const [a, c] of seams) {
    const targets = out.objects.filter((x) => {
      if (!x.visible || x.locked || x.stitch.type !== "fill") return false;
      const bb = objectBounds(x);
      return !!bb && crossesSeam(bb, a, c);
    });
    if (!targets.length) continue;
    out = cutFills(out, targets, a, c).doc;
  }

  // a fill that no longer exists whole was divided (a gradient counts once)
  const alive = new Set(out.objects.map((x) => x.id));
  const dividedSets = new Set<string>();
  for (const x of doc.objects) if (x.stitch.type === "fill" && !alive.has(x.id)) dividedSets.add(layerSetOf(x) ?? x.id);
  const cut = dividedSets.size;

  // what still crosses a seam: shapes that were not cut
  const whole = crossingSeams(out.objects, xs, ys).length;

  // which section an object belongs to: the one its middle falls in
  const homeOf = (x: DesignObject) => {
    const bb = objectBounds(x);
    const c = bb ? boxCentre(bb) : [b.x, b.y];
    const col = Math.max(0, Math.min(cols - 1, Math.floor((c[0] - b.x) / cellW + 1e-9)));
    const row = Math.max(0, Math.min(rows - 1, Math.floor((c[1] - b.y) / cellH + 1e-9)));
    return row * cols + col;
  };

  // the sections move apart: the first stays where it is and each other one
  // moves by the gap only — the cell position is already in the objects — so a
  // gap of `gap` mm opens between neighbours
  const gap = Math.max(0, Math.min(400, o.gap ?? DEFAULT_HOOP_GAP));
  const home: [number, number][] = Array.from({ length: cols * rows }, (_, k) => [(k % cols) * gap, Math.floor(k / cols) * gap]);
  const buckets: DesignObject[][] = Array.from({ length: cols * rows }, () => []);
  const hidden: DesignObject[] = [];
  for (const x of out.objects) {
    if (!x.visible) {
      hidden.push(x);
      continue;
    }
    const k = homeOf(x);
    const [dx, dy] = home[k];
    buckets[k].push(dx || dy ? transformObject(x, [1, 0, 0, 1, dx, dy]) : x);
  }

  // the two crosshairs a section's cuts make: the start crosshair at its cut
  // corner (where the sewing begins) and the alignment crosshair in the gap
  // beside it (what the next hoop's laser follows, stitched last so it is easy
  // to remove). Neither goes on the design's outer edges.
  const withoutCrosshair: string[] = [];
  let crosshairs = 0;
  let alignments = 0;
  for (let k = 0; k < buckets.length; k++) {
    const list = buckets[k];
    if (!list.length || !o.crosshairs) continue;
    const col = k % cols;
    const row = Math.floor(k / cols);
    const name = sectionName(col, row, cols, rows);
    const thread = list[0].thread || doc.threads[0]?.id;
    if (!thread) {
      withoutCrosshair.push(name);
      continue;
    }
    const x0 = b.x + col * (cellW + gap);
    const y0 = b.y + row * (cellH + gap);
    const { start, align } = sectionCrosshairs(col, row, x0, y0, cellW, cellH, cols, rows, gap);
    // the start crosshairs open the section: they are where sewing begins
    for (const at of start) list.unshift(crosshair(at, thread, SECTION_CROSSHAIR, true));
    // the alignment crosshairs close it: they are stitched last
    for (const at of align) list.push(crosshair(at, thread, ALIGN_CROSSHAIR));
    crosshairs += start.length;
    alignments += align.length;
  }

  // one group per section, named after its hoop; objects in a group already
  // keep it, nested in the hoop's
  const before = new Set(doc.objects.map((x) => x.id));
  const objects: DesignObject[] = [];
  const sections: HoopSection[] = [];
  const groupNames: Record<string, string> = { ...(out.groupNames ?? {}) };
  const groupParents: Record<string, string> = { ...(out.groupParents ?? {}) };
  for (let k = 0; k < buckets.length; k++) {
    const list = buckets[k];
    if (!list.length) continue;
    const name = sectionName(k % cols, Math.floor(k / cols), cols, rows);
    const g = list.length > 1 ? uid("g") : null;
    if (g) groupNames[g] = name;
    // the hoop's own crosshairs do not count as company: a hoop holding one
    // design object has no group of its own (a group of one dissolves), so the
    // hoop is in its name
    const isCrosshair = (x: DesignObject) => x.name === SECTION_CROSSHAIR || x.name === ALIGN_CROSSHAIR;
    const design = list.filter((x) => !isCrosshair(x));
    for (const x of list) {
      const nm = before.has(x.id) ? x.name : baseName(x.name);
      const alone = !isCrosshair(x) && design.length === 1;
      let y: DesignObject = { ...x, name: alone ? `${nm} · hoop ${k + 1}` : nm };
      if (g) {
        if (y.group) groupParents[y.group] = g;
        else y = { ...y, group: g };
      }
      objects.push(y);
    }
    sections.push({ name, ids: list.map((x) => x.id) });
  }
  for (const x of hidden) objects.push(x);

  const result = pruneGroups({ ...out, objects, groupNames, groupParents });
  return { doc: result, sections, cut, whole, gap, crosshairs, alignments, withoutCrosshair };
}
