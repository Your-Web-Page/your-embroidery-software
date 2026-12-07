// Specialty stitching builders (npm run test:match specialtyFeatures): every
// border style and ITH template produces finite, stitchable geometry, and the
// smart edits keep the engine's "0 = no limit" sentinels.

import type { DesignObject, StitchDocument, StitchParams, SubPath } from "../types";
import { buildBorder, type BorderShape, type BorderStyle } from "./borders";
import { objectBounds } from "./geometry";
import { buildIth, ITH_TEMPLATES, ithPresetSize } from "./ith";
import { autoFixTiny, capWarpPoint, planReduction } from "./smartEdit";

let failed = 0;
const check = (ok: boolean, msg: string) => {
  if (!ok) {
    failed++;
    console.log("FAIL", msg);
  }
};
const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) <= eps;

const rect = (x: number, y: number, w: number, h: number): SubPath => ({
  closed: true,
  nodes: [{ p: [x, y] }, { p: [x + w, y] }, { p: [x + w, y + h] }, { p: [x, y + h] }],
});
const satin = (extra: Partial<Extract<StitchParams, { type: "satin" }>> = {}): StitchParams =>
  ({
    type: "satin",
    method: "satin",
    width: 3,
    spacing: 0.4,
    maxStitchLength: 0,
    swapRails: false,
    reverse: false,
    pullComp: 0,
    pullCompPct: 0,
    shortStitchInset: 0.15,
    centerWalk: false,
    contourUnderlay: true,
    contourInset: 0.4,
    zigzagUnderlay: false,
    zigzagUnderlaySpacing: 3,
    zigzagUnderlayInset: 0.2,
    ...extra,
  }) as StitchParams;
const fill = (extra: Partial<Extract<StitchParams, { type: "fill" }>> = {}): StitchParams =>
  ({
    type: "fill",
    method: "tatami",
    angle: 0,
    rowSpacing: 0.5,
    endRowSpacing: 0,
    maxStitchLength: 4,
    staggers: 4,
    pullComp: 0,
    underlay: true,
    underlayAngle: 90,
    underlaySpacing: 0.8,
    underlayInset: 0.5,
    underlayStitchLength: 0,
    travelLength: 2,
    center: [0.5, 0.5],
    ...extra,
  }) as StitchParams;

const obj = (id: string, paths: SubPath[], stitch: StitchParams): DesignObject => ({
  id,
  name: id,
  thread: "t0",
  visible: true,
  locked: false,
  paths,
  stitch,
  trimAfter: false,
  stopAfter: false,
});
const docOf = (objects: DesignObject[], hoop = 100): StitchDocument =>
  ({
    version: 1,
    name: "specialty test",
    threads: [{ id: "t0", name: "Black", color: "#1f2a56", brand: "", code: "" }],
    objects,
    hoop: { name: `${hoop} × ${hoop} mm`, width: hoop, height: hoop },
  }) as StitchDocument;

const badNodes = (o: DesignObject) =>
  o.paths.some((p) =>
    p.nodes.some(
      (n) =>
        !Number.isFinite(n.p[0]) ||
        !Number.isFinite(n.p[1]) ||
        (n.i && (!Number.isFinite(n.i[0]) || !Number.isFinite(n.i[1]))) ||
        (n.o && (!Number.isFinite(n.o[0]) || !Number.isFinite(n.o[1]))),
    ),
  );

// All five border styles, both shapes, with and without ornaments.
const one = docOf([obj("patch", [rect(30, 30, 40, 30)], fill())]);
for (const style of ["satin", "wreath", "scroll", "geometric", "scallop"] as BorderStyle[]) {
  for (const shape of ["rect", "oval"] as BorderShape[]) {
    for (const ornaments of [false, true]) {
      const made = buildBorder(one, ["patch"], {
        style,
        shape,
        margin: 4,
        width: 3,
        thread: "t0",
        ornaments,
        repeats: 14,
      });
      check(made.objects.length > 0, `${style}/${shape}: objects are made`);
      check(!made.objects.some(badNodes), `${style}/${shape}: every node is finite`);
      check(
        made.objects.every((o) => o.paths.every((p) => p.nodes.length >= 2)),
        `${style}/${shape}: every path has points`,
      );
    }
  }
}

// Every in-the-hoop template fits a 100 mm hoop at its preset size and has a
// placement, a tack-down and a finishing rim.
const empty = docOf([]);
for (const preset of ITH_TEMPLATES) {
  const size = ithPresetSize(preset, empty, 3);
  const made = buildIth(empty, {
    template: preset.id,
    width: size.width,
    height: size.height,
    borderWidth: 3,
    thread: "",
    placement: true,
    hardware: preset.hardware,
    guideline: true,
  });
  check(made.fits, `${preset.id}: fits a 100 mm hoop`);
  check(
    made.objects.some((o) => o.name === "Placement outline"),
    `${preset.id}: has a placement line`,
  );
  check(
    made.objects.some((o) => o.name === "Tack-down line"),
    `${preset.id}: has a tack-down line`,
  );
  check(made.objects.at(-1)?.name === "Finishing satin rim", `${preset.id}: the rim is sewn last`);
  check(!made.objects.some(badNodes), `${preset.id}: every node is finite`);
  check(made.steps.length >= 4, `${preset.id}: has operator steps`);
}

// Smart reduction leaves the 0 sentinel alone; otherwise a satin explodes.
const satinDoc = docOf([obj("s", [rect(10, 10, 40, 20)], satin())]);
const reduced = planReduction(satinDoc, ["s"], { percent: 30, includeUnderlay: true });
const satinAfter = reduced.doc.objects[0].stitch as Extract<StitchParams, { type: "satin" }>;
check(reduced.changed === 1, "a satin is reduced");
check(satinAfter.maxStitchLength === 0, "a satin with no stitch limit keeps 0");
check(satinAfter.spacing > 0.4, "its cover spacing becomes sparser");

const limited = planReduction(docOf([obj("s", [rect(10, 10, 40, 20)], satin({ maxStitchLength: 8 }))]), ["s"], {
  percent: 30,
  includeUnderlay: true,
});
const limitedAfter = limited.doc.objects[0].stitch as Extract<StitchParams, { type: "satin" }>;
check(limitedAfter.maxStitchLength > 8, "a satin with a real stitch limit gets a longer one");

const fillAfter = planReduction(docOf([obj("f", [rect(10, 10, 40, 30)], fill({ underlayStitchLength: 0 }))]), ["f"], {
  percent: 20,
  includeUnderlay: true,
}).doc.objects[0].stitch as Extract<StitchParams, { type: "fill" }>;
check(fillAfter.underlayStitchLength === 0, "an unset underlay stitch length stays unset");

// Tiny-object repair enlarges about the centre, never past the max scale.
const tiny = autoFixTiny(docOf([obj("dot", [rect(20, 20, 0.8, 0.8)], fill())]), ["dot"], { minSize: 2.5, minArea: 1 });
const box = objectBounds(tiny.doc.objects[0])!;
check(near(box.w, 2.5, 1e-3) && near(box.h, 2.5, 1e-3), `a 0.8 mm dot grows to 2.5 mm (${box.w.toFixed(3)} × ${box.h.toFixed(3)})`);
check(near(box.x + box.w / 2, 20.4, 1e-3), "it grows about its own centre");

// Cap mode compresses the surface towards the crown centre.
const warped = capWarpPoint([20, 40], [50, 50], 60, 1);
check(warped[1] < 40, `a point above the centre moves towards it (${warped[1].toFixed(2)})`);
check(near(warped[0], 20), "the horizontal position is unchanged without x adjustment");

console.log(failed ? `${failed} FAILED` : "all passed");
if (failed) throw new Error(`${failed} specialty feature checks failed`);
