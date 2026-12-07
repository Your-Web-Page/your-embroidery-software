// Fabric presets and pull compensation: what new satins, appliqués and fills start from
// on each fabric, and the values a design can put on the ones it already has.
//
// Pull compensation is extra width sewn into a shape so the thread's pull
// does not make it finish narrower than drawn. Every fabric has a starting
// value (FABRIC_PULL, mm on each side): Wilcom EmbroideryStudio's published
// table gives 0.20 mm for cotton and drills, 0.35 mm for T-shirts and
// 0.40 mm for fleece and jumpers; the fabrics it does not list take the usual
// digitizing ranges (stable wovens 0.2, piqué 0.3–0.5, pile 0.4–0.45,
// delicate sheers 0.15, leather and vinyl none). A satin's pull compensation
// is both sides together, so its starting value is twice that; a fill's is
// each side, the unit a fill's own pull compensation uses. A design can adjust
// the value for itself (Design ▸ Fabric & thread ▸ Pull comp.); a fabric
// calibration is the starting value otherwise, and its expand is added to the
// preset's overlap.
//
//   Fabric defaults  the fabric's starting pull compensation, and automatic
//                    underlay where fills are wide enough
//   Yes              Yes's values before 0.2.1: centre-walk and automatic
//                    underlay on satins, tatami rows 0.4 mm apart, and its
//                    own pull compensation per fabric (0.2 mm on satins plus
//                    more on stretchy and pile fabrics, from published
//                    guidance: T-shirt knit 0.35 mm, fleece 0.4 mm)
//   NOVAstitch       the presets of the NOVAstitch Designer fork
//                    (effepol/NOVAstitch-designer, module e): pull
//                    compensation 1 mm on knit and piqué, 0.5 mm on fleece,
//                    none on the others; fills reach 0.4 mm under their
//                    neighbours on stretchy fabrics and caps, 0.2 mm on the
//                    others; contour underlay (0.5 mm in) on satins 2 mm and
//                    wider.
//
// Settings set by hand stay: an edit in the stitch panels records the value
// in the object's `handEdited`, and putting a preset or a calibration on the
// design's objects leaves those settings alone for as long as the object
// still holds the value (after the NOVAstitch Designer fork's nova.edited,
// presets/apply.ts). Designs saved before have no record: their values all
// follow the preset, as they did.

import type { DesignObject, Fabric, FillParams, SatinParams, StitchDocument, StitchParams } from "../types";
import { YES_NEW_FILL, INK_SATIN, INK_TATAMI } from "./inkDefaults";
import { holds, same } from "./stitchDefaults";

export type PresetSet = "yes" | "nova";

export const PRESET_SETS: { id: PresetSet | "none"; label: string; hint: string }[] = [
  {
    id: "none",
    label: "Fabric defaults",
    hint: "Wilcom's starting pull compensation for the fabric, and automatic underlay where fills are wide enough",
  },
  {
    id: "yes",
    label: "Yes (older)",
    hint: "Earlier defaults — centre-walk underlay on satins and 0.4 mm fill rows, with its own pull compensation",
  },
  {
    id: "nova",
    label: "NOVAstitch",
    hint: "Pull compensation and fill overlap tuned per fabric (more on stretchy fabrics and caps), contour underlay on satins 2 mm and wider",
  },
];

/**
 * Wilcom EmbroideryStudio's starting pull compensation per fabric, mm on each
 * side: 0.20 mm for cotton and drills, 0.35 mm for T-shirts, 0.40 mm for
 * fleece and jumpers, 0.2–0.3 mm for lettering. The fabrics it does not list
 * take the usual digitizing ranges: stable wovens and canvas 0.2, piqué 0.35,
 * pile 0.4–0.45; organza and silk 0.15 (delicate, little body); leather and
 * vinyl none, as every needle hole shows and extra width tears them. A satin's
 * own setting is both sides together (twice this); a fill's is each side.
 */
export const FABRIC_PULL: Record<Fabric, number> = {
  cotton: 0.2,
  polyester: 0.2,
  denim: 0.2,
  knit: 0.35,
  sheer: 0.15,
  felt: 0.2,
  towel: 0.45,
  cap: 0.4,
  fleece: 0.4,
  pique: 0.35,
  leather: 0,
  canvas: 0.2,
  silk: 0.15,
};

/** What a fill's pull compensation is, each side, for a satin's width added both sides together. */
const perSide = (mm: number) => +(mm / 2).toFixed(3);
const clampPull = (mm: number) => Math.max(0, Math.min(2, mm));
const YES_SATIN = { centerWalk: true, underlayAuto: true, contourInset: 0.4, zigzagUnderlayInset: 0.6 };
const YES_TATAMI = { rowSpacing: 0.4, maxStitchLength: 3, underlayInset: 0.3, underlayStitchLength: 3, underlayAuto: true };

/** Yes: pull compensation the fabric added to satins (on top of 0.2 mm, both sides together) and fills (each side, mm). */
const YES_PULL: Record<Fabric, number> = {
  cotton: 0,
  polyester: 0.1,
  denim: 0,
  knit: 0.15,
  sheer: 0.1,
  felt: 0.05,
  towel: 0.25,
  cap: 0.35,
  fleece: 0.2,
  pique: 0.15,
  leather: 0,
  canvas: 0,
  silk: 0,
};

/** NOVAstitch: pull compensation (mm across a satin; fills get the same each side) and fill overlap (mm). */
const NOVA: Record<Fabric, { pull: number; overlap: number }> = {
  cotton: { pull: 0, overlap: 0.2 },
  polyester: { pull: 0, overlap: 0.2 },
  denim: { pull: 0, overlap: 0.2 },
  knit: { pull: 1, overlap: 0.4 },
  sheer: { pull: 0, overlap: 0.4 },
  felt: { pull: 0, overlap: 0.2 },
  towel: { pull: 0, overlap: 0.4 },
  cap: { pull: 0, overlap: 0.4 },
  fleece: { pull: 0.5, overlap: 0.4 },
  pique: { pull: 1, overlap: 0.4 },
  leather: { pull: 0, overlap: 0.2 },
  canvas: { pull: 0, overlap: 0.2 },
  silk: { pull: 0, overlap: 0.2 },
};
/** NOVAstitch: satins this wide (mm) and wider get contour underlay. */
const NOVA_CONTOUR_FROM = 2;

/** Every setting a preset may set: what "Apply" puts back to Ink/Stitch's value when the preset in force doesn't set it. */
const SATIN_KEYS = ["pullComp", "centerWalk", "underlayAuto", "contourUnderlay", "contourInset", "zigzagUnderlayInset"] as const;
const FILL_KEYS = ["pullComp", "expand"] as const;
const TATAMI_KEYS = ["rowSpacing", "maxStitchLength", "underlayInset", "underlayStitchLength", "underlayAuto"] as const;

const INK: Record<string, unknown> = { ...INK_SATIN };
const INK_FILL: Record<string, unknown> = { ...INK_TATAMI, ...YES_NEW_FILL, expand: 0 };

export const presetSetOf = (doc: Pick<StitchDocument, "options">): PresetSet | undefined => doc.options?.presetSet;

/** The design's own pull compensation (mm across a satin), when it was set. */
export function ownPullComp(doc: Pick<StitchDocument, "options">): number | undefined {
  const v = doc.options?.fabricPullComp;
  return typeof v === "number" && Number.isFinite(v) ? clampPull(v) : undefined;
}

/** The fabric's (or preset's) starting pull compensation: the satin's total, the fill's each side. */
function startingPullFor(set: PresetSet | undefined, fabric: Fabric): { satin: number; fill: number } {
  if (set === "nova") return { satin: NOVA[fabric].pull, fill: NOVA[fabric].pull };
  if (set === "yes") {
    const extra = YES_PULL[fabric];
    return { satin: +(0.2 + extra).toFixed(2), fill: extra };
  }
  const side = FABRIC_PULL[fabric];
  return { satin: +(side * 2).toFixed(2), fill: side };
}

/** The design's starting pull compensation: the satin's total, the fill's each side. */
export function startingPull(doc: Pick<StitchDocument, "options" | "fabric">): { satin: number; fill: number } {
  return startingPullFor(presetSetOf(doc), doc.fabric);
}

/**
 * The pull compensation new satins, appliqués and fills start from: the design's own
 * value, else the fabric calibration's, else the fabric's (or preset's)
 * starting value. The satin's is across its width; the fill's is each side.
 */
export function pullDefaults(doc: Pick<StitchDocument, "options" | "fabric">, calibrated: Calibrated): { satin: number; fill: number } {
  const own = ownPullComp(doc);
  if (own !== undefined) return { satin: own, fill: perSide(own) };
  const start = startingPull(doc);
  return { satin: calibrated.satin?.pullComp ?? start.satin, fill: calibrated.fill?.pullComp ?? start.fill };
}

/** `cal` without its pull compensation: the design's own value replaces it. */
function withoutPull<T extends { pullComp?: number }>(cal: T | undefined): T | undefined {
  if (!cal) return cal;
  const { pullComp: _p, ...rest } = cal;
  void _p;
  return rest as T;
}

const isTatami = (st: StitchParams) => st.type === "fill" && (st.method ?? "tatami") === "tatami" && !st.gradient && !st.ramp;

/** The settings a preset may set on this stitch (none on lines, appliqué …). */
function presetKeysOf(st: StitchParams): readonly string[] {
  if (st.type === "satin") return SATIN_KEYS;
  if (st.type === "fill") return isTatami(st) ? [...FILL_KEYS, ...TATAMI_KEYS] : FILL_KEYS;
  return [];
}

/**
 * What a preset gives an object with this stitch (a satin by its width): only
 * the settings it sets. The pull compensation is the caller's (the design's,
 * a calibration's or the fabric's): `pulls.satin` is across a satin,
 * `pulls.fill` each side.
 */
export function presetValues(set: PresetSet | undefined, fabric: Fabric, st: StitchParams, pulls = startingPullFor(set, fabric)): Record<string, unknown> {
  if (st.type === "satin") {
    const preset = set === "yes" ? YES_SATIN : set === "nova" ? { contourInset: 0.5, contourUnderlay: st.width >= NOVA_CONTOUR_FROM } : {};
    return { ...preset, pullComp: pulls.satin };
  }
  if (st.type === "fill") {
    const preset = set === "yes" ? (isTatami(st) ? YES_TATAMI : {}) : set === "nova" ? { expand: NOVA[fabric].overlap } : {};
    return { ...preset, pullComp: pulls.fill };
  }
  return {};
}

/** In a few words, what the preset does on this fabric. */
export function presetSummary(set: PresetSet | undefined, fabric: Fabric): string {
  if (set === "yes") return "Yes preset: centre-walk underlay, 0.4 mm fill rows";
  if (set === "nova") {
    const n = NOVA[fabric];
    return `NOVAstitch preset: fills reach ${n.overlap} mm under their neighbours, contour underlay on satins from ${NOVA_CONTOUR_FROM} mm`;
  }
  return "";
}

type Calibrated = { satin?: Partial<SatinParams>; fill?: Partial<FillParams>; applique?: { pullComp: number } };

/** The calibration's other values on top of the preset's (its pull compensation is already in `pulls`); its expand adds to the overlap. */
function withCalibration(v: Record<string, unknown>, cal: Partial<SatinParams> | Partial<FillParams> | undefined): Record<string, unknown> {
  if (!cal) return v;
  const out: Record<string, unknown> = { ...v, ...cal };
  const exp = (cal as Record<string, unknown>).expand;
  if (typeof exp === "number" && typeof v.expand === "number") out.expand = +(v.expand + exp).toFixed(3);
  return out;
}

/** What new satins, appliqués and fills start from: the fabric's (or preset's) pull compensation, the design's own or the calibration's, and the preset's other values. */
export function newObjectDefaults(doc: Pick<StitchDocument, "options" | "fabric">, calibrated: Calibrated): Calibrated {
  const set = presetSetOf(doc);
  const pulls = pullDefaults(doc, calibrated);
  // the design's own value replaces the calibration's
  const cal = ownPullComp(doc) !== undefined ? { satin: withoutPull(calibrated.satin), fill: withoutPull(calibrated.fill) } : calibrated;
  const satin = withCalibration(presetValues(set, doc.fabric, { type: "satin", ...INK_SATIN, width: 3 } as StitchParams, pulls), cal.satin);
  const fill = withCalibration(presetValues(set, doc.fabric, { type: "fill", method: "tatami" } as StitchParams, pulls), cal.fill);
  return { satin: satin as Partial<SatinParams>, fill: fill as Partial<FillParams>, applique: { pullComp: pulls.satin } };
}

type Values = Record<string, unknown>;

/** The settings an object should hold under the preset in force (calibration on top); null: none for its stitch. An appliqué cover takes the pull compensation only. */
export function presetTarget(doc: Pick<StitchDocument, "options" | "fabric">, st: StitchParams, calibrated: Calibrated): Values | null {
  if (st.type === "applique") return { pullComp: pullDefaults(doc, calibrated).satin };
  const keys = presetKeysOf(st);
  if (!keys.length) return null;
  const base = st.type === "satin" ? INK : INK_FILL;
  const pulls = pullDefaults(doc, calibrated);
  const own = ownPullComp(doc) !== undefined;
  const cal = own ? withoutPull(st.type === "satin" ? calibrated.satin : calibrated.fill) : st.type === "satin" ? calibrated.satin : calibrated.fill;
  const v = withCalibration(presetValues(presetSetOf(doc), doc.fabric, st, pulls), cal);
  const out: Values = {};
  for (const k of keys) out[k] = k in v ? v[k] : base[k];
  // the calibration's push compensation on satins
  for (const [k, x] of Object.entries(v)) if (!(k in out)) out[k] = x;
  return out;
}

/** `o` with the values its stitch holds for `keys` recorded as set by hand (the settings a preset or calibration may set; others aren't recorded). */
export function byHand(o: DesignObject, keys: Iterable<string>): DesignObject {
  // the preset's settings, and the calibration's push compensation on satins
  const own = o.stitch.type === "satin" ? [...SATIN_KEYS, "pushComp"] : o.stitch.type === "applique" ? ["pullComp"] : presetKeysOf(o.stitch);
  const st = o.stitch as unknown as Values;
  const add = [...keys].filter((k) => own.includes(k) && ["number", "boolean"].includes(typeof st[k]));
  if (!add.length) return o;
  // a value since changed otherwise (a new stitch type, a preset reset) is no longer by hand
  return withRecord(o, [...handEditedKeys(o), ...add]);
}

/** `o` recording the values it holds for `keys` (none: no record). */
function withRecord(o: DesignObject, keys: string[]): DesignObject {
  const st = o.stitch as unknown as Values;
  const rec = Object.fromEntries(keys.map((k) => [k, st[k] as number | boolean]));
  const { handEdited: _h, ...rest } = o;
  void _h;
  return keys.length ? { ...rest, handEdited: rec } : rest;
}

/** `o` given default `values` (the Ink/Stitch defaults button): those settings are no longer set by hand, so a preset may change them again. */
export function withDefaults(o: DesignObject, values: Record<string, unknown>): DesignObject {
  return withRecord(
    { ...o, stitch: { ...o.stitch, ...values } as StitchParams },
    handEditedKeys(o).filter((k) => !(k in values)),
  );
}

/** The settings `o` holds as set by hand: recorded, and still the value set. */
export function handEditedKeys(o: DesignObject): string[] {
  const st = o.stitch as unknown as Values;
  return Object.entries(o.handEdited ?? {})
    .filter(([k, v]) => same(st[k], v))
    .map(([k]) => k);
}

/** Settings set by hand that differ from what the preset (calibration on top) gives the object: what it keeps when the preset is applied. */
export function handEditsOffPreset(
  doc: Pick<StitchDocument, "options" | "fabric">,
  o: DesignObject,
  calibrated: Calibrated,
): { key: string; value: unknown; preset: unknown }[] {
  const t = presetTarget(doc, o.stitch, calibrated);
  if (!t) return [];
  return handEditedKeys(o)
    .filter((k) => k in t && !holds(o.stitch, k, t[k]))
    .map((k) => ({ key: k, value: (o.stitch as unknown as Values)[k], preset: t[k] }));
}

export interface PresetOptions {
  /** Also the settings set by hand (they go back to the preset's values and lose their record). */
  resetHandEdits?: boolean;
  /** Only the settings the calibration measures (pull and push compensation, the fill's overlap). */
  calibrationOnly?: boolean;
}

/**
 * What putting the preset (calibration on top) on the design's unlocked
 * satins, appliqués and fills changes: per object the values it gets and the
 * records it loses, and how many values set by hand stay as they are.
 */
export function presetUpdates(doc: StitchDocument, calibrated: Calibrated, opts: PresetOptions = {}) {
  const changes = new Map<string, { values: Values; cleared: string[] }>();
  let kept = 0;
  for (const o of doc.objects) {
    let t = presetTarget(doc, o.stitch, calibrated);
    if (o.locked || !t) continue;
    if (opts.calibrationOnly) {
      const cal: Values = (o.stitch.type === "satin" || o.stitch.type === "applique" ? calibrated.satin : calibrated.fill) ?? {};
      t = Object.fromEntries(Object.entries(t).filter(([k]) => k in cal));
    }
    const hand = handEditedKeys(o).filter((k) => k in t);
    const values: Values = {};
    for (const [k, x] of Object.entries(t)) {
      if (holds(o.stitch, k, x)) continue;
      if (hand.includes(k) && !opts.resetHandEdits) kept++;
      else values[k] = x;
    }
    const cleared = opts.resetHandEdits ? hand : [];
    if (Object.keys(values).length || cleared.length) changes.set(o.id, { values, cleared });
  }
  return { changes, kept };
}

/** The satins, appliqués and fills in the design that don't hold the preset's values (with the calibration on top), the values set by hand aside unless `opts` says. */
export function objectsOffPreset(doc: StitchDocument, calibrated: Calibrated, opts: PresetOptions = {}): string[] {
  return [...presetUpdates(doc, calibrated, opts).changes.keys()];
}

/** Every unlocked satin, appliqué and fill given the preset's values (Ink/Stitch's where it sets none), the calibration on top; the values set by hand stay unless `opts` says. */
export function applyPresetToObjects(doc: StitchDocument, calibrated: Calibrated, opts: PresetOptions = {}): StitchDocument {
  const { changes } = presetUpdates(doc, calibrated, opts);
  if (!changes.size) return doc;
  return {
    ...doc,
    objects: doc.objects.map((o) => {
      const c = changes.get(o.id);
      if (!c) return o;
      const next = { ...o, stitch: { ...o.stitch, ...c.values } as StitchParams };
      return c.cleared.length
        ? withRecord(
            next,
            handEditedKeys(o).filter((k) => !c.cleared.includes(k)),
          )
        : next;
    }),
  };
}

/** The satins, appliqués and fills in the design whose pull compensation differs from the design's value (calibration on top); locked ones and, unless `resetHandEdits`, values set by hand stay out. */
export function pullUpdates(doc: StitchDocument, calibrated: Calibrated, opts: { resetHandEdits?: boolean } = {}): string[] {
  const t = pullDefaults(doc, calibrated);
  const wantOf = (st: StitchParams) => (st.type === "satin" || st.type === "applique" ? t.satin : st.type === "fill" ? t.fill : undefined);
  return doc.objects
    .filter((o) => {
      if (o.locked) return false;
      const want = wantOf(o.stitch);
      if (typeof want !== "number") return false;
      if (same((o.stitch as { pullComp?: number }).pullComp, want)) return false;
      return !!opts.resetHandEdits || !handEditedKeys(o).includes("pullComp");
    })
    .map((o) => o.id);
}

/** The design's pull compensation put on its satins, appliqués and fills, one undo step; values set by hand stay unless `resetHandEdits`. */
export function applyPullComp(doc: StitchDocument, calibrated: Calibrated, opts: { resetHandEdits?: boolean } = {}): StitchDocument {
  const ids = new Set(pullUpdates(doc, calibrated, opts));
  if (!ids.size) return doc;
  const t = pullDefaults(doc, calibrated);
  return {
    ...doc,
    objects: doc.objects.map((o) => {
      if (!ids.has(o.id)) return o;
      const want = o.stitch.type === "fill" ? t.fill : t.satin;
      return withRecord(
        { ...o, stitch: { ...o.stitch, pullComp: want } as StitchParams },
        handEditedKeys(o).filter((k) => k !== "pullComp"),
      );
    }),
  };
}

/** `objs` with the design's pull compensation on its satins, appliqués and fills (objects the engine makes: lettering, the digitizer). */
export function withPullComp<T extends DesignObject>(objs: T[], doc: Pick<StitchDocument, "options" | "fabric">, calibrated: Calibrated): T[] {
  const t = pullDefaults(doc, calibrated);
  return objs.map((o) =>
    o.stitch.type === "satin" || o.stitch.type === "applique"
      ? { ...o, stitch: { ...o.stitch, pullComp: t.satin } }
      : o.stitch.type === "fill"
        ? { ...o, stitch: { ...o.stitch, pullComp: t.fill } }
        : o,
  );
}

/** The objects `ids` with their settings set by hand (`keys` of them, else all) back to the preset's values, no longer recorded. */
export function resetHandEdits(doc: StitchDocument, ids: string[], calibrated: Calibrated, keys?: string[]): StitchDocument {
  const sel = new Set(ids);
  let changed = false;
  const objects = doc.objects.map((o) => {
    const hand = handEditedKeys(o);
    const reset = keys ? hand.filter((k) => keys.includes(k)) : hand;
    if (!sel.has(o.id) || !reset.length) return o;
    changed = true;
    const t = presetTarget(doc, o.stitch, calibrated) ?? {};
    const values = Object.fromEntries(reset.filter((k) => k in t).map((k) => [k, t[k]]));
    return withRecord(
      { ...o, stitch: { ...o.stitch, ...values } as StitchParams },
      hand.filter((k) => !reset.includes(k)),
    );
  });
  return changed ? { ...doc, objects } : doc;
}
