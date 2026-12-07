// Fabric presets: off by default, Yes's and NOVAstitch's values per fabric,
// the calibration on top, putting them on a design's objects, and the values
// set by hand that stay (npm run test:match).

import type { DesignObject, Fabric, StitchDocument, StitchParams, SubPath } from "../types";
import { INK_SATIN, INK_TATAMI } from "./inkDefaults";
import {
  applyPresetToObjects,
  applyPullComp,
  byHand,
  FABRIC_PULL,
  handEditedKeys,
  handEditsOffPreset,
  newObjectDefaults,
  objectsOffPreset,
  presetUpdates,
  presetValues,
  pullDefaults,
  pullUpdates,
  resetHandEdits,
  startingPull,
  withPullComp,
  withDefaults,
} from "./fabricPresets";
import { defaultApplique, setFabricDefaults } from "./geometry";

let failed = 0;
const check = (ok: boolean, msg: string) => {
  if (!ok) {
    failed++;
    console.log("FAIL", msg);
  } else console.log("ok  ", msg);
};
const near = (a: unknown, b: number) => typeof a === "number" && Math.abs(a - b) < 1e-6;
const line: SubPath = { closed: false, nodes: [{ p: [0, 0] }, { p: [20, 0] }] };
const satin = (width: number): StitchParams => ({ type: "satin", method: "satin", width, swapRails: false, reverse: false, ...INK_SATIN }) as StitchParams;
const tatami = (): StitchParams => ({ type: "fill", method: "tatami", angle: 0, ...INK_TATAMI }) as StitchParams;
const obj = (id: string, stitch: StitchParams, extra: Partial<DesignObject> = {}): DesignObject =>
  ({ id, name: id, thread: "t", visible: true, locked: false, paths: [line], stitch, trimAfter: false, stopAfter: false, ...extra }) as DesignObject;
const docOf = (fabric: Fabric, presetSet?: "yes" | "nova", objects: DesignObject[] = []) =>
  ({
    version: 1,
    objects,
    threads: [],
    fabric,
    hoop: { name: "", width: 100, height: 100 },
    options: presetSet ? { presetSet } : undefined,
  }) as unknown as StitchDocument;

// every fabric starts from its own pull compensation
for (const fabric of Object.keys(FABRIC_PULL) as Fabric[]) {
  const d = newObjectDefaults(docOf(fabric), {});
  check(near(d.satin?.pullComp, FABRIC_PULL[fabric] * 2), `no preset: ${fabric} satins start at ${FABRIC_PULL[fabric] * 2} mm across`);
  check(near(d.fill?.pullComp, FABRIC_PULL[fabric]), `no preset: ${fabric} fills get ${FABRIC_PULL[fabric]} mm each side`);
}
check(
  near(FABRIC_PULL.cotton, 0.2) && near(FABRIC_PULL.knit, 0.35) && near(FABRIC_PULL.fleece, 0.4) && near(FABRIC_PULL.leather, 0),
  "the table keeps Wilcom's cotton, T-shirt, fleece and leather values, each side",
);
check(
  near(newObjectDefaults(docOf("cotton"), {}).satin?.pullComp, 0.4) && near(newObjectDefaults(docOf("cotton"), {}).fill?.pullComp, 0.2),
  "Wilcom's 0.20 mm each side: 0.40 mm across a cotton satin, 0.20 mm each side of its fills",
);
check(near(newObjectDefaults(docOf("knit"), { satin: { pullComp: 0.3 } }).satin?.pullComp, 0.3), "no preset: a calibration still gives its pull compensation");

// Yes
const f = newObjectDefaults(docOf("knit", "yes"), {});
check(near(f.satin?.pullComp, 0.35) && f.satin?.centerWalk === true, "Yes on knit: satins 0.35 mm pull compensation, centre-walk underlay");
check(near(f.fill?.pullComp, 0.15) && near(f.fill?.rowSpacing, 0.4), "Yes on knit: fills 0.15 mm each side, 0.4 mm rows");
check(near(newObjectDefaults(docOf("cotton", "yes"), {}).satin?.pullComp, 0.2), "Yes on cotton: 0.2 mm on satins");
check(!("rowSpacing" in presetValues("yes", "cotton", { ...tatami(), method: "contour" } as StitchParams)), "Yes: row spacing only on tatami");

// NOVAstitch
const n = newObjectDefaults(docOf("knit", "nova"), {});
check(
  near(n.satin?.pullComp, 1) && n.satin?.contourUnderlay === true && near(n.satin?.contourInset, 0.5),
  "NOVAstitch on knit: 1 mm pull compensation, contour underlay 0.5 mm in",
);
check(near(n.fill?.pullComp, 1) && near(n.fill?.expand, 0.4), "NOVAstitch on knit: fills 1 mm each side, 0.4 mm overlap");
check(presetValues("nova", "knit", satin(1.5)).contourUnderlay === false, "NOVAstitch: no contour underlay on satins under 2 mm");
check(near(newObjectDefaults(docOf("cotton", "nova"), {}).fill?.expand, 0.2), "NOVAstitch on cotton: 0.2 mm overlap");

// the calibration on top
const c = newObjectDefaults(docOf("knit", "nova"), { satin: { pullComp: 0.4 }, fill: { pullComp: 0.3, expand: -0.1 } as never });
check(near(c.satin?.pullComp, 0.4) && near(c.fill?.pullComp, 0.3), "a calibration's pull compensation replaces the preset's");
check(near(c.fill?.expand, 0.3), "a calibration's expand adds to the preset's overlap");

// the objects already in a design
const objs = [
  obj("s", satin(3)),
  obj("t", tatami()),
  obj("r", { type: "running", length: 2.5, tolerance: 0.2, repeats: 1, beanRepeats: 0 } as StitchParams),
  obj("l", satin(3), { locked: true }),
];
const nova = docOf("pique", "nova", objs);
check(objectsOffPreset(nova, {}).join() === "s,t", "the satin and the fill differ from the preset; lines and locked objects don't count");
const applied = applyPresetToObjects(nova, {});
const st = (d: StitchDocument, id: string) => d.objects.find((o) => o.id === id)!.stitch as unknown as Record<string, unknown>;
check(near(st(applied, "s").pullComp, 1) && st(applied, "s").contourUnderlay === true, "applied: the satin holds the preset's values");
check(near(st(applied, "t").expand, 0.4) && near(st(applied, "t").rowSpacing, 0.25), "applied: the fill gets the overlap and keeps Ink/Stitch's rows");
check(near(st(applied, "l").pullComp, 0), "a locked object stays as it is");
check(!objectsOffPreset(applied, {}).length && applyPresetToObjects(applied, {}) === applied, "applied twice: nothing more to do");
const back = applyPresetToObjects({ ...applied, options: undefined }, {});
check(
  near(st(back, "s").pullComp, FABRIC_PULL.pique * 2) && st(back, "s").contourUnderlay === false && near(st(back, "t").expand, 0),
  "back to no preset: the fabric's pull compensation again",
);

// values set by hand stay
const handDoc = (presetSet: "yes" | "nova", fabric: Fabric = "pique") => {
  const s = byHand({ ...obj("s", satin(3)), stitch: { ...satin(3), pullComp: 0.6, centerWalk: true } as StitchParams }, ["pullComp", "centerWalk", "width"]);
  return docOf(fabric, presetSet, [s, obj("s2", satin(3)), obj("t", tatami())]);
};
const h = handDoc("nova");
const obOf = (d: StitchDocument, id: string) => d.objects.find((o) => o.id === id)!;
check(
  JSON.stringify(obOf(h, "s").handEdited) === JSON.stringify({ pullComp: 0.6, centerWalk: true }),
  "an edit by hand records the value; settings no preset sets (width) aren't recorded",
);
check(byHand(obj("r", { type: "running", length: 2 } as StitchParams), ["length"]).handEdited === undefined, "lines: nothing to record");
const up = presetUpdates(h, {});
check(up.changes.size === 3 && up.kept === 2, "NOVAstitch on piqué: three objects to update, two values set by hand kept");
const kept = applyPresetToObjects(h, {});
check(
  near(st(kept, "s").pullComp, 0.6) && st(kept, "s").centerWalk === true && st(kept, "s").contourUnderlay === true,
  "applied: the values set by hand stay, the others follow the preset",
);
check(near(st(kept, "s2").pullComp, 1), "applied: the satin not changed by hand gets the preset's pull compensation");
check(handEditedKeys(obOf(kept, "s")).join() === "pullComp,centerWalk", "applied: the record stays");
check(
  handEditsOffPreset(kept, obOf(kept, "s"), {})
    .map((e) => `${e.key} ${e.value}/${e.preset}`)
    .join() === "pullComp 0.6/1,centerWalk true/false",
  "what the panel marks: the settings set by hand that differ from the preset",
);
check(
  objectsOffPreset(kept, {}).length === 0 && objectsOffPreset(kept, {}, { resetHandEdits: true }).join() === "s",
  "after: only the hand edits are off the preset",
);
const all = applyPresetToObjects(h, {}, { resetHandEdits: true });
check(near(st(all, "s").pullComp, 1) && obOf(all, "s").handEdited === undefined, "Update all: the preset's values and no record");
const one = resetHandEdits(kept, ["s"], {}, ["pullComp"]);
check(near(st(one, "s").pullComp, 1) && handEditedKeys(obOf(one, "s")).join() === "centerWalk", "a reset of one setting: the preset's value, the other stays");
const both = resetHandEdits(kept, ["s"], {});
check(st(both, "s").centerWalk === false && obOf(both, "s").handEdited === undefined, "a reset of the object: all back to the preset");
check(resetHandEdits(kept, ["s2"], {}) === kept, "an object without hand edits: nothing to reset");
// the Ink/Stitch defaults button: its values aren't set by hand, a preset may change them again
const inked = withDefaults(obOf(kept, "s"), { pullComp: INK_SATIN.pullComp, contourUnderlay: false });
check(
  near((inked.stitch as unknown as Record<string, number>).pullComp, INK_SATIN.pullComp) && handEditedKeys(inked).join() === "centerWalk",
  "defaults: put on and no longer by hand; the other hand edit stays",
);
// a value changed otherwise (a new stitch type, a style) is no longer by hand
const restyled = { ...obOf(kept, "s"), stitch: { ...obOf(kept, "s").stitch, pullComp: 0.2 } as StitchParams };
check(handEditedKeys(restyled).join() === "centerWalk", "a value changed since is no longer by hand");
check(
  JSON.stringify(byHand(restyled, ["contourInset"]).handEdited) === JSON.stringify({ centerWalk: true, contourInset: 0.5 }),
  "the next edit drops it from the record",
);
// older designs have no record: everything follows the preset, as before
const old = docOf("pique", "nova", [obj("s", { ...satin(3), pullComp: 0.6 } as StitchParams)]);
check(near(st(applyPresetToObjects(old, {}), "s").pullComp, 1), "no record: the preset's values, as before");
// locked objects stay
check(!presetUpdates(docOf("pique", "nova", [obj("l", satin(3), { locked: true })]), {}).changes.size, "locked: left alone");
// the calibration's values only, on top of the preset, hand edits kept
const cal = { satin: { pullComp: 0.45, pushComp: 0.3 }, fill: { pullComp: 0.2, expand: 0.1 } as never };
const c2 = applyPresetToObjects(h, cal, { calibrationOnly: true });
check(
  near(st(c2, "s2").pullComp, 0.45) && near(st(c2, "s2").pushComp, 0.3) && st(c2, "s2").contourUnderlay === false,
  "calibration: its values only, not the rest of the preset",
);
check(near(st(c2, "t").expand, 0.5) && near(st(c2, "t").pullComp, 0.2), "calibration: the fill's expand on the preset's overlap");
check(near(st(c2, "s").pullComp, 0.6), "calibration: a value set by hand stays");

// the design's own pull compensation, and the values on the objects already there
const pullDoc = (fabric: Fabric, objects: DesignObject[], own?: number) =>
  ({ ...docOf(fabric, undefined, objects), options: own === undefined ? undefined : { fabricPullComp: own } }) as unknown as StitchDocument;
const pullObjs = [obj("a", satin(3)), obj("b", tatami()), obj("l", satin(3), { locked: true })];
const pd = pullDoc("knit", pullObjs);
check(near(startingPull(pd).satin, 0.7), "knit's satins start at 0.70 mm across, Wilcom's 0.35 mm each side");
check(pullUpdates(pd, {}).join() === "a,b", "objects at 0 differ from the fabric's value; the locked one is left out");
const pulled = applyPullComp(pd, {});
check(near(st(pulled, "a").pullComp, 0.7) && near(st(pulled, "b").pullComp, 0.35), "applied: a satin gets both sides together, a fill 0.35 mm each side");
check(near(st(pulled, "l").pullComp, 0), "a locked object stays as it is");
check(applyPullComp(pulled, {}) === pulled, "applied twice: nothing more to do");
const handPull = byHand({ ...obj("h", satin(3)), stitch: { ...satin(3), pullComp: 0.9 } as StitchParams }, ["pullComp"]);
const hd = pullDoc("knit", [handPull]);
check(
  pullUpdates(hd, {}).length === 0 && near(st(applyPullComp(hd, {}, { resetHandEdits: true }), "h").pullComp, 0.7),
  "a value set by hand stays until a reset",
);
const ownDoc = pullDoc("knit", [obj("a", satin(3))], 0.6);
check(
  near(pullDefaults(ownDoc, {}).satin, 0.6) && near(pullDefaults(ownDoc, { satin: { pullComp: 0.3 }, fill: { pullComp: 0.2 } as never }).satin, 0.6),
  "the design's own value wins over the fabric and a calibration",
);
check(
  near(newObjectDefaults(ownDoc, { satin: { pullComp: 0.3 }, fill: { pullComp: 0.2 } as never }).fill?.pullComp, 0.3),
  "the design's own value also sets the fills, not the calibration's",
);
const made = withPullComp([obj("a", satin(3)), obj("b", tatami())], pullDoc("fleece", []), {});
check(
  near(st({ objects: made } as StitchDocument, "a").pullComp, 0.8) && near(st({ objects: made } as StitchDocument, "b").pullComp, 0.4),
  "objects the engine made get the fabric's values (0.40 mm each side on fleece)",
);
const appl = (pullComp: number): StitchParams => ({ type: "applique", pullComp }) as StitchParams;
check(
  near(newObjectDefaults(pullDoc("knit", []), {}).applique?.pullComp, 0.7) &&
    near(st({ objects: withPullComp([obj("ap", appl(0))], pullDoc("knit", []), {}) } as StitchDocument, "ap").pullComp, 0.7),
  "appliqué covers get the satin's pull compensation too",
);
const applHand = byHand(obj("ap", appl(0.5)), ["pullComp"]);
check(
  handEditedKeys(applHand).join() === "pullComp" && !pullUpdates(pullDoc("knit", [applHand]), {}).length,
  "an appliqué cover's pull compensation set by hand stays",
);
const applReset = resetHandEdits(pullDoc("knit", [applHand]), ["ap"], {});
check(
  near(st(applReset, "ap").pullComp, 0.7) && !handEditedKeys(obOf(applReset, "ap")).length,
  "reset: an appliqué cover goes back to the fabric's pull compensation",
);
setFabricDefaults(() => newObjectDefaults(docOf("knit"), {}));
check(near(defaultApplique().pullComp, 0.7), "a new appliqué cover starts from the satin's pull compensation");
setFabricDefaults(() => ({}));

console.log(failed ? `${failed} FAILED` : "all passed");
if (failed) throw new Error(`${failed} fabric preset checks failed`);
