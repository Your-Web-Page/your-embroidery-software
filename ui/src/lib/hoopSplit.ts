// Dividing a design that is bigger than the hoop (multi-hoop sewing): the
// design is cut along a grid of seams. The sections then move apart by a gap,
// so each one fits its hoop.
//
// Every cut side gets three crosses on the cut line: the direction, the
// alignment and the start of the next section. The start crosses are sewn
// first, so the needle starts on one of them; the other two are sewn last, on
// top of the design. The section on the other side of the cut has crosses at
// the same points, so the pieces line up when they are put back together.
//
// Fills are cut at the seams (lib/cut). Satin columns, running lines and manual
// lines are cut at the seams too, on the curve: both rails of a satin at the
// matching point, so each piece keeps its column and its rungs. A locked
// object keeps its shape and goes whole into the hoop its middle falls in, and
// the dialog reports it.

import type { DesignObject, PathNode, StitchDocument, SubPath, Vec2 } from "../types";
import { insertNode, segmentCount, segmentPoint } from "./bezier";
import { unlinkClone } from "./clones";
import { cutFills } from "./cut";
import { boxCentre, defaultRunning, objectBounds, satinRailIndices, transformObject, unionBoxes, uid, type Box } from "./geometry";
import { layerSetOf } from "./fillLayers";
import { pruneGroups } from "./layerRows";
import { keepPins } from "./pins";

/** The most seams each way (a 12 × 12 grid). */
const MAX_GRID = 12;
/** The crosshair's arm, mm: the whole cross is twice this. */
const CROSS_ARM = 10;
/** How far a crosshair's lines run past the corner, past the arm, mm. */
const CROSS_RUN = 2;
/**
 * The three crosses a section gets on each cut side, in the order they are
 * stitched. All three sit on the cut line, so the section on the other side of
 * the cut has a cross at the same point: put the two pieces back together and
 * the crosses overlap.
 * - the direction crosshair, a quarter of the way along the cut: it shows which
 *   way the cut runs.
 * - the alignment crosshair, halfway along: it lines the hoop up.
 * - the start crosshair, three quarters along, nearest the end of the cut: it
 *   is where the next section starts.
 */
export const DIRECTION_CROSSHAIR = "Direction crosshair";
export const ALIGN_CROSSHAIR = "Alignment crosshair";
export const SECTION_CROSSHAIR = "Start crosshair";
export const CROSSHAIR_NAMES = [DIRECTION_CROSSHAIR, ALIGN_CROSSHAIR, SECTION_CROSSHAIR];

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
  /** Shapes cut at a seam: fills, satins and lines. */
  cut: number;
  /** Locked shapes still crossing a seam, sewn whole in the hoop their middle falls in. */
  whole: number;
  /** The gap left between two sections, mm. */
  gap: number;
  /** Crosses stitched last in the sections: three on each cut side. */
  crosshairs: number;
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
 * warning: a locked shape is not cut at the seam, so it would sew across the
 * gap between two sections.
 */
export function wholeCrossingSeams(doc: StitchDocument, cols: number, rows: number): number {
  const grid = seamGrid(doc, clampInt(cols), clampInt(rows));
  if (!grid) return 0;
  const { xs, ys } = grid;
  return crossingSeams(doc.objects, xs, ys).filter((x) => x.locked).length;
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
 * The crosses a section's cuts get, mm: three on each cut side, on the cut line
 * at a quarter, a half and three quarters of the way along it.
 *
 * A cross sits on the cut line, so the section on the other side of the cut has
 * a cross at the same point: put the two pieces back together and the crosses
 * overlap. The three are named for what they do (see CROSSHAIR_NAMES).
 *
 * The design's outer edges are never cut, so they get none.
 */
function sectionCrosshairs(col: number, row: number, x0: number, y0: number, w: number, h: number, cols: number, rows: number): { p: Vec2; name: string }[] {
  const out: { p: Vec2; name: string }[] = [];
  const at = (from: number, size: number, k: number) => from + (size * k) / 4;
  // a cut down the left or right side: the crosses run down the cut line
  const down = (x: number) => {
    for (const k of [1, 2, 3]) out.push({ p: [x, at(y0, h, k)], name: CROSSHAIR_NAMES[k - 1] });
  };
  // a cut along the top or bottom: the crosses run across the cut line
  const along = (y: number) => {
    for (const k of [1, 2, 3]) out.push({ p: [at(x0, w, k), y], name: CROSSHAIR_NAMES[k - 1] });
  };
  if (col > 0) down(x0);
  if (col < cols - 1) down(x0 + w);
  if (row > 0) along(y0);
  if (row < rows - 1) along(y0 + h);
  return out;
}

/**
 * A crosshair: two straight running lines through a point on the cut line, one
 * along the cut and one across it. Each line runs past the cross's arm at both
 * ends, so its last stitch crosses the point and leaves no break there.
 *
 * The cross sits on the cut line, so the section on the other side of the cut
 * has a cross at the same point: put the two pieces back together and the
 * crosses overlap.
 *
 * A start crosshair is sewn from its centre out (`fromCentre`), so its first
 * stitch is the point itself: the needle starts exactly there.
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

/** A seam line: a vertical one (x = v) or a horizontal one (y = v). */
interface Seam {
  vertical: boolean;
  v: number;
}

/** A point's place across the seam: its x for a vertical seam, its y for a horizontal one. */
const across = (p: Vec2, s: Seam) => (s.vertical ? p[0] : p[1]);

/** Which side of the seam a point is on: 0 below or left of it, 1 above or right. */
const sideOf = (p: Vec2, s: Seam) => (across(p, s) < s.v ? 0 : 1);

/** Sub-path `sp` split at segment `seg`, parameter `t`, the curve's shape kept. */
function splitSubPath(sp: SubPath, seg: number, t: number): SubPath[] {
  const { sp: cut, index } = insertNode(sp, seg, t);
  const nodes = cut.nodes;
  const mid = nodes[index];
  const before: PathNode = { p: mid.p, ...(mid.i ? { i: mid.i } : {}) };
  const after: PathNode = { p: mid.p, ...(mid.o ? { o: mid.o } : {}) };
  // opening a closed path: it starts and ends at the cut
  if (sp.closed) return [{ closed: false, nodes: [after, ...nodes.slice(index + 1), ...nodes.slice(0, index), before] }];
  return [
    { closed: false, nodes: [...nodes.slice(0, index), before] },
    { closed: false, nodes: [after, ...nodes.slice(index + 1)] },
  ];
}

/** Where a sub-path first crosses the seam, by bisection on the curve. */
function firstCrossing(sp: SubPath, s: Seam): { seg: number; t: number } | null {
  const n = segmentCount(sp);
  const eps = 1e-6;
  for (let seg = 0; seg < n; seg++) {
    const d0 = across(sp.nodes[seg].p, s) - s.v;
    const d1 = across(sp.nodes[(seg + 1) % sp.nodes.length].p, s) - s.v;
    if (!((d0 < -eps && d1 > eps) || (d0 > eps && d1 < -eps))) continue;
    let lo = 0;
    let hi = 1;
    for (let k = 0; k < 40; k++) {
      const m = (lo + hi) / 2;
      if (across(segmentPoint(sp, seg, m), s) - s.v < 0 === d0 < 0) lo = m;
      else hi = m;
    }
    return { seg, t: (lo + hi) / 2 };
  }
  return null;
}

/**
 * Sub-path `sp` cut at every crossing of the seam: the pieces, each of them
 * wholly on one side of the seam. A closed path opened by the first cut is cut
 * again at its next crossing, so a ring becomes two arcs.
 */
function splitAtSeam(sp: SubPath, s: Seam, depth = 0): SubPath[] {
  const hit = depth < 24 ? firstCrossing(sp, s) : null;
  if (!hit) return [sp];
  const parts = splitSubPath(sp, hit.seg, hit.t);
  // a closed path is only opened by its first cut: cut the open path again at
  // its next crossing, so a ring becomes two arcs
  if (parts.length < 2) return sp.closed ? splitAtSeam(parts[0], s, depth + 1) : [sp];
  return parts.flatMap((p) => splitAtSeam(p, s, depth + 1));
}

/** The middle of a piece's nodes: which side of the seam the piece lies on. */
function middleOf(sp: SubPath): Vec2 {
  const n = sp.nodes;
  const sum = n.reduce<Vec2>((a, x) => [a[0] + x.p[0], a[1] + x.p[1]], [0, 0]);
  return [sum[0] / n.length, sum[1] / n.length];
}

/**
 * Shape `o` cut at the seam: the parts on each side become pieces of their own.
 * Both rails of a satin column are cut at the matching place, and each piece
 * keeps one rail's part with the other rail's part on the same side, so it is
 * still a column; the rungs and guides go with the side they lie on. Null when
 * the shape does not cross the seam, or when its rails cross it a different
 * number of times.
 */
function cutObjectAtSeam(o: DesignObject, s: Seam): DesignObject[] | null {
  const side = (sp: SubPath) => sideOf(middleOf(sp), s);
  const letter = (k: number) => String.fromCharCode(97 + k);
  const satin = o.stitch.type === "satin" ? o.stitch : null;
  const ri = satin ? satinRailIndices(o.paths) : null;
  if (satin && ri) {
    const rails = [splitAtSeam(o.paths[ri[0]], s), splitAtSeam(o.paths[ri[1]], s)];
    if (rails[0].length < 2 || rails[0].length !== rails[1].length) return null;
    const others = o.paths.filter((_, i) => i !== ri[0] && i !== ri[1]);
    const guides = satin.guides ?? [];
    // each piece of one rail pairs with the piece of the other rail beside it
    const used = new Set<number>();
    const pairs: [SubPath, SubPath][] = [];
    for (const a of rails[0]) {
      const ca = middleOf(a);
      const ka = sideOf(ca, s);
      let pick = -1;
      let near = Infinity;
      rails[1].forEach((b, i) => {
        if (used.has(i)) return;
        const cb = middleOf(b);
        if (sideOf(cb, s) !== ka) return;
        const d = Math.hypot(cb[0] - ca[0], cb[1] - ca[1]);
        if (d < near) [pick, near] = [i, d];
      });
      if (pick < 0) return null;
      used.add(pick);
      pairs.push([a, rails[1][pick]]);
    }
    const pieces = pairs.map(([a, b], k) => {
      const ka = sideOf(middleOf(a), s);
      return {
        ...o,
        id: uid(),
        name: `${baseName(o.name)} ${letter(k)}`,
        paths: [a, b, ...others.filter((r) => side(r) === ka)],
        stitch: { ...satin, guides: guides.filter((g) => sideOf([(g[0][0] + g[1][0]) / 2, (g[0][1] + g[1][1]) / 2], s) === ka) },
      };
    });
    return keepPins(o, pieces);
  }
  // a running line, a manual line or a one-rail satin: every path cut at the seam
  const parts = o.paths.flatMap((sp) => splitAtSeam(sp, s));
  if (parts.length === o.paths.length) return null;
  const halves = [0, 1].map((k) => parts.filter((p) => side(p) === k));
  if (!halves[0].length || !halves[1].length) return null;
  return keepPins(
    o,
    halves.map((paths, k) => ({ ...o, id: uid(), name: `${baseName(o.name)} ${letter(k)}`, paths })),
  );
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

  // satins and lines are cut at the seams too, so no piece sews across the gap
  const cutShapes = new Set<string>();
  for (const [a, c] of seams) {
    const vertical = a[0] === c[0];
    const s: Seam = { vertical, v: vertical ? a[0] : a[1] };
    for (const o0 of out.objects) {
      if (!o0.visible || o0.locked || o0.stitch.type === "fill") continue;
      const bb = objectBounds(o0);
      if (!bb || !crossesSeam(bb, a, c)) continue;
      // a seam earlier in the loop may have cut it already
      if (!out.objects.some((x) => x.id === o0.id)) continue;
      const o = o0.clone ? unlinkClone(o0, out) : o0;
      const parts = cutObjectAtSeam(o, s);
      if (!parts) continue;
      out = { ...out, objects: out.objects.flatMap((x) => (x.id === o.id ? parts : [x])) };
      cutShapes.add(o.id);
    }
  }

  // a fill that no longer exists whole was divided (a gradient counts once)
  const alive = new Set(out.objects.map((x) => x.id));
  const dividedSets = new Set<string>();
  for (const x of doc.objects) if (x.stitch.type === "fill" && !alive.has(x.id)) dividedSets.add(layerSetOf(x) ?? x.id);
  const cut = dividedSets.size + cutShapes.size;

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

  // three crosses on each cut side, on the cut line: the direction, the
  // alignment and the start of the next section. The start crosses are sewn
  // first, so the needle starts on one of them; the other two are for alignment
  // and are sewn last, on top of the design. The section on the other side of
  // the cut has crosses at the same points, so the pieces line up when they are
  // put back together.
  let crosshairs = 0;
  for (let k = 0; k < buckets.length; k++) {
    const list = buckets[k];
    if (!list.length || !o.crosshairs) continue;
    const col = k % cols;
    const row = Math.floor(k / cols);
    const thread = list[0].thread || doc.threads[0]?.id;
    if (!thread) continue;
    const x0 = b.x + col * (cellW + gap);
    const y0 = b.y + row * (cellH + gap);
    const crosses = sectionCrosshairs(col, row, x0, y0, cellW, cellH, cols, rows);
    // the start crosses open the section: the needle starts on the first one's
    // centre, the point the last cross of the section before it was sewn on
    const starts = crosses.filter((c) => c.name === SECTION_CROSSHAIR);
    list.unshift(...starts.map((c) => crosshair(c.p, thread, c.name, true)));
    // the rest are for alignment, sewn last so they lie on top of the design
    for (const c of crosses) if (c.name !== SECTION_CROSSHAIR) list.push(crosshair(c.p, thread, c.name));
    crosshairs += crosses.length;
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
    const isCrosshair = (x: DesignObject) => CROSSHAIR_NAMES.includes(x.name);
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
  return { doc: result, sections, cut, whole, gap, crosshairs };
}
