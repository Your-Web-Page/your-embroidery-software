// Specialty surface textures and device guides.
//
// Chenille and moss are made from ordinary fill stitches here: chenille is a
// dense tatami with long, randomly varied surface stitches and an optional
// underlay; moss is an open meander/stipple texture. That is a thread texture
// almost any machine can sew, not a proprietary chain-stitch chenille command.
//
// Sequin, cording and boring devices use machine-specific commands that DST,
// PES and the other interchange formats do not carry. The guides generated
// here are real stitch geometry the operator can follow: a placement run for a
// sequin device, paired cord-channel lines plus a cover satin, and stop-marked
// hole positions. They deliberately do not pretend to be native device codes.

import { useStore } from "../store";
import type { DesignObject, FillParams, StitchDocument, StitchParams, SubPath } from "../types";
import { defaultFill, defaultRunning, defaultSatin, flatten, objectBounds, offsetPolyline, uid } from "./geometry";

export type TextureKind = "chenille" | "moss";
export type DeviceKind = "sequin" | "cording" | "boring";

export interface TextureOptions {
  /** Chenille row spacing, or moss meander scale (mm). */
  spacing: number;
  /** Longest surface stitch (mm). */
  stitchLength: number;
  /** Sew a foundation under the texture. */
  underlay: boolean;
  /** Fill row angle for a shape that was not already a fill. */
  angle: number;
}

export interface DeviceOptions {
  /** Distance between the two cord guide lines (mm). */
  cordWidth: number;
  /** Finished satin cover over the cord (mm). */
  coverWidth: number;
  /** Bore mark diameter (mm). */
  holeDiameter: number;
  /** Thread for the guides; defaults to the first selected object's thread. */
  thread?: string;
}

export interface SpecialtyResult {
  changed: number;
  skipped: number;
}

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, Number.isFinite(v) ? v : min));
const closed = (o: DesignObject) => o.paths.some((p) => p.closed && p.nodes.length >= 3);
/** A texture replaces the object's stitch: lettering would lose its recipe, and a gradient/tartan layer would detach from its group. */
const texturable = (o: DesignObject) => !o.text && !(o.stitch.type === "fill" && (o.stitch.gradient || o.stitch.tartan || o.stitch.ramp?.group));

/** Visible, unlocked objects from a selection (or every visible object when the selection is empty). */
export function specialtyObjects(doc: StitchDocument, ids: readonly string[], closedOnly = false): DesignObject[] {
  const wanted = new Set(ids);
  return doc.objects.filter((o) => o.visible && !o.locked && (!wanted.size || wanted.has(o.id)) && (!closedOnly || closed(o)));
}

function textureFill(kind: TextureKind, old: StitchParams, o: TextureOptions): FillParams {
  const angle = old.type === "fill" ? old.angle : clamp(o.angle, -90, 90);
  const spacing = clamp(o.spacing, kind === "chenille" ? 0.45 : 1, kind === "chenille" ? 2.5 : 8);
  const length = clamp(o.stitchLength, 1.5, 9);
  const base: FillParams = {
    ...defaultFill(),
    angle,
    rowSpacing: spacing,
    endRowSpacing: 0,
    maxStitchLength: length,
    staggers: kind === "chenille" ? 2 : 4,
    pullComp: old.type === "fill" ? old.pullComp : 0.2,
    underlay: !!o.underlay,
    underlayAuto: false,
    underlaySpacing: Math.max(0.6, spacing * 1.1),
    underlayAngle: (angle + 90) % 180,
    underlayInset: 0.3,
    underlayStitchLength: 3.5,
    center: old.type === "fill" ? old.center : [0.5, 0.5],
    seed: old.type === "fill" ? (old.seed ?? 1) : 1,
  };
  if (kind === "chenille") {
    return {
      ...base,
      method: "tatami",
      // Long surface stitches with variation read as a soft chenille texture
      // without asking a machine for a chain-stitch device it may not have.
      randomLength: 35,
      tatamiRoute: "oneWay",
      travelLength: 2.5,
    };
  }
  return {
    ...base,
    method: "meander",
    rowSpacing: Math.max(0.5, spacing * 0.6),
    meanderPattern: "square",
    meanderScale: Math.max(0.8, spacing * 2.2),
    meanderZigzag: Math.max(0, length * 1.4),
    meanderZigzagWidth: Math.max(0.7, spacing),
    meanderClip: true,
    smoothness: 0.45,
  };
}

/** Replace selected closed shapes with a chenille or moss textured fill. One undo step. */
export function applyTexture(ids: readonly string[], kind: TextureKind, opts: TextureOptions): SpecialtyResult {
  const s = useStore.getState();
  const wanted = new Set(ids);
  if (!wanted.size) return { changed: 0, skipped: 0 };
  let changed = 0;
  let skipped = 0;
  const objects = s.doc.objects.map((o) => {
    if (!wanted.has(o.id) || !o.visible || o.locked) return o;
    if (!closed(o) || !texturable(o)) {
      skipped++;
      return o;
    }
    changed++;
    const label = kind === "chenille" ? "chenille texture" : "moss texture";
    const name = new RegExp(` · ${label}$`).test(o.name) ? o.name : `${o.name} · ${label}`;
    return { ...o, name, stitch: { type: "fill", ...textureFill(kind, o.stitch, opts) } as StitchParams };
  });
  if (changed) s.commit((d) => ({ ...d, objects }));
  return { changed, skipped };
}

function guideNote(kind: DeviceKind): string {
  if (kind === "sequin") {
    return "Sequin guide: this is a placement/run path only. Thread and set up the sequin device to match this path; DST/PES/JEF and the other interchange formats do not carry sequin commands.";
  }
  if (kind === "cording") {
    return "Cording guide: lay the cord between these channel lines, stop, then sew the cover satin over it. The file positions the work; it does not carry proprietary cording-device commands.";
  }
  return "Boring guide: stop at this cross and bore the hole with the machine's boring device. The cross is positioning geometry, not a proprietary hole command in the file.";
}

function sourcePaths(o: DesignObject): SubPath[] {
  return o.paths.filter((p) => p.nodes.length >= 2);
}

function runningGuide(name: string, paths: SubPath[], thread: string, kind: DeviceKind, stopAfter = false): DesignObject {
  return {
    id: uid("dev"),
    name,
    thread,
    visible: true,
    locked: false,
    paths,
    stitch: { type: "running", ...defaultRunning(), length: 1.8, beanRepeats: 0 },
    trimAfter: false,
    stopAfter,
    note: guideNote(kind),
  };
}

function offsetGuidePaths(source: SubPath, offset: number): SubPath {
  const pts = flatten(source, 24);
  if (pts.length > 1) {
    const a = pts[0];
    const b = pts[pts.length - 1];
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-4) pts.pop();
  }
  if (pts.length < 2) return { closed: false, nodes: [] };
  return { closed: source.closed, nodes: offsetPolyline(pts, offset).map((p) => ({ p })) };
}

/**
 * Add device-positioning guides for the selected objects. Returns the number
 * of guide objects created (and objects skipped for having no path).
 */
export function createDeviceGuides(ids: readonly string[], kind: DeviceKind, opts: DeviceOptions): SpecialtyResult {
  const s = useStore.getState();
  const wanted = new Set(ids);
  if (!wanted.size) return { changed: 0, skipped: 0 };
  const selected = s.doc.objects.filter((o) => wanted.has(o.id) && o.visible && !o.locked);
  if (!selected.length) return { changed: 0, skipped: 0 };
  const fallbackThread = s.doc.threads[0]?.id ?? "";
  const thread = opts.thread && s.doc.threads.some((t) => t.id === opts.thread) ? opts.thread : selected[0].thread || fallbackThread;
  const made: DesignObject[] = [];
  let skipped = 0;
  const cordWidth = clamp(opts.cordWidth, 0.3, 8);
  const coverWidth = clamp(opts.coverWidth, cordWidth + 0.2, 14);
  const hole = clamp(opts.holeDiameter, 0.6, 12);

  for (const o of selected) {
    const paths = sourcePaths(o);
    if (!paths.length) {
      skipped++;
      continue;
    }
    const stem = o.name || "Design";
    if (kind === "sequin") {
      made.push(runningGuide(`Sequin placement — ${stem}`, paths, thread, kind, true));
      continue;
    }
    if (kind === "cording") {
      const left: SubPath[] = [];
      const right: SubPath[] = [];
      for (const p of paths) {
        const a = offsetGuidePaths(p, -cordWidth / 2);
        const b = offsetGuidePaths(p, cordWidth / 2);
        if (a.nodes.length >= 2) left.push(a);
        if (b.nodes.length >= 2) right.push(b);
      }
      if (!left.length || !right.length) {
        skipped++;
        continue;
      }
      made.push(runningGuide(`Cord channel left — ${stem}`, left, thread, kind));
      made.push(runningGuide(`Cord channel right — ${stem}`, right, thread, kind, true));
      const cover: DesignObject = {
        id: uid("dev"),
        name: `Cord cover — ${stem}`,
        thread,
        visible: true,
        locked: false,
        paths: paths.map((p) => ({ ...p, nodes: p.nodes.map((n) => ({ ...n })) })),
        stitch: { type: "satin", ...defaultSatin(), width: coverWidth, spacing: 0.35, pullComp: 0, multi: paths.length > 1 },
        trimAfter: false,
        stopAfter: false,
        note: `Cording cover: sew after laying the cord in the channel. ${guideNote(kind)}`,
      };
      made.push(cover);
      continue;
    }
    const b = objectBounds(o);
    if (!b) {
      skipped++;
      continue;
    }
    const [cx, cy] = [b.x + b.w / 2, b.y + b.h / 2];
    const arm = Math.max(1.6, hole / 2 + 0.6);
    const mark: DesignObject = {
      id: uid("dev"),
      name: `Bore mark ♢ ${hole} mm — ${stem}`,
      thread,
      visible: true,
      locked: false,
      paths: [
        { closed: false, nodes: [{ p: [cx - arm, cy] }, { p: [cx + arm, cy] }] },
        { closed: false, nodes: [{ p: [cx, cy - arm] }, { p: [cx, cy + arm] }] },
        {
          closed: true,
          nodes: [{ p: [cx, cy - hole / 2] }, { p: [cx + hole / 2, cy] }, { p: [cx, cy + hole / 2] }, { p: [cx - hole / 2, cy] }],
        },
      ],
      stitch: { type: "running", ...defaultRunning(), length: 1.4, beanRepeats: 0 },
      trimAfter: false,
      stopAfter: true,
      note: guideNote(kind),
    };
    made.push(mark);
  }

  if (made.length) {
    s.addObjects(made);
    s.select(made.map((o) => o.id));
  }
  return { changed: made.length, skipped };
}

/** Counts the dialog shows before applying a texture. */
export function textureCandidates(doc: StitchDocument, ids: readonly string[]): number {
  return specialtyObjects(doc, ids, true).filter(texturable).length;
}

/** Counts the dialog shows before adding device guides. */
export function deviceCandidates(doc: StitchDocument, ids: readonly string[]): number {
  return specialtyObjects(doc, ids).filter((o) => sourcePaths(o).length > 0).length;
}
