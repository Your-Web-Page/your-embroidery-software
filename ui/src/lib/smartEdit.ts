// Smart edits on a finished design: lower the stitch count of dense fills and
// satins, enlarge tiny objects that would not sew cleanly, and compensate a
// design for the curved surface of a cap. The functions are pure: the dialog
// plans them, shows the result, and commits the chosen document as one undo step.

import type { DesignObject, PathNode, StitchDocument, StitchParams, SubPath, Vec2 } from "../types";
import { byHand } from "./fabricPresets";
import { objectBounds, scaleAbout, transformObject, unionBoxes, type Box } from "./geometry";

const round3 = (n: number) => Math.round(n * 1000) / 1000;
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const same = (a: number, b: number) => Math.abs(a - b) < 1e-6;

export interface ReductionOptions {
  /** How much sparser the rows and columns become, 5–40 %. */
  percent: number;
  /** Also thin/remove extra underlay passes where the object allows it. */
  includeUnderlay: boolean;
}

export interface ReductionReasons {
  locked: number;
  hidden: number;
  lettering: number;
  unsupported: number;
  unchanged: number;
}

export interface ReductionResult {
  doc: StitchDocument;
  /** Objects whose settings actually changed. */
  changed: number;
  /** Objects the scope named (whether or not they could be reduced). */
  candidates: number;
  /** Objects left as they were, with the reason counted in `reasons`. */
  skipped: number;
  reasons: ReductionReasons;
}

type Fill = Extract<StitchParams, { type: "fill" }>;
type Satin = Extract<StitchParams, { type: "satin" }>;
type Applique = Extract<StitchParams, { type: "applique" }>;

/** A fill's new settings at this reduction. Returns the keys that changed. */
function reduceFill(st: Fill, percent: number, underlay: boolean): { stitch: Fill; keys: string[] } {
  const f = 1 + percent / 100;
  const next: Fill = { ...st };
  const keys: string[] = [];
  const set = <K extends keyof Fill>(key: K, value: Fill[K], max = Infinity, min = 0) => {
    const old = next[key];
    if (typeof old !== "number" || typeof value !== "number") return;
    const v = clamp(value, min, max);
    if (same(old, v)) return;
    next[key] = v as Fill[K];
    keys.push(String(key));
  };

  // The rows (and the second density of a gradient) get further apart. A
  // longer stitch also drops a few more needle points without opening gaps.
  set("rowSpacing", st.rowSpacing * f, 3.5, 0.12);
  if (st.endRowSpacing > 0) set("endRowSpacing", st.endRowSpacing * f, 3.5, 0.12);
  // 0 means "no limit" (the engine's default): keep that sentinel as it is.
  if (st.maxStitchLength > 0) set("maxStitchLength", st.maxStitchLength * (1 + percent / 250), 10, 0.5);
  // Cross stitch density is its cell size, and a meander's is its scale.
  if (st.method === "cross" && st.crossSize != null) set("crossSize", st.crossSize * f, 8, 0.4);
  if (st.method === "cross" && st.crossSizeY != null) set("crossSizeY", st.crossSizeY * f, 8, 0.4);
  if (st.method === "meander" && st.meanderScale != null) set("meanderScale", st.meanderScale * f, 12, 0.5);

  if (underlay && st.underlay) {
    // Extra underlay passes are the first thing a dense design can lose; the
    // base underlay stays so the top stitching has something to sit on.
    if (st.underlayEdge) {
      next.underlayEdge = false;
      keys.push("underlayEdge");
    }
    if (st.underlayCross) {
      next.underlayCross = false;
      keys.push("underlayCross");
    }
    if (st.underlayAngles && st.underlayAngles.length > 1) {
      next.underlayAngles = st.underlayAngles.slice(0, 1);
      keys.push("underlayAngles");
    }
    // Automatic underlay chooses its own spacing; leave it automatic.
    if (!st.underlayAuto) {
      set("underlaySpacing", st.underlaySpacing * f, 5, 0.2);
      if (st.underlayStitchLength != null && st.underlayStitchLength > 0) set("underlayStitchLength", st.underlayStitchLength * (1 + percent / 300), 10, 0.5);
    }
  }
  return { stitch: next, keys };
}

function reduceSatin(st: Satin, percent: number, underlay: boolean): { stitch: Satin; keys: string[] } {
  const f = 1 + percent / 100;
  const next: Satin = { ...st };
  const keys: string[] = [];
  const setNum = (key: keyof Satin, value: number, max = Infinity, min = 0) => {
    const old = next[key];
    if (typeof old !== "number") return;
    const v = clamp(value, min, max);
    if (same(old, v)) return;
    (next as unknown as Record<string, unknown>)[key as string] = v;
    keys.push(String(key));
  };
  setNum("spacing", st.spacing * f, 1.5, 0.15);
  // 0 means "no limit": a satin with no maximum must not acquire one, which
  // would split every long stitch and multiply the stitch count.
  if (st.maxStitchLength > 0) setNum("maxStitchLength", st.maxStitchLength * (1 + percent / 250), 12, 0.5);

  if (underlay) {
    // A second contour pass and a wide zig-zag underlay are useful structure,
    // not top stitching: thin them before touching the cover.
    if (st.contourUnderlay && (st.contourUnderlayRepeats ?? 1) > 1) {
      next.contourUnderlayRepeats = 1;
      keys.push("contourUnderlayRepeats");
    }
    if (!st.underlayAuto && st.zigzagUnderlay) {
      setNum("zigzagUnderlaySpacing", st.zigzagUnderlaySpacing * f, 5, 0.2);
      if (st.underlayStitchLength != null && st.underlayStitchLength > 0)
        setNum("underlayStitchLength", st.underlayStitchLength * (1 + percent / 300), 10, 0.5);
    }
    // A centre walk sewn more than once can lose its extra pass; the first
    // pass still anchors the column.
    if (st.centerWalk && (st.centerWalkRepeats ?? 1) > 1) {
      next.centerWalkRepeats = 1;
      keys.push("centerWalkRepeats");
    }
  }
  return { stitch: next, keys };
}

function reduceApplique(st: Applique, percent: number, underlay: boolean): { stitch: Applique; keys: string[] } {
  const f = 1 + percent / 100;
  const next: Applique = { ...st };
  const keys: string[] = [];
  const setNum = (key: "coverSpacing" | "tackdownSpacing", value: number, max: number, min: number) => {
    const old = next[key];
    const v = clamp(value, min, max);
    if (same(old, v)) return;
    next[key] = v;
    keys.push(key);
  };
  setNum("coverSpacing", st.coverSpacing * f, 1.5, 0.15);
  setNum("tackdownSpacing", st.tackdownSpacing * f, 4, 0.3);
  if (underlay && st.coverUnderlay && percent >= 30) {
    next.coverUnderlay = false;
    keys.push("coverUnderlay");
  }
  return { stitch: next, keys };
}

/**
 * Plan a stitch reduction for `ids` (selected objects, or every object).
 * Fills and satins become sparser, with optional underlay thinning. Running
 * lines, manual stitches, locked/hidden objects and lettering are left alone
 * and counted, so the dialog can say exactly what was not reduced.
 */
export function planReduction(doc: StitchDocument, ids: readonly string[], options: ReductionOptions): ReductionResult {
  const wanted = new Set(ids);
  const percent = clamp(Number.isFinite(options.percent) ? options.percent : 20, 5, 40);
  const reasons: ReductionReasons = { locked: 0, hidden: 0, lettering: 0, unsupported: 0, unchanged: 0 };
  let changed = 0;
  let candidates = 0;
  const objects = doc.objects.map((o) => {
    if (!wanted.has(o.id)) return o;
    candidates++;
    if (!o.visible) {
      reasons.hidden++;
      return o;
    }
    if (o.locked) {
      reasons.locked++;
      return o;
    }
    if (o.text) {
      reasons.lettering++;
      return o;
    }
    if (o.stitch.type === "running" || o.stitch.type === "manual" || o.stitch.type === "none") {
      reasons.unsupported++;
      return o;
    }
    const r =
      o.stitch.type === "fill"
        ? reduceFill(o.stitch, percent, options.includeUnderlay)
        : o.stitch.type === "satin"
          ? reduceSatin(o.stitch, percent, options.includeUnderlay)
          : reduceApplique(o.stitch, percent, options.includeUnderlay);
    if (!r.keys.length) {
      reasons.unchanged++;
      return o;
    }
    changed++;
    return byHand({ ...o, stitch: r.stitch }, r.keys);
  });
  return { doc: { ...doc, objects }, changed, candidates, skipped: candidates - changed, reasons };
}

// ---------------------------------------------------------------------------
// Tiny objects

export interface TinyFixOptions {
  /** The smallest dimension an object should have, mm. */
  minSize: number;
  /** The smallest area an object should have, mm². */
  minArea: number;
  /** Do not enlarge anything this many times; such a shape is likely a slip of the pen. */
  maxScale?: number;
}

export type TinyAction = "scale" | "remove" | "skip";
export type TinySkipReason = "locked" | "hidden" | "lettering" | "tooThin";

export interface TinyCandidate {
  id: string;
  name: string;
  w: number;
  h: number;
  action: TinyAction;
  /** Enlargement about the centre (scale only). */
  factor: number;
  /** Why a candidate is skipped. */
  reason?: TinySkipReason;
}

export interface TinyScan {
  candidates: TinyCandidate[];
  /** Objects that will be enlarged. */
  scaled: number;
  /** Degenerate/empty objects that will be removed. */
  removed: number;
  /** Tiny objects that will be left as they are (with the count for each reason). */
  skipped: number;
  reasons: Record<TinySkipReason, number>;
}

/** Whether a path has enough points to produce a stitch. */
function drawable(sp: SubPath): boolean {
  return sp.nodes.length >= (sp.closed ? 3 : 2);
}

function tinyThreshold(b: Box | null, opts: TinyFixOptions): boolean {
  if (!b) return true;
  return b.w < opts.minSize - 1e-6 || b.h < opts.minSize - 1e-6 || b.w * b.h < opts.minArea - 1e-6;
}

/**
 * Find the tiny objects among `ids` and say what a repair would do. A shape
 * smaller than `minSize` in either direction or `minArea` overall is enlarged
 * about its centre; empty paths are removed. Lettering, locked and hidden
 * objects are reported rather than touched. A shape that would need more than
 * `maxScale` enlargement is reported too: turning a stray 40 mm line into a
 * 300 mm one is not a repair.
 */
export function scanTiny(doc: StitchDocument, ids: readonly string[], options: TinyFixOptions): TinyScan {
  const wanted = new Set(ids);
  const minSize = clamp(Number.isFinite(options.minSize) ? options.minSize : 2.5, 0.5, 25);
  const minArea = clamp(Number.isFinite(options.minArea) ? options.minArea : 4, 0, 100);
  const maxScale = clamp(options.maxScale ?? 8, 1.05, 50);
  const reasons: Record<TinySkipReason, number> = { locked: 0, hidden: 0, lettering: 0, tooThin: 0 };
  const candidates: TinyCandidate[] = [];
  for (const o of doc.objects) {
    if (!wanted.has(o.id)) continue;
    const b = objectBounds(o);
    const empty = !o.paths.some(drawable);
    if (!empty && !tinyThreshold(b, { minSize, minArea, maxScale })) continue;
    const w = b?.w ?? 0;
    const h = b?.h ?? 0;
    if (!o.visible) {
      reasons.hidden++;
      candidates.push({ id: o.id, name: o.name, w, h, action: "skip", factor: 1, reason: "hidden" });
      continue;
    }
    if (o.locked) {
      reasons.locked++;
      candidates.push({ id: o.id, name: o.name, w, h, action: "skip", factor: 1, reason: "locked" });
      continue;
    }
    if (o.text) {
      reasons.lettering++;
      candidates.push({ id: o.id, name: o.name, w, h, action: "skip", factor: 1, reason: "lettering" });
      continue;
    }
    if (empty || !b || (w < 1e-6 && h < 1e-6)) {
      candidates.push({ id: o.id, name: o.name, w, h, action: "remove", factor: 0 });
      continue;
    }
    const bySize = Math.max(minSize / Math.max(w, 1e-6), minSize / Math.max(h, 1e-6));
    const byArea = minArea > 0 ? Math.sqrt(minArea / Math.max(w * h, 1e-9)) : 1;
    const factor = Math.max(bySize, byArea, 1);
    if (factor > maxScale + 1e-6) {
      reasons.tooThin++;
      candidates.push({ id: o.id, name: o.name, w, h, action: "skip", factor, reason: "tooThin" });
      continue;
    }
    candidates.push({ id: o.id, name: o.name, w, h, action: "scale", factor: round3(factor) });
  }
  const scaled = candidates.filter((c) => c.action === "scale").length;
  const removed = candidates.filter((c) => c.action === "remove").length;
  const skipped = candidates.filter((c) => c.action === "skip").length;
  return { candidates, scaled, removed, skipped, reasons };
}

export interface TinyFixResult extends TinyScan {
  doc: StitchDocument;
}

/** Apply the repair `scanTiny` describes: enlarge about the centre, remove empties. */
export function autoFixTiny(doc: StitchDocument, ids: readonly string[], options: TinyFixOptions): TinyFixResult {
  const scan = scanTiny(doc, ids, options);
  if (!scan.scaled && !scan.removed) return { ...scan, doc };
  const byId = new Map(scan.candidates.map((c) => [c.id, c]));
  const objects: DesignObject[] = [];
  for (const o of doc.objects) {
    const c = byId.get(o.id);
    if (!c) {
      objects.push(o);
      continue;
    }
    if (c.action === "remove") continue;
    if (c.action !== "scale") {
      objects.push(o);
      continue;
    }
    const b = objectBounds(o);
    if (!b) continue;
    objects.push(transformObject(o, scaleAbout(c.factor, c.factor, b.x + b.w / 2, b.y + b.h / 2)));
  }
  return { ...scan, doc: { ...doc, objects } };
}

// ---------------------------------------------------------------------------
// Cap / curved-surface compensation

export interface CapWarpOptions {
  /** Crown radius, mm. */
  radius: number;
  /** Horizontal adjustment, % (positive widens). */
  xAdjust: number;
  /** Select objects' centre or the hoop centre. */
  anchor: "selection" | "hoop";
  /** Set the design's fabric to cap. */
  setFabric: boolean;
  /** Tighten fills/satins by this %, to account for pile. */
  density: number;
}

export interface CapSkipReasons {
  locked: number;
  hidden: number;
  lettering: number;
  cloned: number;
  empty: number;
}

export interface CapWarpResult {
  doc: StitchDocument;
  changed: number;
  candidates: number;
  skipped: number;
  reasons: CapSkipReasons;
  center: Vec2;
  xScale: number;
  /** Objects with a point beyond the crown's half-turn (their edges are clamped). */
  clamped: number;
  /** Bounds of every visible object after the warp. */
  bounds: Box | null;
  /** Whether any stitch of the result lies outside the design's hoop. */
  outsideHoop: boolean;
}

/** Map a point into the arc-length space of a cylinder of radius R. */
export function capWarpPoint(p: Vec2, center: Vec2, radius: number, xScale: number): Vec2 {
  const R = Math.max(5, radius);
  const dy = p[1] - center[1];
  return [center[0] + (p[0] - center[0]) * xScale, center[1] + R * Math.asin(clamp(dy / R, -1, 1))];
}

function warpPath(sp: SubPath, warp: (p: Vec2) => Vec2): SubPath {
  const node = (n: PathNode): PathNode => ({
    p: warp(n.p),
    ...(n.i ? { i: warp(n.i) } : {}),
    ...(n.o ? { o: warp(n.o) } : {}),
  });
  return { closed: sp.closed, nodes: sp.nodes.map(node) };
}

/** Warp every design-space point a stitch keeps, not just the outline. */
function warpStitch(st: StitchParams, warp: (p: Vec2) => Vec2): StitchParams {
  if (st.type === "fill") {
    const out: Fill = { ...st };
    if (out.guide) out.guide = warpPath(out.guide, warp);
    if (out.flow) out.flow = { ...out.flow, origin: warp(out.flow.origin) };
    if (out.ramp) out.ramp = { ...out.ramp, from: warp(out.ramp.from), to: warp(out.ramp.to) };
    if (out.gradient) {
      const g = out.gradient;
      out.gradient = {
        ...g,
        from: warp(g.from),
        to: warp(g.to),
        ...(g.mesh ? { mesh: { ...g.mesh, nodes: g.mesh.nodes.map((n) => ({ ...n, p: warp(n.p) })) } } : {}),
        ...(g.points ? { points: g.points.map((q) => ({ ...q, p: warp(q.p) })) } : {}),
      };
    }
    return out;
  }
  if (st.type === "satin" && st.guides?.length) return { ...st, guides: st.guides.map(([a, b]) => [warp(a), warp(b)] as [Vec2, Vec2]) };
  if (st.type === "running" && st.ripple) {
    const r = st.ripple;
    return {
      ...st,
      ripple: {
        ...r,
        ...(r.target ? { target: warp(r.target) } : {}),
        ...(r.guide ? { guide: r.guide.map((sp) => warpPath(sp, warp)) } : {}),
        ...(r.anchor ? { anchor: [warp(r.anchor[0]), warp(r.anchor[1])] as [Vec2, Vec2] } : {}),
      },
    };
  }
  return st;
}

/** Densify a fill/satin/appliqué cover by `percent` (positive = tighter). */
function tightenStitch(st: StitchParams, percent: number): { stitch: StitchParams; keys: string[] } {
  if (percent <= 0) return { stitch: st, keys: [] };
  const f = 1 - clamp(percent, 0, 20) / 100;
  if (st.type === "fill") {
    const out: Fill = { ...st, rowSpacing: round3(st.rowSpacing * f) };
    const keys = ["rowSpacing"];
    if (st.endRowSpacing > 0) {
      out.endRowSpacing = round3(st.endRowSpacing * f);
      keys.push("endRowSpacing");
    }
    return { stitch: out, keys };
  }
  if (st.type === "satin") return { stitch: { ...st, spacing: round3(st.spacing * f) }, keys: ["spacing"] };
  if (st.type === "applique") return { stitch: { ...st, coverSpacing: round3(st.coverSpacing * f) }, keys: ["coverSpacing"] };
  return { stitch: st, keys: [] };
}

/**
 * Pre-distort a design for a cylindrical cap crown. At a distance y from the
 * crown's centre the fabric's surface runs R·asin(y/R) along the arc, so a
 * point drawn at y is placed at that arc length; the result looks like the
 * drawing when the cap is curved. Text is left parametric and reported, and
 * so are locked/hidden/cloned objects. Any selected fill/satin can also be
 * tightened for pile with `density`.
 */
export function planCapWarp(doc: StitchDocument, ids: readonly string[], options: CapWarpOptions): CapWarpResult {
  const wanted = new Set(ids);
  const targets = doc.objects.filter((o) => wanted.has(o.id));
  const selectedBox = unionBoxes(targets.filter((o) => o.visible).map(objectBounds));
  const center: Vec2 =
    options.anchor === "selection" && selectedBox
      ? [selectedBox.x + selectedBox.w / 2, selectedBox.y + selectedBox.h / 2]
      : [doc.hoop.width / 2, doc.hoop.height / 2];
  const radius = clamp(Number.isFinite(options.radius) ? options.radius : 60, 5, 500);
  const xScale = clamp(1 + (Number.isFinite(options.xAdjust) ? options.xAdjust : 0) / 100, 0.5, 2);
  const reasons: CapSkipReasons = { locked: 0, hidden: 0, lettering: 0, cloned: 0, empty: 0 };
  let changed = 0;
  let candidates = 0;
  let clamped = 0;
  const warp = (p: Vec2) => capWarpPoint(p, center, radius, xScale);

  const objects = doc.objects.map((o) => {
    if (!wanted.has(o.id)) return o;
    candidates++;
    if (!o.visible) {
      reasons.hidden++;
      return o;
    }
    if (o.locked) {
      reasons.locked++;
      return o;
    }
    if (o.text) {
      reasons.lettering++;
      return o;
    }
    if (o.clone) {
      reasons.cloned++;
      return o;
    }
    if (!o.paths.some(drawable)) {
      reasons.empty++;
      return o;
    }
    const beyond = o.paths.some((sp) => sp.nodes.some((n) => Math.abs(n.p[1] - center[1]) > radius + 1e-6));
    if (beyond) clamped++;
    let stitch = warpStitch(o.stitch, warp);
    const tightened = tightenStitch(stitch, options.density);
    stitch = tightened.stitch;
    const out: DesignObject = {
      ...o,
      paths: o.paths.map((sp) => warpPath(sp, warp)),
      stitch,
      ...(o.start ? { start: warp(o.start) } : {}),
      ...(o.end ? { end: warp(o.end) } : {}),
      ...(o.patterns?.length ? { patterns: o.patterns.map((p) => ({ ...p, paths: p.paths.map((sp) => warpPath(sp, warp)) })) } : {}),
    };
    changed++;
    return tightened.keys.length ? byHand(out, tightened.keys) : out;
  });

  const next: StitchDocument = { ...doc, objects, ...(options.setFabric ? { fabric: "cap" as const } : {}) };
  const bounds = unionBoxes(next.objects.filter((o) => o.visible).map(objectBounds));
  const outsideHoop =
    !!bounds && (bounds.x < -0.5 || bounds.y < -0.5 || bounds.x + bounds.w > next.hoop.width + 0.5 || bounds.y + bounds.h > next.hoop.height + 0.5);
  return {
    doc: next,
    changed,
    candidates,
    skipped: candidates - changed,
    reasons,
    center,
    xScale,
    clamped,
    bounds,
    outsideHoop,
  };
}
