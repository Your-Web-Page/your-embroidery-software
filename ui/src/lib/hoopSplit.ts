// Dividing a design that is bigger than the hoop (multi-hoop sewing): the
// design is cut along a grid of seams. The sections then move apart by a gap,
// and each side of every seam gets two registration crosses at the ends of
// that side, set in the gap just off the design, so the next hoop can be lined
// up on the crosses the last one sewed and the alignment measured.
//
// Fills are cut at the seams (lib/cut). Satins, running lines, appliqué and
// locked objects keep their shape and go whole into the hoop their middle
// falls in — a satin cut in two would lose its rails, so those are reported
// and cut by hand with the cutter where they straddle a seam.

import type { DesignObject, StitchDocument, Vec2 } from "../types";
import { REGISTRATION_CROSS } from "./registration";
import { cutFills } from "./cut";
import { boxCentre, defaultRunning, objectBounds, transformObject, unionBoxes, uid, type Box } from "./geometry";
import { layerSetOf } from "./fillLayers";
import { pruneGroups } from "./layerRows";

/** The most seams each way (a 12 × 12 grid). */
const MAX_GRID = 12;
/** How far a cross's inner tip sits from the section's edge, mm. */
const MARK_AWAY = 5;
/** Clear space between the two crosses of a seam, mm. */
const MARK_SPACE = 5;

const clampSize = (v: number) => Math.max(1, Math.min(50, v));

/** How far a cross reaches outside the section's edge: its tip and its arm, mm. */
export const crossReach = (markSize: number) => MARK_AWAY + 2 * clampSize(markSize);

/** The smallest gap that keeps both crosses off the artwork and apart, mm. */
export const gapMinimum = (markSize: number) => 2 * crossReach(markSize) + MARK_SPACE;

/** One section's size, mm. */
export function sectionFootprint(box: Box, cols: number, rows: number): { w: number; h: number } {
  return { w: box.w / cols, h: box.h / rows };
}

export interface HoopSplitOptions {
  /** Sections across and down. */
  cols: number;
  rows: number;
  /** Stitch two registration crosses on each side of every seam. */
  marks: boolean;
  /** The cross's arm length, mm (the whole cross is twice this). */
  markSize: number;
  /** The gap left between two sections, mm. */
  gap?: number;
}

export const DEFAULT_HOOP_GAP = 35;
export const DEFAULT_HOOP_SPLIT: HoopSplitOptions = { cols: 2, rows: 2, marks: true, markSize: 5, gap: DEFAULT_HOOP_GAP };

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
  /** Registration crosses stitched. */
  marks: number;
  /** The gap left between two sections, mm. */
  gap: number;
}

const clampInt = (v: number) => Math.max(1, Math.min(MAX_GRID, Math.round(Number.isFinite(v) ? v : 1)));

/**
 * How many sections a design needs to fit a hoop. `margin` is the room each
 * section needs on each side outside its art, for its registration crosses, so
 * a section and its crosses still fit the hoop.
 */
export function gridFor(b: Box, hoop: { width: number; height: number }, margin = 0): { cols: number; rows: number } {
  const fit = (size: number, across: number) => {
    const room = across - 2 * Math.max(0, margin);
    return room > 0 ? clampInt(Math.ceil(size / room - 1e-6)) : 1;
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
  return doc.objects.filter((x) => x.visible && (x.locked || x.stitch.type !== "fill") && crossesAnySeam(x, xs, ys)).length;
}

/** "Hoop 3 · top right": where a section sits in the design. */
export function sectionName(col: number, row: number, cols: number, rows: number): string {
  const across = cols > 3 ? `column ${col + 1}` : cols === 1 ? "" : col === 0 ? "left" : col === cols - 1 ? "right" : "centre";
  const down = rows > 3 ? `row ${row + 1}` : rows === 1 ? "" : row === 0 ? "top" : row === rows - 1 ? "bottom" : "middle";
  const where = [down, across].filter(Boolean).join(" ");
  return where ? `Hoop ${row * cols + col + 1} · ${where}` : `Hoop ${row * cols + col + 1}`;
}

/** A small cross: two straight running lines, sewn first in its hoop. */
function registrationCross(p: Vec2, size: number, thread: string): DesignObject {
  return {
    id: uid(),
    name: REGISTRATION_CROSS,
    thread,
    visible: true,
    locked: false,
    paths: [
      { closed: false, nodes: [{ p: [p[0] - size, p[1]] }, { p: [p[0] + size, p[1]] }] },
      { closed: false, nodes: [{ p: [p[0], p[1] - size] }, { p: [p[0], p[1] + size] }] },
    ],
    stitch: { type: "running", ...defaultRunning() },
    trimAfter: false,
    stopAfter: false,
  };
}

/** Does the seam a→c (axis-aligned) cross the object's box? */
function crossesSeam(o: DesignObject, a: Vec2, c: Vec2): boolean {
  const b = objectBounds(o);
  if (!b) return false;
  return a[0] === c[0] ? b.x < a[0] - 1e-6 && b.x + b.w > a[0] + 1e-6 : b.y < a[1] - 1e-6 && b.y + b.h > a[1] + 1e-6;
}

/** Does the object cross any of the grid's seam lines? */
const crossesAnySeam = (o: DesignObject, xs: number[], ys: number[]) =>
  xs.some((s) => crossesSeam(o, [s, 0], [s, 0])) || ys.some((s) => crossesSeam(o, [0, s], [0, s]));

/** The cut piece's name without the " a"/" b" halves piled up by each seam. */
const baseName = (name: string) => name.replace(/( [ab])+$/, "");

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
    const targets = out.objects.filter((x) => x.visible && !x.locked && x.stitch.type === "fill" && crossesSeam(x, a, c));
    if (!targets.length) continue;
    out = cutFills(out, targets, a, c).doc;
  }

  // a fill that no longer exists whole was divided (a gradient counts once)
  const alive = new Set(out.objects.map((x) => x.id));
  const dividedSets = new Set<string>();
  for (const x of doc.objects) if (x.stitch.type === "fill" && !alive.has(x.id)) dividedSets.add(layerSetOf(x) ?? x.id);
  const cut = dividedSets.size;

  // what still crosses a seam: shapes that were not cut
  const whole = out.objects.filter((x) => x.visible && crossesAnySeam(x, xs, ys)).length;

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
  const size = clampSize(o.markSize);
  const wanted = Math.max(0, Math.min(400, o.gap ?? DEFAULT_HOOP_GAP));
  // the gap holds both crosses with a clear space between them and off the art
  const gap = o.marks ? Math.max(wanted, gapMinimum(size)) : wanted;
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

  // a cross on each side of every seam, in the gap between the moved sections
  // and this far from each section's edge; its arm reaches back toward the art
  const inset = MARK_AWAY + size;
  let marks = 0;
  if (o.marks) {
    // two crosses at the seam's ends — the section's top and bottom, or left and
    // right — when both fit; a short seam gets one in the middle
    const along = (span: number) => (span >= 4 * size + MARK_SPACE ? [size, span - size] : [span / 2]);
    const add = (k: number, at: Vec2) => {
      const list = buckets[k];
      if (!list.length) return;
      const thread = list[0].thread || doc.threads[0]?.id;
      if (!thread) return;
      list.unshift(registrationCross(at, size, thread));
      marks++;
    };
    // a seam runs down the design: one cross on its left side, one on its right
    for (let i = 0; i < xs.length; i++) {
      const seam = xs[i] + i * gap;
      for (let j = 0; j < rows; j++) {
        const top = b.y + j * (cellH + gap);
        for (const off of along(cellH)) {
          add(j * cols + i, [seam + inset, top + off]);
          add(j * cols + i + 1, [seam + gap - inset, top + off]);
        }
      }
    }
    // a seam runs across the design: one cross near each end
    for (let j = 0; j < ys.length; j++) {
      const seam = ys[j] + j * gap;
      for (let i = 0; i < cols; i++) {
        const left = b.x + i * (cellW + gap);
        for (const off of along(cellW)) {
          add(j * cols + i, [left + off, seam + inset]);
          add((j + 1) * cols + i, [left + off, seam + gap - inset]);
        }
      }
    }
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
    for (const x of list) {
      const nm = before.has(x.id) ? x.name : baseName(x.name);
      // a hoop holding one object has no group of its own (a group of one dissolves), so the hoop is in its name
      let y: DesignObject = { ...x, name: list.length > 1 ? nm : `${nm} · hoop ${k + 1}` };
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
  return { doc: result, sections, cut, whole, marks, gap };
}
