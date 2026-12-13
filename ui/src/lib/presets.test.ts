// Presets: the machine profiles and settings, frames, materials and stitch
// default sets (npm run test:match).

import { defaultFill, defaultRunning, defaultSatin } from "./geometry";
import { areaFits, currentPreset, cutterFor, exportChecks, INKSTITCH_DEFAULTS, MACHINES, machineById, pickFrame, presetById, profileValues } from "./machines";
import { FABRICS, fieldShape, fieldShapeRadius, inHoop, threadWeightInfo } from "./materials";
import { STARTER_HOOP } from "./needleSetup";
import { holdsInkDefaults, inkChanges, inkDefaults } from "./stitchDefaults";
import { fillMethodDefaults } from "./geometry";
import type { PlanStats, StitchParams } from "../types";

let failed = 0;
const check = (ok: boolean, msg: string) => {
  console.log((ok ? "ok   " : "FAIL ") + msg);
  if (!ok) failed++;
};
const unique = (xs: string[]) => new Set(xs).size === xs.length;

// hoop shapes (the hoop itself belongs to the machine)
check(inHoop({ width: 100, height: 100, radius: 50 }, 50, 2) && !inHoop({ width: 100, height: 100, radius: 50 }, 5, 5), "points in a field with round ends");
check(inHoop({ width: 100, height: 100 }, 0.5, 0.5) && !inHoop({ width: 100, height: 100 }, 101, 50), "a plain rectangle keeps its corners reachable");
check(
  fieldShape({ width: 100, height: 100 }) === "square" &&
    fieldShape({ width: 100, height: 60, radius: 5 }) === "rounded" &&
    fieldShape({ width: 100, height: 60, radius: 30 }) === "oval",
  "hoop shapes: square, rounded square or oval from the field's corners",
);
check(fieldShapeRadius("rounded", 100, 60) === 5 && fieldShapeRadius("oval", 100, 60) === 30, "a shape's corner radius for the hoop's size");

// machine profiles and settings presets
check(unique(MACHINES.map((m) => m.id)), "machine ids are unique");
check(
  MACHINES.every((m) => m.id === "doc" || m.formats.length > 0),
  "every machine reads a format",
);
const jernac = machineById("jernac");
check(jernac.name === "Jernac" && jernac.needles === 1, "the starter machine is Jernac, with one needle");
check(jernac.frames.length === 0 && jernac.field.width === 0, "Jernac is checked against its hoops, not a fixed field");
check(STARTER_HOOP.width === 100 && STARTER_HOOP.height === 100 && STARTER_HOOP.radius === 50, "the starter hoop is round, 100 × 100 mm");
check(currentPreset({ ...INKSTITCH_DEFAULTS }).preset?.id === "inkstitch", "Ink/Stitch values are recognised");
const starter = presetById("jernac")!;
check(starter.values.spm === 800 && starter.values.colorChangeSeconds === 40, "Jernac: 800 spm and a rethread pause at each colour change");
check(currentPreset({ ...starter.values, profile: starter.id, spm: 600 }).modified, "an edited preset shows as edited");
check(presetById("brother-pr10") === undefined, "the old bundled machine presets are gone");

// frames
check(pickFrame(jernac, { width: 80, height: 80 }) === undefined, "a machine without frames has no frame to pick");
const round = { name: "Ø100", width: 100, height: 100, shape: "oval" };
check(areaFits(round, 80, 80, (w) => 40 / (w / 2)) && !areaFits(round, 80, 80), "round frames: by the stitches, else by the corners");

const stats = { stitches: 1000, width: 90, height: 90, colorChanges: 0 } as PlanStats;
const base = {
  machine: machineById("doc"),
  frame: null,
  stats,
  hoop: { name: "x", width: 100, height: 100 },
  outsideHoop: false,
};
const every = { kind: "trims", over: 5 } as const;
const dst = exportChecks({ ...base, cuts: { cutter: every, uncut: 0 } });
check(
  dst.some((c) => c.id === "nocolours"),
  "DST preflight says the file has no colours",
);
const brother = exportChecks({ ...base, cuts: { cutter: { kind: "jumps", over: 5 }, uncut: 3 } });
check(
  brother.some((c) => c.id === "hand-trims"),
  "a machine that cuts longer jumps only: the hand trims, once",
);
check(cutterFor(jernac).kind === "trims", "the starter machine cuts every trim");
check(profileValues(jernac).spm === 800, "the starter preset uses the Jernac speed");

// materials
check(
  FABRICS.every((f) => f.backing && f.topping && f.needle),
  "every fabric has backing, topping and needle",
);
check(
  FABRICS.filter((f) => f.confidence !== "agreed").every((f) => !!f.note),
  "disputed advice says why",
);
check(threadWeightInfo(undefined).weight === 40 && threadWeightInfo(60).minText === 3, "thread weights: No. 40 default, No. 60 letters from 3 mm");

// new objects start from Ink/Stitch's defaults; new fills differ in one measured point: automatic underlay
const satin = { type: "satin", ...defaultSatin() } as StitchParams;
check(holdsInkDefaults(satin), "a new satin holds Ink/Stitch's defaults");
const fill = { type: "fill", ...defaultFill() } as StitchParams;
check((fill as { underlayAuto?: boolean }).underlayAuto === true && !holdsInkDefaults(fill), "a new fill gets automatic underlay (not Ink/Stitch's)");
const inkFill = { ...fill, underlayAuto: false } as StitchParams;
check(holdsInkDefaults(inkFill) && (fill as { rowSpacing: number }).rowSpacing === 0.25, "otherwise a new fill holds Ink/Stitch's defaults (0.25 mm rows)");
check(inkDefaults(fill)?.maxStitchLength === 4 && inkDefaults(fill)?.underlayAuto === false, "Ink/Stitch tatami: 4 mm stitches, underlay set by hand");
for (const m of ["contour", "spiral", "guided", "circular", "meander", "cross"] as const)
  check(holdsInkDefaults({ ...inkFill, ...fillMethodDefaults(m) } as StitchParams), `switching to ${m}: Ink/Stitch's values for it`);
check(inkDefaults({ ...fill, method: "radial" } as StitchParams) === null, "no Ink/Stitch defaults for fills it lacks");
const run = { type: "running", ...defaultRunning() } as StitchParams;
check(holdsInkDefaults(run), "a new line holds Ink/Stitch's defaults");
const edited = { ...satin, centerWalk: true, pullComp: 0.2 } as StitchParams;
check(!holdsInkDefaults(edited) && inkChanges(edited).includes("centre-walk underlay off"), "an edited satin lists what the defaults would change");

console.log(failed ? `${failed} FAILED` : "all passed");
if (failed) throw new Error(`${failed} preset checks failed`);
