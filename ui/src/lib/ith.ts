// In-the-hoop project templates: bag tag, bookmark, key fob, coaster and
// luggage tag. Each is real geometry (placement, tack-down, hardware mark and
// finishing satin rim) plus the operator steps that go with the hooping order.
// Nothing is added to the document by the builder.

import { defaultRunning, defaultSatin, ellipsePath, uid } from "./geometry";
import type { DesignObject, StitchDocument, StitchParams, SubPath, Thread, Vec2 } from "../types";

export type IthTemplate = "bagtag" | "bookmark" | "keyfob" | "coaster" | "luggage";

export interface IthPreset {
  id: IthTemplate;
  label: string;
  width: number;
  height: number;
  radius: number;
  hardware: boolean;
  hint: string;
}

export const ITH_TEMPLATES: readonly IthPreset[] = [
  { id: "bagtag", label: "Bag tag", width: 60, height: 100, radius: 7, hardware: true, hint: "A rounded tag with a top eyelet for a split ring" },
  {
    id: "bookmark",
    label: "Bookmark",
    width: 45,
    height: 130,
    radius: 4,
    hardware: false,
    hint: "A tall bookmark with a straight top and optional tassel hole",
  },
  { id: "keyfob", label: "Key fob", width: 30, height: 100, radius: 4, hardware: true, hint: "A narrow fob with a hardware hole at the top" },
  { id: "coaster", label: "Coaster", width: 100, height: 100, radius: 10, hardware: false, hint: "A square coaster with softly rounded corners" },
  { id: "luggage", label: "Luggage tag", width: 65, height: 115, radius: 8, hardware: true, hint: "A large tag with room for a name and a strong top eyelet" },
];

export interface IthOptions {
  template: IthTemplate;
  width: number;
  height: number;
  /** Finishing satin rim width (mm). */
  borderWidth: number;
  thread: string;
  placement: boolean;
  hardware: boolean;
  guideline: boolean;
}

export interface IthResult {
  objects: DesignObject[];
  threads: Thread[];
  box: { x: number; y: number; w: number; h: number };
  /** The template plus its rim fits inside the current hoop. */
  fits: boolean;
  steps: string[];
}

const NEW_THREAD_COLOR = "#1f2a56";

function threadChoice(doc: StitchDocument, wanted: string): { thread: string; threads: Thread[] } {
  const existing = doc.threads.find((t) => t.id === wanted) ?? doc.threads[0];
  if (existing) return { thread: existing.id, threads: [] };
  const thread = `ith-${uid("t")}`;
  return { thread, threads: [{ id: thread, name: "ITH", color: NEW_THREAD_COLOR, brand: "", code: "" }] };
}

/** A rounded rectangle with proper quarter-circle corner handles. */
export function roundedRectPath(x: number, y: number, w: number, h: number, radius: number): SubPath {
  const r = Math.max(0, Math.min(radius, Math.min(w, h) / 2));
  if (r < 0.01) {
    return {
      closed: true,
      nodes: [{ p: [x, y] }, { p: [x + w, y] }, { p: [x + w, y + h] }, { p: [x, y + h] }],
    };
  }
  const k = 0.5522847498;
  const rk = r * k;
  const p = (a: Vec2, i?: Vec2, o?: Vec2) => ({ p: a, ...(i ? { i } : {}), ...(o ? { o } : {}) });
  return {
    closed: true,
    nodes: [
      p([x, y + r], undefined, [x, y + r - rk]),
      p([x + r, y], [x + r - rk, y]),
      p([x + w - r, y], undefined, [x + w - r + rk, y]),
      p([x + w, y + r], [x + w, y + r - rk]),
      p([x + w, y + h - r], undefined, [x + w, y + h - r + rk]),
      p([x + w - r, y + h], [x + w - r + rk, y + h]),
      p([x + r, y + h], undefined, [x + r - rk, y + h]),
      p([x, y + h - r], [x, y + h - r + rk]),
    ],
  };
}

const run = (): StitchParams => ({ type: "running", ...defaultRunning(), length: 2.5, tolerance: 0.2 });
const rim = (width: number): StitchParams => ({ type: "satin", ...defaultSatin(), width, spacing: 0.4, multi: true });

function makeObject(name: string, paths: SubPath[], thread: string, stitch: StitchParams, note: string, stopAfter = false): DesignObject {
  return {
    id: uid(),
    name,
    thread,
    visible: true,
    locked: false,
    paths,
    stitch,
    trimAfter: false,
    stopAfter,
    note,
  };
}

/**
 * Build one in-the-hoop template, centred in the hoop. Placement, tack-down,
 * hardware and guideline objects stop the machine where the operator needs to
 * act; the finishing rim is last.
 */
export function buildIth(doc: StitchDocument, options: IthOptions): IthResult {
  const preset = ITH_TEMPLATES.find((p) => p.id === options.template) ?? ITH_TEMPLATES[0];
  const w = Math.max(20, options.width);
  const h = Math.max(20, options.height);
  const radius = Math.max(0, Math.min(Math.min(preset.radius, Math.min(w, h) * 0.18), Math.min(w, h) / 2));
  const x = (doc.hoop.width - w) / 2;
  const y = (doc.hoop.height - h) / 2;
  const border = Math.max(1.5, Math.min(6, options.borderWidth));
  const inset = border / 2 + 0.4;
  const { thread, threads } = threadChoice(doc, options.thread);
  const objects: DesignObject[] = [];
  const steps: string[] = [];

  steps.push("Hoop a tear-away or cut-away stabiliser, smooth and taut.");
  if (options.placement) {
    objects.push(
      makeObject(
        "Placement outline",
        [roundedRectPath(x + 4.5, y + 4.5, w - 9, h - 9, Math.max(0, radius - 4.5))],
        thread,
        run(),
        "Placement line: sew first, then place the front fabric inside it",
        true,
      ),
    );
    steps.push("Sew the placement outline, then stop and place the front fabric inside it.");
  }
  objects.push(
    makeObject(
      "Tack-down line",
      [roundedRectPath(x + 8, y + 8, Math.max(2, w - 16), Math.max(2, h - 16), Math.max(0, radius - 8))],
      thread,
      run(),
      "Tack-down: holds the fabric while the design and rim are sewn",
      true,
    ),
  );
  steps.push("Sew the tack-down line, then smooth the fabric and add the backing if the project needs one.");

  if (options.guideline) {
    objects.push(
      makeObject(
        "Centre guideline",
        [{ closed: false, nodes: [{ p: [x + w / 2, y + 14] }, { p: [x + w / 2, y + h - 14] }] }],
        thread,
        run(),
        "Light centre guideline — remove or cover it after placing the design",
      ),
    );
    steps.push("The centre guideline helps line up a name or monogram; it can be covered by the design.");
  }

  if (options.hardware) {
    const cy = y + Math.max(9, Math.min(14, h * 0.12));
    const rr = Math.max(2, Math.min(3.6, w * 0.075));
    objects.push(
      makeObject(
        "Hardware mark",
        [ellipsePath(x + w / 2, cy, rr, rr), ellipsePath(x + w / 2, cy, rr * 0.58, rr * 0.58)],
        thread,
        run(),
        "Eyelet / hardware position — punch inside the inner circle after sewing",
        true,
      ),
    );
    steps.push("Sew the hardware mark; punch the hole only after the finishing rim is sewn and the piece is removed.");
  }

  const rimPath = roundedRectPath(x + inset, y + inset, Math.max(2, w - 2 * inset), Math.max(2, h - 2 * inset), Math.max(0, radius - inset));
  objects.push(
    makeObject("Finishing satin rim", [rimPath], thread, rim(border), "Finishing satin rim: seals the front and back edges. Trim close before this step."),
  );
  steps.push("Trim the fabric close to the tack-down, then sew the finishing satin rim at a steady speed.");
  steps.push("Remove the piece from the hoop, tear away the stabiliser, and add the eyelet or hardware if marked.");

  // the rim path is inset by half its width, so the finished satin stays inside the template's box
  const fits = w <= doc.hoop.width + 0.01 && h <= doc.hoop.height + 0.01;
  return { objects, threads, box: { x, y, w, h }, fits, steps };
}

function hoopLimit(size: number): number {
  return Math.max(20, size);
}

/** The initial size when a template is chosen, clamped to the current hoop. */
export function ithPresetSize(preset: IthPreset, doc: StitchDocument, _border: number): { width: number; height: number } {
  return {
    width: Math.max(20, Math.min(preset.width, hoopLimit(doc.hoop.width))),
    height: Math.max(20, Math.min(preset.height, hoopLimit(doc.hoop.height))),
  };
}
