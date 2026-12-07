// Border and frame generator: a decorative frame around the selected objects,
// or around the hoop when nothing is selected. Pure builders return stitched
// objects; the dialog adds them in one undo step.
//
// The styles are deliberately editable geometry rather than a picture: classic
// satin frames, wreaths with leaves, scrollwork, a geometric key/zigzag edge
// and a scalloped edge. Every path is in design millimetres and inside the
// hoop unless the design leaves no room at all.

import {
  defaultRunning,
  defaultSatin,
  ellipsePath,
  objectBounds,
  rectPath,
  rotateAbout,
  smoothPath,
  transformPaths,
  uid,
  unionBoxes,
  type Box,
} from "./geometry";
import type { DesignObject, StitchDocument, StitchParams, SubPath, Thread, Vec2 } from "../types";
import { reliefBlocks, type Relief } from "./relief";

export type BorderStyle = "satin" | "wreath" | "scroll" | "geometric" | "scallop";
export type BorderShape = "rect" | "oval";

export interface BorderOptions {
  style: BorderStyle;
  shape: BorderShape;
  /** Space between the selection and the inside of the frame (mm). */
  margin: number;
  /** Satin width or the weight of a decorative line (mm). */
  width: number;
  /** Existing thread id. An empty design gets a new thread. */
  thread: string;
  /** Little flowers at the corners / compass points. */
  ornaments: boolean;
  /** Leaves or scallops around the frame. */
  repeats: number;
  /** Random seed for repeating ornaments. */
  seed?: number;
  /** Satin frame: flat on the fabric, raised from inner layers, or over foam. */
  relief?: Relief;
}

export interface BorderResult {
  objects: DesignObject[];
  /** A thread to add to the design when it had none. */
  threads: Thread[];
  /** The frame's bounding box, including its stitch width. */
  box: Box;
  /** The path's nominal box (before the satin width). */
  pathBox: Box;
  /** The frame had to be made smaller than the design + margin to fit the hoop. */
  clipped: boolean;
}

const NEW_THREAD_COLOR = "#1f2a56";

function threadChoice(doc: StitchDocument, wanted: string): { thread: string; threads: Thread[] } {
  const existing = doc.threads.find((t) => t.id === wanted) ?? doc.threads[0];
  if (existing) return { thread: existing.id, threads: [] };
  const thread = `border-${uid("t")}`;
  return { thread, threads: [{ id: thread, name: "Border", color: NEW_THREAD_COLOR, brand: "", code: "" }] };
}

export function borderContentBox(doc: StitchDocument, ids: string[]): Box | null {
  if (!ids.length) return null;
  const wanted = new Set(ids);
  const objects = doc.objects.filter((o) => o.visible && wanted.has(o.id));
  return unionBoxes(objects.map(objectBounds));
}

/**
 * The frame's path box: outside the content by the margin, or inside the
 * hoop. `clearance` is extra room for leaves, scallops or zigzag depth that
 * reaches past the frame line.
 */
export function borderFrameBox(doc: StitchDocument, ids: string[], margin: number, width: number, clearance = 0): { box: Box; clipped: boolean } {
  const content = borderContentBox(doc, ids);
  const pad = Math.max(2.5, width / 2 + clearance + 1);
  const maxW = Math.max(5, doc.hoop.width - 2 * pad);
  const maxH = Math.max(5, doc.hoop.height - 2 * pad);
  const between = Math.max(0, margin);
  if (!content) {
    // a frame around the hoop leaves the requested margin between the hoop
    // edge and the inside of its stitch band, plus a little for leaves/scallops
    const inset = between + width / 2 + Math.max(2, clearance);
    const w = Math.min(maxW, Math.max(12, doc.hoop.width - 2 * inset));
    const h = Math.min(maxH, Math.max(12, doc.hoop.height - 2 * inset));
    return { box: { x: (doc.hoop.width - w) / 2, y: (doc.hoop.height - h) / 2, w, h }, clipped: false };
  }
  // margin is the gap to the inside edge of the stitch band
  const grow = between + width / 2;
  const wanted = { x: content.x - grow, y: content.y - grow, w: content.w + 2 * grow, h: content.h + 2 * grow };
  const sizeClipped = wanted.w > maxW || wanted.h > maxH;
  const w = Math.min(wanted.w, maxW);
  const h = Math.min(wanted.h, maxH);
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  const cx = content.x + content.w / 2;
  const cy = content.y + content.h / 2;
  const x = sizeClipped ? (doc.hoop.width - w) / 2 : clamp(cx - w / 2, pad, doc.hoop.width - pad - w);
  const y = sizeClipped ? (doc.hoop.height - h) / 2 : clamp(cy - h / 2, pad, doc.hoop.height - pad - h);
  return {
    box: { x, y, w, h },
    clipped: sizeClipped || Math.abs(x - (cx - w / 2)) > 1e-6 || Math.abs(y - (cy - h / 2)) > 1e-6,
  };
}

const asSatin = (width: number, relief: Relief = "flat"): StitchParams => ({
  type: "satin",
  ...defaultSatin(),
  width: Math.max(0.4, width),
  spacing: Math.min(0.45, Math.max(0.3, width / 8)),
  multi: true,
  ...reliefBlocks(relief),
});

const asLine = (width: number, repeats = 0): StitchParams => ({
  type: "running",
  ...defaultRunning(),
  // a decorative line should read at normal zoom without looking like a satin
  ...(width >= 1.1 ? { stem: { width: Math.max(0.6, width) } } : {}),
  beanRepeats: repeats,
});

const makeObject = (name: string, paths: SubPath[], thread: string, stitch: StitchParams, note?: string): DesignObject => ({
  id: uid(),
  name,
  thread,
  visible: true,
  locked: false,
  paths,
  stitch,
  trimAfter: false,
  stopAfter: false,
  ...(note ? { note } : {}),
});

const rot = (p: Vec2, a: number): Vec2 => [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a)];
const add = (a: Vec2, b: Vec2): Vec2 => [a[0] + b[0], a[1] + b[1]];
const mul = (a: Vec2, n: number): Vec2 => [a[0] * n, a[1] * n];

/** The frame path at a margin: sharp rectangle or a smooth oval. */
export function framePath(shape: BorderShape, b: Box): SubPath {
  return shape === "oval" ? ellipsePath(b.x + b.w / 2, b.y + b.h / 2, b.w / 2, b.h / 2) : rectPath(b.x, b.y, b.w, b.h);
}

/** A point on the frame and its outward normal, t in [0, 1). */
function framePoint(shape: BorderShape, b: Box, t: number): { p: Vec2; n: Vec2 } {
  const tau = ((t % 1) + 1) % 1;
  if (shape === "oval") {
    const a = tau * Math.PI * 2;
    const c: Vec2 = [b.x + b.w / 2, b.y + b.h / 2];
    const rx = b.w / 2;
    const ry = b.h / 2;
    const p: Vec2 = [c[0] + Math.cos(a) * rx, c[1] + Math.sin(a) * ry];
    const n: Vec2 = [Math.cos(a) / Math.max(rx, 0.001), Math.sin(a) / Math.max(ry, 0.001)];
    const l = Math.hypot(n[0], n[1]) || 1;
    return { p, n: [n[0] / l, n[1] / l] };
  }
  const W = Math.max(0.001, b.w);
  const H = Math.max(0.001, b.h);
  const P = 2 * (W + H);
  let d = tau * P;
  if (d < W) return { p: [b.x + d, b.y], n: [0, -1] };
  d -= W;
  if (d < H) return { p: [b.x + W, b.y + d], n: [1, 0] };
  d -= H;
  if (d < W) return { p: [b.x + W - d, b.y + H], n: [0, 1] };
  d -= W;
  return { p: [b.x, b.y + H - d], n: [-1, 0] };
}

/** A smooth leaf pointing out from p along n. */
function leafPath(p: Vec2, n: Vec2, length: number, width: number, tilt = 0): SubPath {
  const tangent: Vec2 = [-n[1], n[0]];
  const base = add(p, mul(n, -length * 0.25));
  const left = add(add(p, mul(tangent, width / 2)), mul(n, -length * 0.08));
  const right = add(add(p, mul(tangent, -width / 2)), mul(n, -length * 0.08));
  const tip = add(p, mul(rot(n, tilt), length));
  return smoothPath([base, left, tip, right], true, 0.45);
}

/** A small four-petal flower as satin-ready paths. */
function ornamentPaths(center: Vec2, radius: number): SubPath[] {
  const out: SubPath[] = [ellipsePath(center[0], center[1], radius * 0.26, radius * 0.26)];
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const p = add(center, [Math.cos(a) * radius * 0.48, Math.sin(a) * radius * 0.48]);
    const petal = ellipsePath(p[0], p[1], radius * 0.42, radius * 0.2);
    // turn each petal around its own centre so its long axis points outward
    out.push(transformPaths([petal], rotateAbout((i * 180) / 2, p[0], p[1]))[0]);
  }
  return out;
}

function ornamentObject(shape: BorderShape, b: Box, thread: string, width: number): DesignObject {
  const r = Math.max(1.4, Math.min(4.2, Math.min(b.w, b.h) * 0.08));
  const centers: Vec2[] =
    shape === "oval"
      ? [0, 0.25, 0.5, 0.75].map((t) => framePoint(shape, b, t).p)
      : [
          [b.x, b.y],
          [b.x + b.w, b.y],
          [b.x + b.w, b.y + b.h],
          [b.x, b.y + b.h],
        ];
  return makeObject(
    "Corner ornaments",
    centers.flatMap((c) => ornamentPaths(c, r)),
    thread,
    asSatin(Math.min(1.2, Math.max(0.6, width * 0.35))),
    "Decorative corner flowers",
  );
}

function wreath(b: Box, shape: BorderShape, thread: string, width: number, repeats: number, ornaments: boolean): DesignObject[] {
  const count = Math.max(6, Math.min(48, Math.round(repeats)));
  const base = framePath(shape, b);
  const vine = makeObject("Wreath vine", [base], thread, asLine(Math.max(0.6, width * 0.55), 1), "Wreath vine and leaves");
  const leaves: SubPath[] = [];
  for (let i = 0; i < count; i++) {
    const { p, n } = framePoint(shape, b, i / count);
    const inner = add(p, mul(n, -width * 0.55));
    const len = Math.max(3.5, Math.min(10, Math.min(b.w, b.h) * 0.12));
    leaves.push(leafPath(inner, n, len, len * 0.46));
    // a smaller leaf on the other side of the vine gives the wreath depth
    if (i % 2 === 0) {
      const lower = add(p, mul(n, -width * 1.3));
      leaves.push(leafPath(lower, mul(n, -1), len * 0.62, len * 0.3));
    }
  }
  const out = [vine, makeObject("Wreath leaves", leaves, thread, asSatin(Math.min(1.5, Math.max(0.8, width * 0.45))), `${count} leaves around the frame`)];
  if (ornaments) out.push(ornamentObject(shape, b, thread, width));
  return out;
}

function scrollPath(center: Vec2, radius: number, start: number): SubPath {
  const pts: Vec2[] = [];
  const n = 30;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = start + t * Math.PI * 2.4;
    const r = radius * (1 - t * 0.78);
    pts.push([center[0] + Math.cos(a) * r, center[1] + Math.sin(a) * r]);
  }
  return { closed: false, nodes: pts.map((p) => ({ p })) };
}

function scrolls(b: Box, shape: BorderShape, thread: string, width: number, ornaments: boolean): DesignObject[] {
  const base = makeObject("Scroll frame", [framePath(shape, b)], thread, asLine(Math.max(0.5, width * 0.45), 1));
  const r = Math.max(3.5, Math.min(9, Math.min(b.w, b.h) * 0.1));
  const inset = r * 0.86;
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  const centers: Vec2[] =
    shape === "oval"
      ? [Math.PI / 4, (Math.PI * 3) / 4, (Math.PI * 5) / 4, (Math.PI * 7) / 4].map((a) => [
          cx + Math.cos(a) * (b.w / 2) * 0.66,
          cy + Math.sin(a) * (b.h / 2) * 0.66,
        ])
      : [
          [b.x + inset, b.y + inset],
          [b.x + b.w - inset, b.y + inset],
          [b.x + b.w - inset, b.y + b.h - inset],
          [b.x + inset, b.y + b.h - inset],
        ];
  const paths = centers.map((c, i) => scrollPath(c, r, (i * Math.PI) / 2 + Math.PI * 0.15));
  // long frames get a scroll at the middle of each long edge too
  if (b.w > 85) {
    paths.push(scrollPath([b.x + b.w / 2, b.y + inset], r * 0.7, Math.PI));
    paths.push(scrollPath([b.x + b.w / 2, b.y + b.h - inset], r * 0.7, 0));
  }
  if (b.h > 85) {
    paths.push(scrollPath([b.x + inset, b.y + b.h / 2], r * 0.7, -Math.PI / 2));
    paths.push(scrollPath([b.x + b.w - inset, b.y + b.h / 2], r * 0.7, Math.PI / 2));
  }
  const out = [base, makeObject("Scrollwork", paths, thread, asLine(Math.max(0.6, width * 0.55), 2), "Corner and edge scrolls")];
  if (ornaments) out.push(ornamentObject(shape, b, thread, width));
  return out;
}

/** A square-wave line along a straight edge from a to b, outward by depth. */
function squareWave(a: Vec2, b: Vec2, depth: number, step: number): SubPath {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (length < 0.1) return { closed: false, nodes: [{ p: a }, { p: b }] };
  const n: Vec2 = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
  const outward: Vec2 = [n[1], -n[0]];
  const count = Math.max(2, Math.round(length / Math.max(2, step)));
  const pts: Vec2[] = [];
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const p = add(a, mul(n, length * t));
    pts.push(p);
    if (i < count) {
      const q = add(a, mul(n, length * (t + 0.45 / count)));
      pts.push(add(q, mul(outward, depth)));
      pts.push(add(q, mul(outward, depth)));
      pts.push(add(add(a, mul(n, length * (t + 0.55 / count))), mul(outward, depth)));
      pts.push(add(a, mul(n, length * (t + 0.55 / count))));
    }
  }
  return { closed: false, nodes: pts.map((p) => ({ p })) };
}

function geometric(b: Box, shape: BorderShape, thread: string, width: number, ornaments: boolean): DesignObject[] {
  const depth = Math.max(1.2, width * 1.1);
  const step = Math.max(5, width * 4.5);
  let paths: SubPath[];
  if (shape === "oval") {
    const count = Math.max(12, Math.round((Math.PI * (b.w + b.h)) / 2 / step));
    const pts: Vec2[] = [];
    for (let i = 0; i < count * 2; i++) {
      const t = i / (count * 2);
      const { p, n } = framePoint(shape, b, t);
      pts.push(i % 2 ? add(p, mul(n, depth)) : p);
    }
    paths = [{ closed: true, nodes: pts.map((p) => ({ p })) }];
  } else {
    paths = [
      squareWave([b.x, b.y], [b.x + b.w, b.y], depth, step),
      squareWave([b.x + b.w, b.y], [b.x + b.w, b.y + b.h], depth, step),
      squareWave([b.x + b.w, b.y + b.h], [b.x, b.y + b.h], depth, step),
      squareWave([b.x, b.y + b.h], [b.x, b.y], depth, step),
    ];
  }
  const out = [makeObject("Geometric frame", paths, thread, asLine(Math.max(0.6, width * 0.55), 1), "Square-wave / zig-zag geometric edge")];
  if (ornaments) out.push(ornamentObject(shape, b, thread, width));
  return out;
}

function scallop(b: Box, shape: BorderShape, thread: string, width: number, ornaments: boolean): DesignObject[] {
  const perimeter = shape === "oval" ? (Math.PI * (b.w + b.h)) / 2 : 2 * (b.w + b.h);
  const count = Math.max(8, Math.min(64, Math.round(perimeter / Math.max(8, width * 4))));
  const depth = Math.max(1.8, width * 1.25);
  const pts: Vec2[] = [];
  const steps = Math.max(16, count * 4);
  for (let i = 0; i < steps; i++) {
    const t = i / steps;
    const { p, n } = framePoint(shape, b, t);
    const wave = (0.5 - 0.5 * Math.cos(t * Math.PI * 2 * count)) * depth;
    pts.push(add(p, mul(n, wave)));
  }
  const out = [makeObject("Scalloped frame", [smoothPath(pts, true, 0.3)], thread, asLine(Math.max(0.5, width * 0.45), 1), `${count} scallops`)];
  if (ornaments) out.push(ornamentObject(shape, b, thread, width));
  return out;
}

/**
 * Build the frame. `ids` are the selected objects; an empty list frames the
 * hoop. Nothing is added to the document here.
 */
export function buildBorder(doc: StitchDocument, ids: string[], options: BorderOptions): BorderResult {
  const { thread, threads } = threadChoice(doc, options.thread);
  const width = Math.max(0.4, Math.min(8, options.width));
  const margin = Math.max(0, Math.min(60, options.margin));
  const clearance =
    (options.style === "wreath" ? Math.max(5, width * 2) : options.style === "scallop" ? width * 1.5 : options.style === "geometric" ? width * 1.2 : 0) +
    (options.ornaments ? 4.5 : 0);
  const { box, clipped } = borderFrameBox(doc, ids, margin, width, clearance);
  let objects: DesignObject[];
  switch (options.style) {
    case "wreath":
      objects = wreath(box, options.shape, thread, width, options.repeats, options.ornaments);
      break;
    case "scroll":
      objects = scrolls(box, options.shape, thread, width, options.ornaments);
      break;
    case "geometric":
      objects = geometric(box, options.shape, thread, width, options.ornaments);
      break;
    case "scallop":
      objects = scallop(box, options.shape, thread, width, options.ornaments);
      break;
    default: {
      const path = framePath(options.shape, box);
      objects = [makeObject("Satin frame", [path], thread, asSatin(width, options.relief), "Satin border around the design")];
      if (options.ornaments) objects.push(ornamentObject(options.shape, box, thread, width));
    }
  }
  const actual = unionBoxes(objects.map(objectBounds));
  const outside =
    !!actual && (actual.x < -0.01 || actual.y < -0.01 || actual.x + actual.w > doc.hoop.width + 0.01 || actual.y + actual.h > doc.hoop.height + 0.01);
  return { objects, threads, box: actual ?? box, pathBox: box, clipped: clipped || outside };
}
