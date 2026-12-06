// Presets: hoops, machine profiles and settings, frames, JEF hoop codes,
// materials and stitch default sets (npm run test:match).

import { defaultFill, defaultRunning, defaultSatin } from "./geometry";
import { addGroup, addHoop, HOOPS, hoopGroupNames, hoopIndex, hoopList, hoopOf, removeGroup, removeHoop, resetHoops, updateHoop } from "./hoops";
import {
  areaFits,
  currentPreset,
  cutterFor,
  exportChecks,
  INKSTITCH_DEFAULTS,
  MACHINES,
  machineById,
  pickFrame,
  presetById,
  profileValues,
} from "./machines";
import { FABRICS, fieldShape, fieldShapeRadius, inHoop, threadWeightInfo } from "./materials";
import { holdsInkDefaults, inkChanges, inkDefaults } from "./stitchDefaults";
import { fillMethodDefaults } from "./geometry";
import type { PlanStats, StitchParams } from "../types";

let failed = 0;
const check = (ok: boolean, msg: string) => {
  console.log((ok ? "ok   " : "FAIL ") + msg);
  if (!ok) failed++;
};
const unique = (xs: string[]) => new Set(xs).size === xs.length;

// hoops
check(unique(HOOPS.map((h) => h.name)), "hoop preset names are unique");
check(
  HOOPS[hoopIndex({ name: "Janome SQ20 200 × 200 mm", width: 200, height: 200 })].name === "Janome SQ20 200 × 200 mm",
  "same-size hoops: the named one is kept",
);
check(HOOPS[hoopIndex({ name: "old name", width: 60, height: 20 })].name.startsWith("Brother S"), "renamed preset still found by size");
check(hoopIndex({ name: "?", width: 145, height: 255 }) === -1, "a rectangle does not match the Bernina oval");
const oval = HOOPS[hoopIndex({ name: "?", width: 145, height: 255, radius: 72.5 })];
check(oval?.name === "Bernina Large oval 145 × 255 mm" && hoopOf(oval).radius === 72.5, "the round-ended preset keeps its corners");
check(inHoop({ width: 100, height: 100, radius: 50 }, 50, 2) && !inHoop({ width: 100, height: 100, radius: 50 }, 5, 5), "points in a field with round ends");
check(inHoop({ width: 100, height: 100 }, 0.5, 0.5) && !inHoop({ width: 100, height: 100 }, 101, 50), "a plain rectangle keeps its corners reachable");
check(
  fieldShape({ width: 100, height: 100 }) === "square" &&
    fieldShape({ width: 100, height: 60, radius: 5 }) === "rounded" &&
    fieldShape({ width: 100, height: 60, radius: 30 }) === "oval",
  "hoop shapes: square, rounded square or oval from the field's corners",
);
check(fieldShapeRadius("rounded", 100, 60) === 5 && fieldShapeRadius("oval", 100, 60) === 30, "a shape's corner radius for the hoop's size");

// the picker's own hoops and groups (kept on the device, the bundled presets stay as they are)
const bundled = HOOPS.length;
addGroup("My frames");
addHoop({ brand: "My frames", label: "180 × 120 mm", name: "My frames 180 × 120 mm", width: 180, height: 120 });
check(hoopGroupNames().includes("My frames") && hoopList().length === bundled + 1, "a hoop and a group of your own join the picker");
check(hoopList()[hoopIndex({ name: "My frames 180 × 120 mm", width: 180, height: 120 })].name === "My frames 180 × 120 mm", "your hoop is found by name");
removeHoop("My frames 180 × 120 mm");
check(hoopList().length === bundled, "removing it takes it out again");
removeHoop(HOOPS[0].name);
check(!hoopList().some((h) => h.name === HOOPS[0].name) && hoopList().length === bundled - 1, "a bundled hoop can be put away");
removeGroup("Generic");
check(!hoopList().some((h) => h.brand === "Generic"), "putting a group away takes its hoops with it");
resetHoops();
check(hoopList().length === bundled && hoopGroupNames().includes("Generic"), "reset to default brings the bundled hoops back");

// editing a hoop: one of yours changes in place, a bundled one is replaced by your version
addGroup("Edited");
addHoop({ brand: "Edited", label: "100 × 100 mm", name: "Edited 100 × 100 mm", width: 100, height: 100 });
updateHoop("Edited 100 × 100 mm", { brand: "Edited", label: "Round 100 mm", name: "Edited Round 100 mm", width: 100, height: 100, radius: 50 });
check(
  hoopList().some((h) => h.name === "Edited Round 100 mm") && !hoopList().some((h) => h.name === "Edited 100 × 100 mm"),
  "a hoop of your own is edited in place",
);
updateHoop(HOOPS[1].name, { brand: HOOPS[1].brand, label: "Oval 130 × 180 mm", name: "Generic Oval 130 × 180 mm", width: 130, height: 180, radius: 65 });
check(
  !hoopList().some((h) => h.name === HOOPS[1].name) && hoopList().some((h) => h.name === "Generic Oval 130 × 180 mm"),
  "a bundled hoop is changed to your version",
);
check(hoopList().length === bundled + 1, "changing a bundled hoop keeps the count");
resetHoops();
check(hoopList().length === bundled && hoopList().some((h) => h.name === HOOPS[1].name), "reset puts a changed bundled hoop back");

// machine profiles and settings presets
check(unique(MACHINES.map((m) => m.id)), "machine ids are unique");
check(
  MACHINES.every((m) => m.id === "doc" || m.formats.length > 0),
  "every machine reads a format",
);
check(currentPreset({ ...INKSTITCH_DEFAULTS }).preset?.id === "inkstitch", "Ink/Stitch values are recognised");
const pr10 = presetById("brother-pr10")!;
check(pr10.values.spm === 1000 && pr10.values.colorChangeSeconds === 4, "multi-needle: rated speed, automatic colour change");
check(currentPreset({ ...pr10.values, profile: pr10.id, spm: 600 }).modified, "an edited preset shows as edited");
check(presetById("brother-m380d")!.values.spm === 400, "M380D: 400 spm embroidery");

// frames
const prof = machineById("brother-pr10");
check(pickFrame(prof, { width: 120, height: 50 })?.name === "Large 18 × 13 cm", "flat designs get a flat frame, not the cap frame");
check(pickFrame(prof, { width: 350, height: 350 })?.name === "Jumbo frame 36 × 36 cm", "a special frame when only it fits");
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
check(dst.some((c) => c.id === "nocolours"), "DST preflight says the file has no colours");
const brother = exportChecks({ ...base, cuts: { cutter: { kind: "jumps", over: 5 }, uncut: 3 } });
check(brother.some((c) => c.id === "hand-trims"), "a machine that cuts longer jumps only: the hand trims, once");
check(
  cutterFor(machineById("brother-10x10")).kind === "jumps" && cutterFor(machineById("brother-pr10")).kind === "trims",
  "Brother one-needle machines cut jumps over 5 mm, the PR cuts every trim",
);
check(profileValues(machineById("brother-10x10")).cutOver === 5, "the Brother preset sets the 5 mm trimming length");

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
