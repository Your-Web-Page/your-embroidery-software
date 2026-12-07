// Quilting designer: echo quilting rings inside a shape and a meander fill.
// Echo rings use the engine's shape offsetter (negative = inset); when an
// offset collapses, the remaining rings are made by scaling the source paths
// inside their box. Meander adds a new fill object and leaves the original
// shape untouched.

import { engine } from "../engine/client";
import { defaultFill, defaultRunning, objectBounds, scaleAbout, transformPaths, uid, unionBoxes, type Box } from "./geometry";
import type { DesignObject, StitchDocument, StitchParams, SubPath, Thread } from "../types";

export type QuiltMode = "echo" | "meander";

export interface QuiltOptions {
  mode: QuiltMode;
  rings: number;
  /** Distance between echo lines / meander scale (mm). */
  spacing: number;
  angle: number;
  smoothness: number;
  thread: string;
}

export interface QuiltResult {
  objects: DesignObject[];
  threads: Thread[];
  sourceIds: string[];
  sourceBox: Box | null;
  /** Echo rings were built by scaling because the engine found no inset ring. */
  fallback: boolean;
  /** Number of closed source sub-paths the fill or rings are based on. */
  shapes: number;
}

const NEW_THREAD_COLOR = "#2f6b4f";

function threadChoice(doc: StitchDocument, wanted: string): { thread: string; threads: Thread[] } {
  const existing = doc.threads.find((t) => t.id === wanted) ?? doc.threads[0];
  if (existing) return { thread: existing.id, threads: [] };
  const thread = `quilt-${uid("t")}`;
  return { thread, threads: [{ id: thread, name: "Quilting", color: NEW_THREAD_COLOR, brand: "", code: "" }] };
}

const hasClosed = (o: DesignObject) => o.visible && o.paths.some((sp) => sp.closed && sp.nodes.length >= 2);

/** Selected closed objects; with no selection, every closed object in the design. */
export function quiltSources(doc: StitchDocument, selection: string[]): DesignObject[] {
  const wanted = new Set(selection);
  const all = doc.objects.filter(hasClosed);
  if (!wanted.size) return all;
  return all.filter((o) => wanted.has(o.id));
}

function closedPaths(objects: DesignObject[]): SubPath[] {
  return objects.flatMap((o) => o.paths.filter((sp) => sp.closed && sp.nodes.length >= 2));
}

const line = (): StitchParams => ({ type: "running", ...defaultRunning(), length: 2.4, tolerance: 0.2 });
const meander = (options: QuiltOptions): StitchParams => ({
  type: "fill",
  ...defaultFill(),
  method: "meander",
  angle: options.angle,
  rowSpacing: Math.max(0.4, options.spacing * 0.65),
  maxStitchLength: 2.5,
  underlay: false,
  underlayAuto: false,
  smoothness: Math.max(0, Math.min(1, options.smoothness)),
  meanderScale: Math.max(1, options.spacing),
  meanderClip: true,
  travelLength: 2.5,
});

function object(name: string, paths: SubPath[], thread: string, stitch: StitchParams, note: string): DesignObject {
  return {
    id: uid(),
    name,
    thread,
    visible: true,
    locked: false,
    paths,
    stitch,
    trimAfter: false,
    stopAfter: false,
    note,
  };
}

/**
 * Build echo rings or a meander fill from the selected closed shapes. This
 * does not change the document; the dialog adds and selects the result.
 */
export async function createQuilt(doc: StitchDocument, selection: string[], options: QuiltOptions): Promise<QuiltResult> {
  const sources = quiltSources(doc, selection);
  const sourceIds = sources.map((o) => o.id);
  const box = unionBoxes(sources.map(objectBounds));
  const paths = closedPaths(sources);
  const shapes = paths.length;
  const { thread, threads } = threadChoice(doc, options.thread);
  if (!sources.length || !box || !paths.length) return { objects: [], threads, sourceIds, sourceBox: box, fallback: false, shapes };

  if (options.mode === "meander") {
    const fill = object(
      "Meander quilting",
      paths,
      thread,
      meander(options),
      `Meander fill, ${Math.max(1, options.spacing)} mm scale${options.angle ? `, ${Math.round(options.angle)}°` : ""}`,
    );
    return { objects: [fill], threads, sourceIds, sourceBox: box, fallback: false, shapes };
  }

  const count = Math.max(1, Math.min(20, Math.round(options.rings)));
  const spacing = Math.max(1, Math.min(30, options.spacing));
  const objects: DesignObject[] = [];
  let fallback = false;
  for (let k = 1; k <= count; k++) {
    const offset = -spacing * k;
    let ring: SubPath[] = [];
    try {
      ring = await engine.outlineShapes(doc, sourceIds, offset, { outerOnly: false, minArea: 0.35 });
    } catch {
      // the fallback below is the same visual result when the union offsetter
      // cannot make an inset (very narrow shapes, or a design edge touching a hole)
      ring = [];
    }
    if (!ring.length) break;
    objects.push(object(`Echo quilting ${k}`, ring, thread, line(), `Echo line ${k}, ${Math.round(spacing * k * 10) / 10} mm inside the shape`));
  }

  if (!objects.length) {
    // geometric fallback: scale the closed paths inside their common box
    fallback = true;
    const cx = box.x + box.w / 2;
    const cy = box.y + box.h / 2;
    for (let k = 1; k <= count; k++) {
      const d = spacing * k;
      const sx = (box.w - 2 * d) / Math.max(0.001, box.w);
      const sy = (box.h - 2 * d) / Math.max(0.001, box.h);
      if (sx <= 0.08 || sy <= 0.08) break;
      const ring = transformPaths(paths, scaleAbout(sx, sy, cx, cy));
      objects.push(object(`Echo quilting ${k}`, ring, thread, line(), `Echo line ${k}, ${Math.round(spacing * k * 10) / 10} mm inside the shape`));
    }
  }

  return { objects, threads, sourceIds, sourceBox: box, fallback, shapes };
}

/** A rough feel for how many rings fit inside the source box, for the dialog. */
export function maxEchoRings(box: Box | null, spacing: number): number {
  if (!box) return 0;
  const limit = Math.min(box.w, box.h) / 2;
  return Math.max(0, Math.min(20, Math.floor(limit / Math.max(1, spacing))));
}

// Kept for callers that want to know whether a shape can take quilting without
// starting a plan. The dialog uses the source object list itself.
export const quiltable = (doc: StitchDocument) => doc.objects.filter(hasClosed).length;
