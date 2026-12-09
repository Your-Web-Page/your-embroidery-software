// DST workshop operations. DST has no object model: these functions edit the
// exact logical records that a machine file holds, then the Rust writer packs
// them back into 3-byte ternary records. Positions are absolute millimetres,
// y down, and every command keeps the needle at the position it had when the
// command was issued.

import { FLAG, type DstInspection, type DstPattern, type DstStitch, type Thread } from "../types";

export const DST_MAX_MOVE = 12.1;
export const DST_COMMANDS = FLAG.COMMANDS;
/** Records that move the needle (a penetration or a jump). */
export const moves = (s: DstStitch) => (s.flags & DST_COMMANDS) === 0 || !!(s.flags & FLAG.JUMP);
export const isPenetration = (s: DstStitch) => (s.flags & DST_COMMANDS) === 0;
export const isJump = (s: DstStitch) => !!(s.flags & FLAG.JUMP);
export const isTrim = (s: DstStitch) => !!(s.flags & FLAG.TRIM);
export const isColorChange = (s: DstStitch) => !!(s.flags & FLAG.COLOR_CHANGE);
export const isStop = (s: DstStitch) => !!(s.flags & FLAG.STOP);
export const isEnd = (s: DstStitch) => !!(s.flags & FLAG.END);

export interface DstBounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface DstStats {
  stitches: number;
  jumps: number;
  trims: number;
  colorChanges: number;
  stops: number;
  records: number;
  width: number;
  height: number;
  seconds: number;
  threads: number;
}

export interface DstBlock {
  index: number;
  thread: Thread;
  needle: number | null;
  stitches: number;
  trims: number;
  stops: number;
}

export interface DstCheck {
  id: string;
  level: "ok" | "warn" | "error";
  title: string;
  detail: string;
}

const DEFAULT_COLOURS = ["#1f77b4", "#d62728", "#2ca02c", "#ff7f0e", "#9467bd", "#8c564b", "#e377c2", "#7f7f7f", "#bcbd22", "#17becf", "#000000", "#ffd700"];

export const clonePattern = (p: DstPattern): DstPattern => ({
  name: p.name,
  stitches: p.stitches.map((s) => ({ ...s })),
  threads: p.threads.map((t) => ({ ...t })),
});

export const lastPosition = (p: DstPattern): { x: number; y: number } => {
  const s = p.stitches[p.stitches.length - 1];
  return s ? { x: s.x, y: s.y } : { x: 0, y: 0 };
};

/** Keep the first end record (DST defines it as the end) and make sure there is one. */
export function normalizeEnd(p: DstPattern): DstPattern {
  const out = clonePattern(p);
  const at = out.stitches.findIndex(isEnd);
  if (at >= 0) {
    out.stitches = out.stitches.slice(0, at + 1);
  } else {
    const last = lastPosition(out);
    out.stitches.push({ x: last.x, y: last.y, flags: FLAG.END });
  }
  return out;
}

export function bounds(p: Pick<DstPattern, "stitches">, onlyPenetrations = true): DstBounds | null {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const s of p.stitches) {
    if (onlyPenetrations ? !isPenetration(s) : !moves(s)) continue;
    x0 = Math.min(x0, s.x);
    y0 = Math.min(y0, s.y);
    x1 = Math.max(x1, s.x);
    y1 = Math.max(y1, s.y);
  }
  return x0 === Infinity ? null : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** A tiny, evenly spaced lock stitch at one position. */
const tiePair = (at: { x: number; y: number }, length: number): DstStitch[] => [
  { x: at.x + length, y: at.y, flags: 0 },
  { x: at.x, y: at.y, flags: 0 },
];

/** Tie in and off at every run of penetrations, including around trims and colour changes. */
export function addTieStitches(p: DstPattern, length = 0.6): { pattern: DstPattern; added: number } {
  const out = clonePattern(p);
  const records: DstStitch[] = [];
  let added = 0;
  for (let i = 0; i < out.stitches.length;) {
    const s = out.stitches[i];
    if (!isPenetration(s)) {
      records.push(s);
      i++;
      continue;
    }
    let j = i;
    while (j < out.stitches.length && isPenetration(out.stitches[j])) j++;
    const run = out.stitches.slice(i, j);
    if (run.length) {
      records.push(...tiePair(run[0], length));
      records.push(...run);
      records.push(...tiePair(run[run.length - 1], length));
      added += 4;
    }
    i = j;
  }
  out.stitches = records;
  return { pattern: normalizeEnd(out), added };
}

/** Delete records `start..end` (end exclusive), keeping a valid end record. */
export function removeRange(p: DstPattern, start: number, end: number): DstPattern {
  const out = clonePattern(p);
  const a = Math.max(0, Math.min(out.stitches.length, Math.trunc(start)));
  const b = Math.max(a, Math.min(out.stitches.length, Math.trunc(end)));
  out.stitches.splice(a, b - a);
  return normalizeEnd(out);
}

/** Insert a trim command at `at` (the needle stays where it was). */
export function insertTrim(p: DstPattern, at: number): DstPattern {
  const out = clonePattern(p);
  const end = out.stitches.findIndex(isEnd);
  const i = Math.max(0, Math.min(end >= 0 ? end : out.stitches.length, Math.trunc(at)));
  if (i > 0 && isTrim(out.stitches[i - 1])) return out;
  const prev = i > 0 ? out.stitches[i - 1] : { x: 0, y: 0 };
  out.stitches.splice(i, 0, { x: prev.x, y: prev.y, flags: FLAG.TRIM });
  return normalizeEnd(out);
}

/** Split into [before, after], each with its own end record. The third value is
 * the whole-file colour-block index the second part starts on. */
export function splitAt(p: DstPattern, at: number): [DstPattern, DstPattern, number] {
  const out = clonePattern(p);
  const i = Math.max(1, Math.min(out.stitches.length - 1, Math.trunc(at)));
  // A part gets its own local thread list: the second part's first block is
  // not the whole design's first colour.
  let block = 0;
  let stitched = false;
  for (let k = 0; k < i; k++) {
    if (isPenetration(out.stitches[k])) stitched = true;
    else if (isColorChange(out.stitches[k]) && stitched) block++;
  }
  let leadingChanges = 0;
  for (let k = i; k < out.stitches.length && !isPenetration(out.stitches[k]); k++) {
    if (isColorChange(out.stitches[k])) leadingChanges++;
  }
  const bBlock = block + leadingChanges;
  const a = normalizeEnd({ ...out, stitches: out.stitches.slice(0, i), threads: out.threads.slice(0, block + 1) });
  const b = normalizeEnd({ ...out, stitches: out.stitches.slice(i), threads: out.threads.slice(bBlock) });
  return [a, b, bBlock];
}

/** Append `b` to `a`, with every point of b moved by (dx, dy). */
export function mergePatterns(a: DstPattern, b: DstPattern, dx = 0, dy = 0): DstPattern {
  const out = clonePattern(a);
  const end = out.stitches.findIndex(isEnd);
  if (end >= 0) out.stitches = out.stitches.slice(0, end);
  const at = lastPosition(out);
  if (out.stitches.length && !isTrim(out.stitches[out.stitches.length - 1])) {
    out.stitches.push({ x: at.x, y: at.y, flags: FLAG.TRIM });
  }
  const aStitches = out.stitches.filter(isPenetration).length;
  out.threads = aStitches ? [...a.threads, ...b.threads] : [...b.threads];
  const firstB = b.stitches.findIndex(isPenetration);
  const bSelectsNeedle = firstB >= 0 && b.stitches.slice(0, firstB).some(isColorChange);
  const lastA = a.threads[a.threads.length - 1];
  const firstBThread = b.threads[0];
  const differentThread = !!lastA && !!firstBThread && (lastA.id !== firstBThread.id || lastA.color !== firstBThread.color);
  for (let i = 0; i < b.stitches.length; i++) {
    const s = b.stitches[i];
    if (isEnd(s)) continue;
    if (i === firstB && aStitches && !bSelectsNeedle && differentThread) {
      out.stitches.push({ x: s.x + dx, y: s.y + dy, flags: FLAG.COLOR_CHANGE });
    }
    out.stitches.push({ x: s.x + dx, y: s.y + dy, flags: s.flags });
  }
  return normalizeEnd(out);
}

export function movePattern(p: DstPattern, dx: number, dy: number): DstPattern {
  const out = clonePattern(p);
  for (const s of out.stitches) {
    s.x += dx;
    s.y += dy;
  }
  return out;
}

/** Rotate around the design's box centre; positive degrees turn clockwise on screen. */
export function rotatePattern(p: DstPattern, degrees: number): DstPattern {
  const b = bounds(p);
  if (!b) return clonePattern(p);
  const [cx, cy] = [b.x + b.w / 2, b.y + b.h / 2];
  const r = (degrees * Math.PI) / 180;
  const [c, s] = [Math.cos(r), Math.sin(r)];
  return movePattern(
    {
      ...clonePattern(p),
      stitches: p.stitches.map((q) => ({
        ...q,
        x: cx + (q.x - cx) * c - (q.y - cy) * s,
        y: cy + (q.x - cx) * s + (q.y - cy) * c,
      })),
    },
    0,
    0,
  );
}

export function mirrorPattern(p: DstPattern, axis: "horizontal" | "vertical"): DstPattern {
  const b = bounds(p);
  if (!b) return clonePattern(p);
  const out = clonePattern(p);
  const c = axis === "horizontal" ? b.x + b.w / 2 : b.y + b.h / 2;
  for (const s of out.stitches) {
    if (axis === "horizontal") s.x = 2 * c - s.x;
    else s.y = 2 * c - s.y;
  }
  return out;
}

/** Move the design's box centre to (0, 0), the usual DST origin. */
export function recenterPattern(p: DstPattern, at = { x: 0, y: 0 }): DstPattern {
  const b = bounds(p);
  if (!b) return clonePattern(p);
  return movePattern(p, at.x - (b.x + b.w / 2), at.y - (b.y + b.h / 2));
}

/** A trim, a jump back to the origin, and the end record there. */
export function returnToStart(p: DstPattern): DstPattern {
  const out = clonePattern(p);
  const at = lastPosition(out);
  const end = out.stitches.findIndex(isEnd);
  if (end >= 0) out.stitches = out.stitches.slice(0, end);
  if (out.stitches.length) out.stitches.push({ x: at.x, y: at.y, flags: FLAG.TRIM });
  out.stitches.push({ x: 0, y: 0, flags: FLAG.JUMP }, { x: 0, y: 0, flags: FLAG.END });
  return out;
}

/** Turn jumps into penetrations, or penetrations into jumps. Commands stay commands. */
export function convertMoves(p: DstPattern, start: number, end: number, to: "stitch" | "jump"): { pattern: DstPattern; changed: number } {
  const out = clonePattern(p);
  const a = Math.max(0, Math.min(out.stitches.length, Math.trunc(start)));
  const b = Math.max(a, Math.min(out.stitches.length, Math.trunc(end)));
  let changed = 0;
  for (let i = a; i < b; i++) {
    const s = out.stitches[i];
    if (to === "stitch" && isJump(s)) {
      s.flags &= ~DST_COMMANDS;
      changed++;
    } else if (to === "jump" && isPenetration(s)) {
      s.flags = (s.flags & ~DST_COMMANDS) | FLAG.JUMP;
      changed++;
    }
  }
  return { pattern: out, changed };
}

/** The kind of one logical DST record. */
export type DstRecordKind = "stitch" | "jump" | "trim" | "colour" | "stop" | "end";

export function recordKind(s: DstStitch): DstRecordKind {
  if (isEnd(s)) return "end";
  if (isColorChange(s)) return "colour";
  if (isStop(s)) return "stop";
  if (isTrim(s)) return "trim";
  if (isJump(s)) return "jump";
  return "stitch";
}

/** DST command bits for a record kind (penetrations have no command bits). */
export function flagsForKind(kind: DstRecordKind): number {
  switch (kind) {
    case "jump":
      return FLAG.JUMP;
    case "trim":
      return FLAG.TRIM;
    case "colour":
      return FLAG.COLOR_CHANGE;
    case "stop":
      return FLAG.STOP;
    case "end":
      return FLAG.END;
    default:
      return 0;
  }
}

/** Change one record's position or kind without touching any other record. */
export function replaceRecord(p: DstPattern, index: number, patch: { x?: number; y?: number; kind?: DstRecordKind; flags?: number }): DstPattern {
  const out = clonePattern(p);
  const i = Math.trunc(index);
  if (i < 0 || i >= out.stitches.length) return normalizeEnd(out);
  const s = out.stitches[i];
  const nextKind = patch.kind ?? recordKind(s);
  // DST commands carry no coordinate; they happen at the current needle
  // position. Only a penetration or a jump can be moved by editing x/y.
  if (nextKind === "stitch" || nextKind === "jump") {
    if (patch.x !== undefined && Number.isFinite(patch.x)) s.x = patch.x;
    if (patch.y !== undefined && Number.isFinite(patch.y)) s.y = patch.y;
  }
  if (patch.kind) s.flags = flagsForKind(patch.kind);
  else if (patch.flags !== undefined) s.flags = patch.flags;
  return normalizeEnd(out);
}

/** Insert one record at `at` (before the existing record there), never after the end record. */
export function insertRecord(p: DstPattern, at: number, record: DstStitch): DstPattern {
  const out = clonePattern(p);
  const end = out.stitches.findIndex(isEnd);
  const i = Math.max(0, Math.min(end >= 0 ? end : out.stitches.length, Math.trunc(at)));
  out.stitches.splice(i, 0, { x: record.x, y: record.y, flags: record.flags });
  return normalizeEnd(out);
}

/** Delete one record, keeping a valid end record. */
export function deleteRecord(p: DstPattern, index: number): DstPattern {
  return removeRange(p, index, index + 1);
}

/** Copy one penetration or command directly after itself; the end record is not duplicated. */
export function duplicateRecord(p: DstPattern, index: number): DstPattern {
  const s = p.stitches[Math.trunc(index)];
  if (!s || isEnd(s)) return normalizeEnd(p);
  return insertRecord(p, index + 1, { ...s });
}

/** Keep a selected record index inside a possibly shorter pattern. */
export function clampSelection(index: number, length: number): number {
  return Math.max(0, Math.min(Math.trunc(index), Math.max(0, length - 1)));
}

/** A DST always ends with an end record, so that record cannot be deleted. */
export function canDeleteRecord(p: DstPattern, index: number): boolean {
  const s = p.stitches[Math.trunc(index)];
  return !!s && !isEnd(s);
}

/** The slice of a long record list worth showing around the selected record. */
export function recordWindow(length: number, selected: number, size = 160, lead = 40): { from: number; to: number } {
  const count = Math.max(0, Math.trunc(length));
  const center = clampSelection(selected, count);
  const from = Math.min(Math.max(0, center - Math.max(0, lead)), Math.max(0, count - Math.max(1, size)));
  return { from, to: Math.min(count, from + Math.max(1, size)) };
}

/** Remove consecutive penetrations closer than `min` (mm). Commands break a run. */
export function removeMicroStitches(p: DstPattern, min: number): { pattern: DstPattern; removed: number } {
  const out = clonePattern(p);
  const limit = Math.max(0, min);
  const keep: DstStitch[] = [];
  let prev: DstStitch | null = null;
  let removed = 0;
  for (const s of out.stitches) {
    if (!isPenetration(s)) {
      keep.push(s);
      if (!isEnd(s)) prev = null;
      continue;
    }
    if (prev && Math.hypot(s.x - prev.x, s.y - prev.y) < limit) {
      removed++;
      continue;
    }
    keep.push(s);
    prev = s;
  }
  out.stitches = keep;
  return { pattern: normalizeEnd(out), removed };
}

/** Insert a trim before every jump run that travels farther than `maxJump` (mm). */
export function insertTrimsForLongJumps(p: DstPattern, maxJump: number): { pattern: DstPattern; added: number } {
  const out = clonePattern(p);
  const limit = Math.max(0.1, maxJump);
  const records: DstStitch[] = [];
  let added = 0;
  for (let i = 0; i < out.stitches.length;) {
    const s = out.stitches[i];
    if (!isJump(s)) {
      records.push(s);
      i++;
      continue;
    }
    const start = i;
    let travel = 0;
    let last = { x: i > 0 ? out.stitches[i - 1].x : 0, y: i > 0 ? out.stitches[i - 1].y : 0 };
    while (i < out.stitches.length && isJump(out.stitches[i])) {
      travel += Math.hypot(out.stitches[i].x - last.x, out.stitches[i].y - last.y);
      last = out.stitches[i];
      i++;
    }
    if (travel > limit && (start === 0 || !isTrim(records[records.length - 1]))) {
      records.push({ x: start > 0 ? out.stitches[start - 1].x : 0, y: start > 0 ? out.stitches[start - 1].y : 0, flags: FLAG.TRIM });
      added++;
    }
    records.push(...out.stitches.slice(start, i));
  }
  out.stitches = records;
  return { pattern: normalizeEnd(out), added };
}

export interface LongJump {
  index: number;
  length: number;
  trimmed: boolean;
}

/** Jump records over `maxJump`, and whether the run starts after a trim. */
export function longJumps(p: DstPattern, maxJump = 12.1): LongJump[] {
  const out: LongJump[] = [];
  let last = { x: 0, y: 0 };
  let trimmed = false;
  for (let i = 0; i < p.stitches.length; i++) {
    const s = p.stitches[i];
    if (isJump(s)) {
      const len = Math.hypot(s.x - last.x, s.y - last.y);
      if (len > maxJump) out.push({ index: i, length: len, trimmed });
    } else if (isTrim(s)) {
      trimmed = true;
    } else if (isPenetration(s)) {
      // A stitch between a trim and a long jump means the thread was sewn
      // again; that jump is not protected by the earlier trim.
      trimmed = false;
    }
    last = s;
  }
  return out;
}

/** Split penetrations longer than `maxStitch` into equal intermediate penetrations. */
export function splitLongStitches(p: DstPattern, maxStitch = DST_MAX_MOVE): { pattern: DstPattern; added: number } {
  const out = clonePattern(p);
  const records: DstStitch[] = [];
  let prev: DstStitch | null = null;
  let added = 0;
  for (const s of out.stitches) {
    if (isPenetration(s) && prev) {
      const d = Math.hypot(s.x - prev.x, s.y - prev.y);
      if (d > maxStitch) {
        const n = Math.ceil(d / Math.max(0.1, maxStitch));
        for (let k = 1; k < n; k++) {
          const t = k / n;
          records.push({ x: prev.x + (s.x - prev.x) * t, y: prev.y + (s.y - prev.y) * t, flags: 0 });
          added++;
        }
      }
    }
    records.push(s);
    if (isPenetration(s) || isJump(s)) prev = s;
    else prev = null;
  }
  out.stitches = records;
  return { pattern: out, added };
}

/** Scale around the box centre, then re-split stitches made too long. */
export function scalePattern(p: DstPattern, factor: number, maxStitch = DST_MAX_MOVE): { pattern: DstPattern; added: number } {
  const b = bounds(p);
  const f = Math.max(0.01, factor);
  if (!b) return { pattern: clonePattern(p), added: 0 };
  const [cx, cy] = [b.x + b.w / 2, b.y + b.h / 2];
  const scaled = clonePattern(p);
  for (const s of scaled.stitches) {
    s.x = cx + (s.x - cx) * f;
    s.y = cy + (s.y - cy) * f;
  }
  const split = splitLongStitches(scaled, maxStitch);
  return { pattern: split.pattern, added: split.added };
}

export interface DstStatsOptions {
  spm?: number;
  trimSeconds?: number;
  colorChangeSeconds?: number;
}

export function statsOf(p: DstPattern, opts: DstStatsOptions = {}): DstStats {
  const spm = Math.max(1, opts.spm ?? 700);
  const trims = p.stitches.filter(isTrim).length;
  const colorChanges = p.stitches.filter(isColorChange).length;
  const stops = p.stitches.filter(isStop).length;
  const jumps = p.stitches.filter(isJump).length;
  const stitches = p.stitches.filter(isPenetration).length;
  const b = bounds(p);
  const seconds =
    (stitches / spm) * 60 + jumps * 0.05 + trims * (opts.trimSeconds ?? 6) + colorChanges * (opts.colorChangeSeconds ?? 12) + stops * (opts.trimSeconds ?? 6);
  return {
    stitches,
    jumps,
    trims,
    colorChanges,
    stops,
    records: p.stitches.length,
    width: b?.w ?? 0,
    height: b?.h ?? 0,
    seconds,
    threads: p.threads.length,
  };
}

const fallbackThread = (i: number): Thread => ({
  id: `dst-block-${i + 1}`,
  name: `Colour ${i + 1}`,
  color: DEFAULT_COLOURS[i % DEFAULT_COLOURS.length],
  brand: "",
  code: "",
});

/** Colour blocks in sewing order, with the thread each block uses. */
export function blocksOf(p: DstPattern): DstBlock[] {
  const out: DstBlock[] = [{ index: 0, thread: p.threads[0] ?? fallbackThread(0), needle: null, stitches: 0, trims: 0, stops: 0 }];
  for (let i = 0; i < p.stitches.length; i++) {
    const s = p.stitches[i];
    if (isColorChange(s)) {
      // A colour change before the first stitch is the machine's needle
      // selection, and one after the last stitch starts no block. Neither
      // should add an empty row or shift the thread/needle assignment.
      const moreStitches = p.stitches.slice(i + 1).some(isPenetration);
      const current = out[out.length - 1];
      if (!moreStitches || (current.stitches === 0 && out.length === 1)) continue;
      const index = out.length;
      out.push({ index, thread: p.threads[index] ?? fallbackThread(index), needle: null, stitches: 0, trims: 0, stops: 0 });
      continue;
    }
    const block = out[out.length - 1];
    if (isTrim(s)) block.trims++;
    else if (isStop(s)) block.stops++;
    else if (isPenetration(s)) block.stitches++;
  }
  return out;
}

/** Default needle numbers for a multi-needle head (1-based, cycling through loaded needles). */
export function defaultNeedles(count: number, needles = 1): number[] {
  const n = Math.max(1, Math.trunc(needles));
  return Array.from({ length: Math.max(0, count) }, (_, i) => (i % n) + 1);
}

/** Attach needle assignments to the colour-block list (missing: keep null). */
export function withNeedles(blocks: DstBlock[], needles: readonly number[] | undefined): DstBlock[] {
  return blocks.map((b) => ({ ...b, needle: Number.isInteger(needles?.[b.index]) && (needles?.[b.index] ?? 0) > 0 ? needles![b.index] : null }));
}

/** The thread/needle manifest saved next to a DST (DST itself stores no colours). */
export interface DstSidecar {
  format: "yes-dst-threads";
  version: 1;
  design: string;
  stitchCount: number;
  colorChanges: number;
  widthMm: number;
  heightMm: number;
  needles: (number | null)[];
  threads: {
    block: number;
    needle: number | null;
    name: string;
    color: string;
    brand: string;
    code: string;
    stitches: number;
  }[];
}

export function sidecarOf(p: DstPattern, needles: readonly number[] | undefined, design = p.name): DstSidecar {
  const blocks = withNeedles(blocksOf(p), needles);
  const s = statsOf(p);
  return {
    format: "yes-dst-threads",
    version: 1,
    design: design || p.name || "Untitled",
    stitchCount: s.stitches,
    colorChanges: s.colorChanges,
    widthMm: +s.width.toFixed(2),
    heightMm: +s.height.toFixed(2),
    needles: blocks.map((b) => b.needle),
    threads: blocks.map((b) => ({
      block: b.index + 1,
      needle: b.needle,
      name: b.thread.name,
      color: b.thread.color,
      brand: b.thread.brand,
      code: b.thread.code,
      stitches: b.stitches,
    })),
  };
}

export interface DstCheckOptions {
  hoop?: { width: number; height: number };
  maxStitch?: number;
  minStitch?: number;
  maxJump?: number;
  inspection?: DstInspection | null;
}

/** The preflight list a machine file gets before it is sent. */
export function preflight(p: DstPattern, opts: DstCheckOptions = {}): DstCheck[] {
  const s = statsOf(p);
  const b = bounds(p);
  const maxStitch = opts.maxStitch ?? DST_MAX_MOVE;
  const minStitch = opts.minStitch ?? 0.3;
  const maxJump = opts.maxJump ?? DST_MAX_MOVE;
  const checks: DstCheck[] = [];
  let longest = 0;
  let tiny = 0;
  let prev: DstStitch | null = null;
  for (const q of p.stitches) {
    if (isPenetration(q) && prev) {
      const d = Math.hypot(q.x - prev.x, q.y - prev.y);
      longest = Math.max(longest, d);
      if (d > 0 && d < minStitch) tiny++;
    }
    if (isPenetration(q)) prev = q;
    else prev = null;
  }
  if (longest > maxStitch + 1e-6) {
    checks.push({
      id: "maxStitch",
      level: "warn",
      title: "Long stitches",
      detail: `The longest stitch is ${longest.toFixed(1)} mm. DST records can move at most 12.1 mm per axis; stitches over ${maxStitch.toFixed(1)} mm can snag or loop. Split the stitches before exporting.`,
    });
  } else {
    checks.push({ id: "maxStitch", level: "ok", title: "Stitch length", detail: `The longest stitch is ${longest.toFixed(1)} mm.` });
  }
  if (tiny) {
    checks.push({
      id: "tiny",
      level: "warn",
      title: "Tiny stitches",
      detail: `${tiny} stitch${tiny === 1 ? "" : "es"} are shorter than ${minStitch} mm. They can cause thread nests and needle breaks. Remove micro-stitches or set a minimum length.`,
    });
  } else {
    checks.push({ id: "tiny", level: "ok", title: "Tiny stitches", detail: `No stitches shorter than ${minStitch} mm.` });
  }
  const long = longJumps(p, maxJump);
  const excess = s.jumps > Math.max(50, s.stitches * 0.35);
  if (long.length) {
    checks.push({
      id: "jumps",
      level: "warn",
      title: "Long jumps",
      detail: `${long.length} jump${long.length === 1 ? "" : "s"} exceed ${maxJump} mm${long.some((j) => !j.trimmed) ? ", and some have no trim before them" : ""}. Add trims or shorten the travel.`,
    });
  }
  if (excess) {
    checks.push({
      id: "jumps",
      level: "warn",
      title: "Many jumps",
      detail: `${s.jumps} jumps for ${s.stitches} stitches. Check the sewing order and add trims where the thread crosses the design.`,
    });
  }
  if (!long.length && !excess) {
    checks.push({ id: "jumps", level: "ok", title: "Jumps", detail: `${s.jumps} jumps, none longer than ${maxJump} mm.` });
  }
  if (!s.stitches) {
    checks.push({ id: "stitches", level: "error", title: "No stitches", detail: "The file contains no needle penetrations." });
  } else {
    checks.push({
      id: "stitches",
      level: "ok",
      title: "Stitch count",
      detail: `${s.stitches.toLocaleString()} stitches in ${s.records.toLocaleString()} records.`,
    });
  }
  if (opts.hoop && b) {
    if (b.w > opts.hoop.width + 0.5 || b.h > opts.hoop.height + 0.5) {
      checks.push({
        id: "hoop",
        level: "error",
        title: "Outside the hoop",
        detail: `${b.w.toFixed(1)} × ${b.h.toFixed(1)} mm does not fit the ${opts.hoop.width} × ${opts.hoop.height} mm hoop.`,
      });
    } else {
      checks.push({
        id: "hoop",
        level: "ok",
        title: "Hoop size",
        detail: `${b.w.toFixed(1)} × ${b.h.toFixed(1)} mm fits the ${opts.hoop.width} × ${opts.hoop.height} mm hoop.`,
      });
    }
  }
  if (opts.inspection) {
    for (const w of opts.inspection.warnings) {
      checks.push({ id: `header:${w}`, level: "warn", title: "Header/record mismatch", detail: w });
    }
    if (!opts.inspection.hasEnd)
      checks.push({
        id: "end",
        level: "error",
        title: "Missing end record",
        detail: "The file has no 0xF3 end record; the machine may keep reading padding as stitches.",
      });
    else checks.push({ id: "end", level: "ok", title: "End record", detail: "The DST end record is present." });
  }
  return checks;
}

export interface DstDiff {
  same: boolean;
  /** The comparison used the file's raw records, not logical trim commands. */
  raw: boolean;
  first: number | null;
  aRecords: number;
  bRecords: number;
  aStitches: number;
  bStitches: number;
  aSize: string;
  bSize: string;
  displacement: number;
  records: { index: number; a: DstStitch | null; b: DstStitch | null }[];
}

/** Compare two DST patterns record by record, with a little context after the first difference. Pass raw DST records to see trim-run differences. */
export function diffPatterns(a: DstPattern, b: DstPattern, raw?: { aRecords?: DstStitch[]; bRecords?: DstStitch[] }): DstDiff {
  const sa = statsOf(a);
  const sb = statsOf(b);
  const ar = raw?.aRecords ?? a.stitches;
  const br = raw?.bRecords ?? b.stitches;
  let first: number | null = null;
  let displacement = 0;
  const n = Math.min(ar.length, br.length);
  for (let i = 0; i < n; i++) {
    const [p, q] = [ar[i], br[i]];
    const d = Math.hypot(p.x - q.x, p.y - q.y);
    if (p.flags !== q.flags || d > 1e-6) {
      displacement = Math.max(displacement, d);
      if (first == null) first = i;
    }
  }
  if (first == null && ar.length !== br.length) first = n;
  const records: DstDiff["records"] = [];
  if (first != null) {
    for (let i = first; i < Math.min(Math.max(ar.length, br.length), first + 12); i++) {
      records.push({ index: i, a: ar[i] ?? null, b: br[i] ?? null });
    }
  }
  return {
    same: first == null,
    raw: raw?.aRecords != null || raw?.bRecords != null,
    first,
    aRecords: ar.length,
    bRecords: br.length,
    aStitches: sa.stitches,
    bStitches: sb.stitches,
    aSize: `${sa.width.toFixed(1)} × ${sa.height.toFixed(1)} mm`,
    bSize: `${sb.width.toFixed(1)} × ${sb.height.toFixed(1)} mm`,
    displacement,
    records,
  };
}

/** Needle penetrations per mm² on a square grid, for the workshop heatmap. */
export function densityGrid(
  p: DstPattern,
  cell = 2,
  maxCells = 120,
): { cols: number; rows: number; cell: number; x0: number; y0: number; counts: Float32Array; max: number } {
  const b = bounds(p);
  if (!b) return { cols: 0, rows: 0, cell, x0: 0, y0: 0, counts: new Float32Array(0), max: 0 };
  // Grow the cell instead of clamping far-away penetrations into the last
  // row/column: a design wider than cell × maxCells must stay honestly spread
  // over the whole heatmap.
  const c = Math.max(0.25, cell, b.w / Math.max(1, maxCells), b.h / Math.max(1, maxCells));
  const cols = Math.max(1, Math.ceil(b.w / c));
  const rows = Math.max(1, Math.ceil(b.h / c));
  const counts = new Float32Array(cols * rows);
  for (const s of p.stitches) {
    if (!isPenetration(s)) continue;
    const x = Math.min(cols - 1, Math.max(0, Math.floor((s.x - b.x) / c)));
    const y = Math.min(rows - 1, Math.max(0, Math.floor((s.y - b.y) / c)));
    counts[y * cols + x]++;
  }
  let max = 0;
  for (const n of counts) max = Math.max(max, n);
  return { cols, rows, cell: c, x0: b.x, y0: b.y, counts, max };
}

// ---------------------------------------------------------------------------
// Studio tools (Wilcom-inspired): ranges, colour blocks, analysis and cleanup

/** The index of the end record, or the record count when a file has none. */
export function editEnd(p: DstPattern): number {
  const at = p.stitches.findIndex(isEnd);
  return at >= 0 ? at : p.stitches.length;
}

/** Clamp a half-open record range to the editable records (before the end). */
export function clampRange(p: DstPattern, from: number, to: number): { from: number; to: number } {
  const end = editEnd(p);
  const a = Math.max(0, Math.min(end, Math.trunc(from)));
  const b = Math.max(a, Math.min(end, Math.trunc(to)));
  return { from: a, to: b };
}

/** Where a selected range moves when one record is inserted at `at`.
 * Records inserted before the range shift it; records inserted inside it
 * extend its end; records inserted after it leave it alone. */
export function rangeAfterInsert(range: readonly [number, number], at: number): [number, number] {
  const [from, to] = range;
  const index = Math.trunc(at);
  if (index <= from) return [from + 1, to + 1];
  if (index < to) return [from, to + 1];
  return [from, to];
}

/** Where a selected range moves when one record is deleted at `at`. */
export function rangeAfterDelete(range: readonly [number, number], at: number): [number, number] {
  const [from, to] = range;
  const index = Math.trunc(at);
  if (index < from) return [Math.max(0, from - 1), Math.max(0, to - 1)];
  if (index < to) return [from, Math.max(from, to - 1)];
  return [from, to];
}

export interface DstRangeTransform {
  dx?: number;
  dy?: number;
  /** Clockwise degrees around the range's centre. */
  rotate?: number;
  scale?: number;
  scaleX?: number;
  scaleY?: number;
  mirror?: "horizontal" | "vertical";
}

/** Move, rotate, scale or mirror only the records in a range. */
export function transformRange(p: DstPattern, from: number, to: number, t: DstRangeTransform): DstPattern {
  const out = clonePattern(p);
  const { from: a, to: b } = clampRange(p, from, to);
  if (a >= b) return out;
  const points = out.stitches.slice(a, b).filter(moves);
  const box = bounds({ stitches: points }, false);
  if (!box) return out;
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  const sx = t.scaleX ?? t.scale ?? 1;
  const sy = t.scaleY ?? t.scale ?? 1;
  const rad = ((t.rotate ?? 0) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = t.dx ?? 0;
  const dy = t.dy ?? 0;
  for (let i = a; i < b; i++) {
    const s = out.stitches[i];
    let x = s.x - cx;
    let y = s.y - cy;
    if (t.mirror === "horizontal") x = -x;
    if (t.mirror === "vertical") y = -y;
    x *= sx;
    y *= sy;
    const rx = x * cos - y * sin;
    const ry = x * sin + y * cos;
    s.x = +(cx + rx + dx).toFixed(4);
    s.y = +(cy + ry + dy).toFixed(4);
  }
  return out;
}

/** Repeat a range in rows and columns, with a trim and jump before each copy. */
export function arrayRange(
  p: DstPattern,
  from: number,
  to: number,
  opts: { cols?: number; rows?: number; gapX?: number; gapY?: number } = {},
): { pattern: DstPattern; added: number; copies: number } {
  const out = clonePattern(p);
  const { from: a, to: b } = clampRange(p, from, to);
  // A range that reaches the end record may be repeated, but copying the END
  // command would cut the file off after the first copy. The original end
  // record stays in place and terminates the expanded pattern.
  const base = out.stitches
    .slice(a, b)
    .filter((s) => !isEnd(s))
    .map((s) => ({ ...s }));
  const points = base.filter(moves);
  const box = bounds({ stitches: points }, false);
  if (!base.length || !box) return { pattern: out, added: 0, copies: 0 };
  const cols = Math.max(1, Math.min(50, Math.trunc(opts.cols ?? 1)));
  const rows = Math.max(1, Math.min(50, Math.trunc(opts.rows ?? 1)));
  // Keep a hand-edited DST from exploding into hundreds of thousands of
  // records in one click; the studio warns before it gets here.
  if ((cols * rows - 1) * base.length > 200000) return { pattern: out, added: 0, copies: 0 };
  const gapX = opts.gapX ?? 0;
  const gapY = opts.gapY ?? 0;
  const stepX = box.w + gapX;
  const stepY = box.h + gapY;
  const first = base.find(moves) ?? base[0];
  const records: DstStitch[] = [];
  let last = lastPosition(out);
  let copies = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (r === 0 && c === 0) continue;
      const dx = c * stepX;
      const dy = r * stepY;
      records.push({ x: last.x, y: last.y, flags: FLAG.TRIM });
      records.push({ x: first.x + dx, y: first.y + dy, flags: FLAG.JUMP });
      for (const s of base) records.push({ x: +(s.x + dx).toFixed(4), y: +(s.y + dy).toFixed(4), flags: s.flags });
      last = { x: +(base[base.length - 1].x + dx).toFixed(4), y: +(base[base.length - 1].y + dy).toFixed(4) };
      copies++;
    }
  }
  out.stitches.splice(editEnd(out), 0, ...records);
  return { pattern: normalizeEnd(out), added: records.length, copies };
}

/** Reverse the sewing direction of each run of penetrations in a range. */
export function reverseRange(p: DstPattern, from: number, to: number): { pattern: DstPattern; reversed: number } {
  const out = clonePattern(p);
  const { from: a, to: b } = clampRange(p, from, to);
  let reversed = 0;
  let run: number[] = [];
  const flush = () => {
    if (run.length > 1) {
      for (let k = 0; k < Math.floor(run.length / 2); k++) {
        const i = run[k];
        const j = run[run.length - 1 - k];
        const x = out.stitches[i].x;
        const y = out.stitches[i].y;
        out.stitches[i].x = out.stitches[j].x;
        out.stitches[i].y = out.stitches[j].y;
        out.stitches[j].x = x;
        out.stitches[j].y = y;
        reversed += 2;
      }
    }
    run = [];
  };
  for (let i = a; i < b; i++) {
    if (isPenetration(out.stitches[i])) run.push(i);
    else flush();
  }
  flush();
  return { pattern: out, reversed };
}

/** Re-space each run of penetrations at an even stitch length (mm). */
export function respaceRange(
  p: DstPattern,
  from: number,
  to: number,
  spacing: number,
): { pattern: DstPattern; changed: number; before: number; after: number } {
  const { from: a, to: b } = clampRange(p, from, to);
  const step = Math.max(0.1, spacing);
  const out: DstStitch[] = [];
  let changed = 0;
  let before = 0;
  let after = 0;
  for (let i = 0; i < p.stitches.length;) {
    if (i < a || i >= b || !isPenetration(p.stitches[i])) {
      out.push({ ...p.stitches[i] });
      i++;
      continue;
    }
    const start = i;
    while (i < b && isPenetration(p.stitches[i])) i++;
    const run = p.stitches.slice(start, i);
    before += run.length;
    if (run.length < 2) {
      out.push(...run.map((s) => ({ ...s })));
      after += run.length;
      continue;
    }
    const cumulative = [0];
    for (let k = 1; k < run.length; k++) cumulative.push(cumulative[k - 1] + Math.hypot(run[k].x - run[k - 1].x, run[k].y - run[k - 1].y));
    const total = cumulative[cumulative.length - 1];
    if (total < 1e-6) {
      out.push(...run.map((s) => ({ ...s })));
      after += run.length;
      continue;
    }
    const segments = Math.min(200000, Math.max(1, Math.round(total / step)));
    let j = 0;
    for (let k = 0; k <= segments; k++) {
      const target = (total * k) / segments;
      while (j < cumulative.length - 2 && cumulative[j + 1] < target) j++;
      const seg = cumulative[j + 1] - cumulative[j];
      const t = seg > 0 ? (target - cumulative[j]) / seg : 0;
      out.push({
        x: +(run[j].x + (run[j + 1].x - run[j].x) * t).toFixed(4),
        y: +(run[j].y + (run[j + 1].y - run[j].y) * t).toFixed(4),
        flags: 0,
      });
    }
    after += segments + 1;
    changed++;
  }
  return { pattern: normalizeEnd({ ...clonePattern(p), stitches: out }), changed, before, after };
}

export type DstRangeAnchor = "left" | "centre" | "right" | "top" | "middle" | "bottom";

/** Align a range's box to the design's box: left/centre/right or top/middle/bottom. */
export function alignRange(p: DstPattern, from: number, to: number, anchor: DstRangeAnchor): DstPattern {
  const out = clonePattern(p);
  const { from: a, to: b } = clampRange(p, from, to);
  if (a >= b) return out;
  const range = bounds({ stitches: out.stitches.slice(a, b) }, false);
  const design = bounds(out);
  if (!range || !design) return out;
  let dx = 0;
  let dy = 0;
  if (anchor === "left") dx = design.x - range.x;
  else if (anchor === "centre") dx = design.x + design.w / 2 - (range.x + range.w / 2);
  else if (anchor === "right") dx = design.x + design.w - (range.x + range.w);
  else if (anchor === "top") dy = design.y - range.y;
  else if (anchor === "middle") dy = design.y + design.h / 2 - (range.y + range.h / 2);
  else dy = design.y + design.h - (range.y + range.h);
  if (!dx && !dy) return out;
  for (let i = a; i < b; i++) {
    out.stitches[i].x = +(out.stitches[i].x + dx).toFixed(4);
    out.stitches[i].y = +(out.stitches[i].y + dy).toFixed(4);
  }
  return out;
}

/** Round the moving records in a range to a millimetre grid. */
export function snapRange(p: DstPattern, from: number, to: number, grid: number): { pattern: DstPattern; snapped: number } {
  const out = clonePattern(p);
  const { from: a, to: b } = clampRange(p, from, to);
  const g = Math.max(0.01, grid);
  let snapped = 0;
  for (let i = a; i < b; i++) {
    const s = out.stitches[i];
    if (!moves(s)) continue;
    const x = +(Math.round(s.x / g) * g).toFixed(4);
    const y = +(Math.round(s.y / g) * g).toFixed(4);
    if (x !== s.x || y !== s.y) snapped++;
    s.x = x;
    s.y = y;
  }
  return { pattern: out, snapped };
}

export interface DstBlockRange {
  index: number;
  /** First record sewn by the block (colour changes are separators). */
  from: number;
  /** One past the block's last record. */
  to: number;
  stitches: number;
}

/** The record span of each colour block, in sewing order. */
export function blockRanges(p: DstPattern): DstBlockRange[] {
  const end = editEnd(p);
  const starts = [0];
  let stitches = 0;
  for (let i = 0; i < end; i++) {
    const s = p.stitches[i];
    if (isColorChange(s)) {
      const more = p.stitches.slice(i + 1, end).some(isPenetration);
      if (!more || (stitches === 0 && starts.length === 1)) continue;
      starts.push(i + 1);
      stitches = 0;
    } else if (isPenetration(s)) stitches++;
  }
  return starts.map((from, index) => {
    const to = index + 1 < starts.length ? starts[index + 1] - 1 : end;
    let count = 0;
    for (let i = from; i < to; i++) if (isPenetration(p.stitches[i])) count++;
    return { index, from, to, stitches: count };
  });
}

/** The block a record belongs to (nearest earlier block for a separator). */
export function blockAtRecord(p: DstPattern, index: number): number {
  const ranges = blockRanges(p);
  let found = 0;
  for (const r of ranges) if (r.from <= index) found = r.index;
  return found;
}

interface BlockChunk {
  records: DstStitch[];
  thread: Thread;
}

/** Split the file into moveable chunks: colour changes lead the blocks they start. */
function blockChunks(p: DstPattern): BlockChunk[] {
  const end = editEnd(p);
  const ranges = blockRanges(p);
  const cuts = ranges.map((r, i) => (i === 0 ? 0 : r.from - 1));
  return ranges.map((r, i) => {
    const stop = i + 1 < ranges.length ? cuts[i + 1] : end;
    return { records: p.stitches.slice(cuts[i], stop).map((s) => ({ ...s })), thread: p.threads[r.index] ?? fallbackThread(r.index) };
  });
}

/** Rebuild a pattern from chunks, restoring a colour change between blocks. */
function rebuildChunks(p: DstPattern, chunks: BlockChunk[]): DstPattern {
  const out = clonePattern(p);
  const records: DstStitch[] = [];
  chunks.forEach((chunk, i) => {
    const recs = chunk.records.map((s) => ({ ...s }));
    if (i > 0 && (!recs.length || !isColorChange(recs[0]))) {
      const at = recs[0] ?? records[records.length - 1] ?? { x: 0, y: 0 };
      recs.unshift({ x: at.x, y: at.y, flags: FLAG.COLOR_CHANGE });
    }
    records.push(...recs);
  });
  out.stitches = records;
  out.threads = chunks.map((c) => ({ ...c.thread }));
  return normalizeEnd(out);
}

/** Move one colour block earlier or later in the sewing order. */
export function moveBlock(p: DstPattern, index: number, delta: number): DstPattern {
  const chunks = blockChunks(p);
  const i = Math.trunc(index);
  if (i < 0 || i >= chunks.length || !delta) return clonePattern(p);
  const target = Math.max(0, Math.min(chunks.length - 1, i + Math.trunc(delta)));
  if (target === i) return clonePattern(p);
  const [moved] = chunks.splice(i, 1);
  chunks.splice(target, 0, moved);
  return rebuildChunks(p, chunks);
}

/** Merge one colour block into the previous one (its thread becomes the previous thread). */
export function mergeBlock(p: DstPattern, index: number): DstPattern {
  const chunks = blockChunks(p);
  const i = Math.trunc(index);
  if (i <= 0 || i >= chunks.length) return clonePattern(p);
  const head = chunks[i].records;
  if (head.length && isColorChange(head[0])) head.shift();
  chunks[i - 1].records.push(...head);
  chunks.splice(i, 1);
  return rebuildChunks(p, chunks);
}

/** Copy one colour block directly after itself, with a fresh colour change. */
export function duplicateBlock(p: DstPattern, index: number): DstPattern {
  const chunks = blockChunks(p);
  const i = Math.trunc(index);
  if (i < 0 || i >= chunks.length) return clonePattern(p);
  const records = chunks[i].records.map((s) => ({ ...s }));
  if (!records.length || !isColorChange(records[0])) {
    const at = records[0] ?? chunks[i - 1]?.records[chunks[i - 1].records.length - 1] ?? { x: 0, y: 0 };
    records.unshift({ x: at.x, y: at.y, flags: FLAG.COLOR_CHANGE });
  }
  chunks.splice(i + 1, 0, { records, thread: { ...chunks[i].thread } });
  return rebuildChunks(p, chunks);
}

/** Delete one colour block; the last remaining block cannot be deleted. */
export function deleteBlock(p: DstPattern, index: number): DstPattern {
  const chunks = blockChunks(p);
  const i = Math.trunc(index);
  if (chunks.length <= 1 || i < 0 || i >= chunks.length) return clonePattern(p);
  chunks.splice(i, 1);
  return rebuildChunks(p, chunks);
}

/** Sew a basting rectangle around the design, before the end record. */
export function addBastingBox(p: DstPattern, opts: { margin?: number; stitchLength?: number } = {}): { pattern: DstPattern; added: number } {
  const out = clonePattern(p);
  const b = bounds(out);
  if (!b) return { pattern: out, added: 0 };
  const margin = Math.max(0, opts.margin ?? 5);
  const step = Math.max(0.5, opts.stitchLength ?? 3);
  const x0 = b.x - margin;
  const y0 = b.y - margin;
  const x1 = b.x + b.w + margin;
  const y1 = b.y + b.h + margin;
  const corners: [number, number][] = [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
    [x0, y0],
  ];
  const points: { x: number; y: number }[] = [{ x: x0, y: y0 }];
  for (let c = 1; c < corners.length; c++) {
    const [ax, ay] = corners[c - 1];
    const [bx, by] = corners[c];
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step));
    for (let k = 1; k <= n; k++) {
      points.push({ x: +(ax + ((bx - ax) * k) / n).toFixed(4), y: +(ay + ((by - ay) * k) / n).toFixed(4) });
    }
  }
  const at = lastPosition(out);
  const first = points[0];
  const last = points[points.length - 1];
  const records: DstStitch[] = [
    { x: at.x, y: at.y, flags: FLAG.TRIM },
    { x: first.x, y: first.y, flags: FLAG.JUMP },
    ...points.map((q) => ({ x: q.x, y: q.y, flags: 0 })),
    { x: last.x, y: last.y, flags: FLAG.TRIM },
  ];
  out.stitches.splice(editEnd(out), 0, ...records);
  return { pattern: normalizeEnd(out), added: points.length };
}

/** Split long jumps into legal steps and remove redundant zero-length jumps.
 *  The optional focus keeps a selected record and range pointing at the same
 *  stitches after records are inserted or removed. */
export function cleanJumps(
  p: DstPattern,
  opts: { splitAbove?: number; removeBelow?: number } = {},
  focus?: { selected?: number; range?: [number, number] },
): { pattern: DstPattern; split: number; removed: number; selected: number; range: [number, number] } {
  const splitAbove = Math.max(0.1, opts.splitAbove ?? DST_MAX_MOVE);
  const removeBelow = Math.max(0, opts.removeBelow ?? 0);
  const source = clonePattern(p).stitches;
  const staged: { s: DstStitch; owner: number }[] = [];
  let last = source[0] ? { x: source[0].x, y: source[0].y } : { x: 0, y: 0 };
  let split = 0;
  for (let i = 0; i < source.length; i++) {
    const s = source[i];
    if (isJump(s)) {
      const d = Math.hypot(s.x - last.x, s.y - last.y);
      if (d > splitAbove + 1e-9) {
        const n = Math.ceil(d / splitAbove);
        for (let k = 1; k < n; k++) {
          staged.push({
            s: { x: +(last.x + ((s.x - last.x) * k) / n).toFixed(4), y: +(last.y + ((s.y - last.y) * k) / n).toFixed(4), flags: FLAG.JUMP },
            owner: i,
          });
          split++;
        }
      }
    }
    staged.push({ s, owner: i });
    last = s;
  }
  const kept: DstStitch[] = [];
  const firstKept: number[] = Array(source.length).fill(-1);
  let prev: DstStitch | null = null;
  let removed = 0;
  for (const item of staged) {
    const s = item.s;
    if (prev && isJump(s) && Math.hypot(s.x - prev.x, s.y - prev.y) <= removeBelow + 1e-9) {
      removed++;
      continue;
    }
    if (firstKept[item.owner] < 0) firstKept[item.owner] = kept.length;
    kept.push(s);
    prev = s;
  }
  const mapIndex = (raw: number) => {
    const at = Math.max(0, Math.min(source.length, Math.trunc(raw)));
    if (at >= source.length) return kept.length;
    if (firstKept[at] >= 0) return firstKept[at];
    for (let j = at + 1; j < source.length; j++) if (firstKept[j] >= 0) return firstKept[j];
    for (let j = at - 1; j >= 0; j--) if (firstKept[j] >= 0) return firstKept[j];
    return 0;
  };
  const pattern = normalizeEnd({ ...clonePattern(p), stitches: kept });
  const n = pattern.stitches.length;
  const selected = Math.max(0, Math.min(mapIndex(focus?.selected ?? 0), Math.max(0, n - 1)));
  const from = Math.min(mapIndex(focus?.range?.[0] ?? 0), Math.max(0, n - 1));
  const to = Math.min(Math.max(from, mapIndex(focus?.range?.[1] ?? 0)), n);
  return { pattern, split, removed, selected, range: [from, to] };
}

export interface DstStitchBin {
  from: number;
  to: number;
  count: number;
  first: number;
}

/** Stitch lengths between adjacent penetrations, binned for the studio histogram. */
export function stitchHistogram(
  p: DstPattern,
  bin = 1,
  max = DST_MAX_MOVE,
): { bins: DstStitchBin[]; count: number; mean: number; median: number; longest: number; longestAt: number } {
  const size = Math.max(0.1, bin);
  const limit = Math.max(size, max);
  const countBins = Math.max(1, Math.ceil(limit / size)) + 1;
  const bins: DstStitchBin[] = Array.from({ length: countBins }, (_, i) => ({ from: i * size, to: (i + 1) * size, count: 0, first: -1 }));
  const lengths: number[] = [];
  let prev: DstStitch | null = null;
  let longest = 0;
  let longestAt = -1;
  for (let i = 0; i < p.stitches.length; i++) {
    const s = p.stitches[i];
    if (isPenetration(s) && prev) {
      const d = Math.hypot(s.x - prev.x, s.y - prev.y);
      const b = Math.min(countBins - 1, Math.floor(d / size));
      bins[b].count++;
      if (bins[b].first < 0) bins[b].first = i;
      lengths.push(d);
      if (d > longest) {
        longest = d;
        longestAt = i;
      }
    }
    prev = isPenetration(s) ? s : null;
  }
  lengths.sort((a, b) => a - b);
  const count = lengths.length;
  const mean = count ? lengths.reduce((a, b) => a + b, 0) / count : 0;
  const median = count ? (count % 2 ? lengths[(count - 1) / 2] : (lengths[count / 2 - 1] + lengths[count / 2]) / 2) : 0;
  return { bins, count, mean, median, longest, longestAt };
}

/** Find records by number, kind, or approximate X/Y; ordered forward from `from`. */
export function searchRecords(p: DstPattern, rawQuery: string, from = 0, limit = 80): number[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];
  const ordered = (indices: number[]): number[] => {
    const unique = [...new Set(indices)].sort((a, b) => a - b);
    return [...unique.filter((i) => i >= from), ...unique.filter((i) => i < from)].slice(0, Math.max(1, limit));
  };
  const numeric = q.replace(/^#/, "");
  if (/^\d+$/.test(numeric)) {
    const i = Number(numeric);
    return i >= 0 && i < p.stitches.length ? [i] : [];
  }
  const xm = q.match(/\bx\s*[:=]\s*(-?\d+(?:\.\d+)?)/);
  const ym = q.match(/\by\s*[:=]\s*(-?\d+(?:\.\d+)?)/);
  if (xm || ym) {
    const x = xm ? Number(xm[1]) : null;
    const y = ym ? Number(ym[1]) : null;
    const tm = q.match(/\btol\s*[:=]\s*(-?\d+(?:\.\d+)?)/);
    const tol = tm ? Math.abs(Number(tm[1])) : 0.5;
    return ordered(
      p.stitches
        .map((s, i) => ({ s, i }))
        .filter(({ s }) => (x == null || Math.abs(s.x - x) <= tol) && (y == null || Math.abs(s.y - y) <= tol))
        .map(({ i }) => i),
    );
  }
  const kindQuery = q.startsWith("kind:") ? q.slice(5).trim() : q;
  const kinds: Record<string, DstRecordKind> = { stitch: "stitch", jump: "jump", trim: "trim", colour: "colour", color: "colour", stop: "stop", end: "end" };
  if (kinds[kindQuery]) return ordered(p.stitches.map((s, i) => (recordKind(s) === kinds[kindQuery] ? i : -1)).filter((i) => i >= 0));
  return ordered(
    p.stitches
      .map((s, i) => ({ s, i }))
      .filter(({ s, i }) => flagName(s.flags).toLowerCase().includes(q) || recordKind(s).includes(q) || `#${i}`.includes(q))
      .map(({ i }) => i),
  );
}

export function fmtDuration(seconds: number): string {
  const t = Math.max(0, Math.round(seconds));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  return h ? `${h} h ${String(m).padStart(2, "0")} min` : m ? `${m} min ${String(s).padStart(2, "0")} s` : `${s} s`;
}

export function flagName(f: number): string {
  if (isEnd({ x: 0, y: 0, flags: f })) return "End";
  if (isColorChange({ x: 0, y: 0, flags: f })) return "Colour change";
  if (isStop({ x: 0, y: 0, flags: f })) return "Stop";
  if (isTrim({ x: 0, y: 0, flags: f })) return "Trim";
  if (isJump({ x: 0, y: 0, flags: f })) return "Jump";
  return "Stitch";
}
