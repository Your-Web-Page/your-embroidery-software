// Embroidery machine profiles: the formats the machine reads, its data limits
// and how fast it stitches. Limits are either documented (a hard error) or
// user-reported (a warning). "Generic (design hoop)" checks against the
// design's own hoop. A machine's hoops and needles are set up on the device
// (lib/needleSetup), not in the profile.
//
// The profiles double as settings presets for the design (Design ▸
// Machine): speed and the trim / colour-change times for the estimates, next
// to Ink/Stitch's defaults (what a new design starts with).

import type { DstWriteOptions, ExportOptions, MachineSettings, PlanStats } from "../types";
import { cutterOf, DEFAULT_CUT_OVER, type Cutter } from "./cuts";
import { exportFormatInfo } from "./exportPolicy";

export interface Frame {
  id: string;
  name: string;
  /** mm, as the frame is mounted (width × height). */
  width: number;
  height: number;
  /** Round / oval frames: the field is the ellipse inside width × height. */
  shape?: "oval";
  /** A special-purpose frame (cap, cylinder, sleeve, clamp …) or one that
   *  needs an accessory: never picked automatically. */
  note?: string;
}

export interface Limit {
  value: number;
  /** Where the number comes from. */
  source: string;
  /** Documented by the manufacturer (error) or user-reported (warning). */
  documented: boolean;
}

export interface MachineProfile {
  id: string;
  name: string;
  brand: string;
  /** What it is for (models). */
  models: string;
  /** Formats the machine reads, preferred first. */
  formats: string[];
  /** Largest embroidery field (mm). */
  field: { width: number; height: number };
  frames: Frame[];
  /** Needles: 1 = you rethread at every colour change. */
  needles?: number;
  /** Rated top embroidery speed (stitches per minute). */
  speed?: { spm: number; source: string };
  maxStitches?: Limit;
  maxColorChanges?: Limit;
  /** File names: Brother machines hide names with other characters. */
  fileNames?: "brother";
  notes?: string;
}

/**
 * The thread cutter of a machine (see lib/cuts.ts). Brother and Baby Lock
 * one-needle machines cut a jump only when it is longer than their "jump
 * stitch trimming" length, 5 mm by default (5–50 mm; Brother manuals); the
 * others cut at every trim command.
 */
export function cutterFor(m: MachineProfile): Cutter {
  if ((m.brand === "Brother" || m.brand === "Baby Lock") && (m.needles ?? 1) === 1) return { kind: "jumps", over: DEFAULT_CUT_OVER };
  return { kind: "trims", over: DEFAULT_CUT_OVER };
}

/**
 * No machine is bundled: every machine is one you add on this device. The
 * generic profile is what a design with no machine is checked against.
 */
export const MACHINES: MachineProfile[] = [
  {
    id: "doc",
    name: "Generic (design hoop)",
    brand: "",
    models: "Checks against the hoop set in the document",
    formats: ["pes", "dst", "jef", "exp", "vp3", "xxx"],
    field: { width: 0, height: 0 },
    frames: [],
  },
];
// ---- settings presets -----------------------------------------------------

export type MachineValues = Omit<MachineSettings, "profile">;

export interface SettingsPreset {
  id: string;
  name: string;
  group: string;
  hint: string;
  values: MachineValues;
}

/**
 * Ink/Stitch's defaults, what a new design starts with: minimum jump stitch length 3 mm and minimum stitch length
 * 0.1 mm (lib/utils/settings.py), lock stitches on, 12.1 mm the longest DST
 * stitch pystitch writes, and the print preview's estimate defaults
 * (700 spm, 10 s per trim and colour change).
 */
/** The DST writer's defaults: the trim run, its size, the end marker and padding. */
export const DST_DEFAULTS = { trimJumps: 3, trimSize: 0.2, terminator: false, pad: false } as const;

export const INKSTITCH_DEFAULTS: MachineValues = {
  trimDistance: 3,
  ties: true,
  minStitch: 0.1,
  maxStitch: 12.1,
  spm: 700,
  trimSeconds: 10,
  colorChangeSeconds: 10,
  dstTrimJumps: DST_DEFAULTS.trimJumps,
  dstTrimSize: DST_DEFAULTS.trimSize,
};

/**
 * The DST writer settings of a design's machine: the four fields the DST writer
 * takes, from the design's settings, with the editor's defaults for the ones a
 * design leaves out. Every DST path (Export, the DST workshop, large designs)
 * reads them here, so they cannot drift apart.
 */
export function dstWriteOptions(m: Pick<MachineSettings, "dstTrimJumps" | "dstTrimSize" | "dstTerminator" | "dstPad">): DstWriteOptions {
  return {
    trimJumps: m.dstTrimJumps ?? DST_DEFAULTS.trimJumps,
    trimSize: m.dstTrimSize ?? DST_DEFAULTS.trimSize,
    terminator: m.dstTerminator ?? DST_DEFAULTS.terminator,
    pad: m.dstPad ?? DST_DEFAULTS.pad,
  };
}

/** The same settings under the export options' names (the engine's export call). */
export function dstExportOptions(
  m: Pick<MachineSettings, "dstTrimJumps" | "dstTrimSize" | "dstTerminator" | "dstPad">,
): Pick<ExportOptions, "dstTrimJumps" | "dstTrimSize" | "dstTerminator" | "dstPad"> {
  const w = dstWriteOptions(m);
  return { dstTrimJumps: w.trimJumps, dstTrimSize: w.trimSize, dstTerminator: w.terminator, dstPad: w.pad };
}

/** Typical speed of a single-needle machine whose rated speed is unknown. */
const TYPICAL_SPM = 800;

/**
 * Settings for a machine: its rated speed; a one-needle machine needs you to
 * rethread at every colour change (~40 s) and trims in ~6 s, a multi-needle
 * one changes colour (~4 s) and trims (~3 s) by itself.
 */
export function profileValues(m: MachineProfile): MachineValues {
  const multi = (m.needles ?? 1) > 1;
  const cut = cutterFor(m);
  return {
    ...(cut.kind !== "trims" ? { cutter: cut.kind, cutOver: cut.over } : {}),
    trimDistance: 3,
    ties: true,
    minStitch: 0.3,
    maxStitch: 12.1,
    spm: m.speed?.spm ?? TYPICAL_SPM,
    trimSeconds: multi ? 3 : 6,
    colorChangeSeconds: multi ? 4 : 40,
    // Tajima-style commercial heads commonly expect a five-jump trim run; the
    // single-needle machines use the interchange three-jump convention.
    dstTrimJumps: m.brand === "Commercial" ? 5 : DST_DEFAULTS.trimJumps,
    dstTrimSize: DST_DEFAULTS.trimSize,
  };
}

export const SETTINGS_PRESETS: SettingsPreset[] = [
  {
    id: "inkstitch",
    name: "Ink/Stitch",
    group: "General",
    hint: "Ink/Stitch defaults, which every new design starts with: 0.1 mm shortest stitch, 3 mm jumps, 700 stitches/min and 10 s per trim or colour change.",
    values: INKSTITCH_DEFAULTS,
  },
  ...MACHINES.filter((m) => m.id !== "doc").map((m) => ({
    id: m.id,
    name: m.name,
    group: m.brand,
    hint: m.models,
    values: profileValues(m),
  })),
];

export const presetById = (id?: string) => SETTINGS_PRESETS.find((p) => p.id === id);

const KEYS = Object.keys(INKSTITCH_DEFAULTS) as (keyof MachineValues)[];
const sameCutter = (a: MachineValues, b: MachineValues) => {
  const [x, y] = [cutterOf(a), cutterOf(b)];
  return x.kind === y.kind && (x.kind !== "jumps" || x.over === y.over);
};
export const sameValues = (a: MachineValues, b: MachineValues) => KEYS.every((k) => a[k] === b[k]) && sameCutter(a, b);

/** The preset the design's settings come from (by id, else by equal values) and whether they were changed since. */
export function currentPreset(m: MachineSettings): {
  preset?: SettingsPreset;
  modified: boolean;
} {
  const byId = presetById(m.profile);
  if (byId) return { preset: byId, modified: !sameValues(m, byId.values) };
  const byValues = SETTINGS_PRESETS.find((p) => p.group === "General" && sameValues(m, p.values));
  return { preset: byValues, modified: false };
}

export const machineById = (id: string) => MACHINES.find((m) => m.id === id) ?? MACHINES[0];

/** Brother: file names with letters, digits, "-" and "_" only (others are hidden on the machine). */
export function cleanFileName(name: string, rule?: "brother"): string {
  const base = name.trim() || "design";
  if (rule !== "brother") return base.replace(/[\\/:*?"<>|]+/g, "_");
  const ascii = base.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
  const clean = ascii
    .replace(/\s+/g, "_")
    .replace(/[^A-Za-z0-9_-]+/g, "")
    .replace(/_+/g, "_")
    .replace(/^[_-]+|[_-]+$/g, "");
  return clean || "design";
}

export type CheckLevel = "ok" | "warn" | "error";
export interface ExportCheck {
  id: string;
  level: CheckLevel;
  title: string;
  detail: string;
}

const fmtMm = (w: number, h: number) => `${w.toFixed(1)} × ${h.toFixed(1)} mm`;

/** Everything that would make the machine reject or misplace the export. */
/** How far the design reaches into a w × h ellipse it is centred in (≤ 1 = inside). */
export type OvalReach = (w: number, h: number) => number;

interface Area {
  name: string;
  width: number;
  height: number;
  shape?: string;
}

/** Does a w × h design fit the area (oval areas: by its stitches, else its corners)? */
export function areaFits(a: Area, w: number, h: number, reach?: OvalReach): boolean {
  if (w > a.width + 1e-6 || h > a.height + 1e-6) return false;
  if (a.shape !== "oval") return true;
  return reach ? reach(a.width, a.height) <= 1.001 : (w / a.width) ** 2 + (h / a.height) ** 2 <= 1.001;
}

/**
 * The frame to suggest: the smallest everyday rectangular frame that fits,
 * then a round one, then a special frame that fits (Jumbo, wide cap …),
 * else the largest everyday frame.
 */
export function pickFrame(m: MachineProfile, size?: { width: number; height: number } | null, reach?: OvalReach): Frame | undefined {
  const everyday = m.frames.filter((f) => !f.note);
  const fits = (f: Frame) => !!size && areaFits(f, size.width, size.height, reach);
  return (
    everyday.find((f) => f.shape !== "oval" && fits(f)) ??
    everyday.find(fits) ??
    m.frames.find(fits) ??
    everyday.filter((f) => f.shape !== "oval").at(-1) ??
    m.frames.at(-1)
  );
}

export function exportChecks(opts: {
  machine: MachineProfile;
  frame: Frame | null;
  stats: PlanStats | null | undefined;
  hoop: { name: string; width: number; height: number; shape?: string };
  outsideHoop: boolean;
  /** Oval frames / hoops: the design's reach (from its stitches). */
  reach?: OvalReach;
  /** The machine's thread cutter and the trims it leaves uncut. */
  cuts?: { cutter: Cutter; uncut: number };
  /** The machine format the file will be written in (DST, PES, …). */
  format?: string;
  /** The editor is still planning the design's stitches. */
  planning?: boolean;
  /** The last plan failed (the engine's message). */
  planError?: string | null;
  /** A dry run through the chosen writer failed (e.g. a PES limit). */
  formatError?: string | null;
}): ExportCheck[] {
  const { machine, frame, stats, hoop } = opts;
  const out: ExportCheck[] = [];
  if (!stats?.stitches) {
    out.push(
      opts.planning
        ? {
            id: "planning",
            level: "ok",
            title: "Planning stitches…",
            detail: "The engine is working out the stitches; the checks will follow.",
          }
        : {
            id: "empty",
            level: "error",
            title: "No stitches",
            detail: "The design has nothing to stitch yet.",
          },
    );
  }
  if (opts.planError) {
    out.push({
      id: "plan-error",
      level: "error",
      title: "The stitch plan failed",
      detail: opts.planError,
    });
  }
  if (!stats?.stitches) return out;
  const [w, h] = [stats.width, stats.height];
  // The chosen file format against the machine's own list (the generic profile
  // does not know one machine's formats).
  if (opts.format && machine.id === "doc" && opts.format !== "dst") {
    out.push({
      id: "format-generic",
      level: "warn",
      title: `No machine selected for .${opts.format.toUpperCase()}`,
      detail:
        "The generic profile does not know which formats your machine reads. DST is read by nearly every machine; choose your machine, or check the file before sewing.",
    });
  } else if (opts.format && machine.id !== "doc" && !machine.formats.includes(opts.format)) {
    out.push({
      id: "format",
      level: "warn",
      title: `The ${machine.name} may not read .${opts.format.toUpperCase()}`,
      detail: `It lists ${machine.formats.map((f) => `.${f.toUpperCase()}`).join(", ")}. DST is read by nearly every machine; pick one of the machine's formats unless you know it reads this one.`,
    });
  }
  if (opts.formatError) {
    out.push({
      id: "format-writer",
      level: "error",
      title: "The chosen format cannot hold this design",
      detail: `${opts.formatError} Choose another format, such as DST.`,
    });
  }
  // frame / field
  const area: Area =
    frame ??
    (machine.field.width === 0
      ? {
          name: hoop.name + " hoop",
          width: hoop.width,
          height: hoop.height,
          shape: hoop.shape,
        }
      : {
          name: "embroidery field",
          width: machine.field.width,
          height: machine.field.height,
        });
  const oval = area.shape === "oval";
  const fits = areaFits(area, w, h, opts.reach);
  const fitsRotated = areaFits(area, h, w, opts.reach && ((W, H) => opts.reach!(H, W)));
  const where = oval ? `the ${Math.abs(area.width - area.height) < 0.01 ? "round" : "oval"} ${fmtMm(area.width, area.height)}` : fmtMm(area.width, area.height);
  if (fits)
    out.push({
      id: "size",
      level: "ok",
      title: "Fits the " + area.name,
      detail: `${fmtMm(w, h)} in ${where} · centred in the frame by default`,
    });
  else if (fitsRotated)
    out.push({
      id: "size",
      level: "warn",
      title: "Fits only turned by 90°",
      detail: `${fmtMm(w, h)} — rotate the design (or on the machine) for the ${area.name}`,
    });
  else if (oval && w <= area.width + 1e-6 && h <= area.height + 1e-6)
    out.push({
      id: "size",
      level: "error",
      title: "Outside the " + area.name,
      detail: `${fmtMm(w, h)} fits the box but reaches past the edge of ${where}`,
    });
  else
    out.push({
      id: "size",
      level: "error",
      title: "Larger than the " + area.name,
      detail: `${fmtMm(w, h)} in ${fmtMm(area.width, area.height)} — the machine rejects or ignores it`,
    });
  if (frame?.note)
    out.push({
      id: "frame",
      level: "ok",
      title: `Special frame: ${frame.note}`,
      detail: `${frame.name} — hoop the item as the manual shows`,
    });
  // jumps the machine doesn't cut stay on the fabric (drawn as thread)
  const cuts = opts.cuts;
  const n = (k: number) => `${k} jump${k === 1 ? "" : "s"}`;
  if (cuts && cuts.uncut > 0 && cuts.cutter.kind === "none")
    out.push({
      id: "hand-trims",
      level: "warn",
      title: `${n(cuts.uncut)} to snip by hand`,
      detail:
        "Without a thread cutter these jumps stay on the fabric as loose threads (shown in the preview) — snip them after sewing, or as you go where the hoop could catch them",
    });
  else if (cuts && cuts.uncut > 0 && cuts.cutter.kind === "jumps")
    out.push({
      id: "hand-trims",
      level: "warn",
      title: `${n(cuts.uncut)} the machine won't cut`,
      detail: `The machine cuts only jumps longer than ${cuts.cutter.over} mm, so these stay as loose threads — lower its jump trimming length or snip them by hand`,
    });
  if (frame && machine.field.width && (w > machine.field.width || h > machine.field.height))
    out.push({
      id: "field",
      level: "error",
      title: "Larger than the machine's field",
      detail: `${fmtMm(machine.field.width, machine.field.height)} at most`,
    });
  if (opts.outsideHoop)
    out.push({
      id: "hoop",
      level: "warn",
      title: "Outside the design hoop",
      detail: `Parts of the design are outside the ${hoop.name} hoop in the editor (the export is centred in the frame by default)`,
    });
  // limits
  const lim = (id: string, label: string, value: number, l?: Limit) => {
    if (!l) return;
    if (value > l.value)
      out.push({
        id,
        level: l.documented ? "error" : "warn",
        title: `${value.toLocaleString()} ${label} (limit ${l.value.toLocaleString()})`,
        detail: l.documented ? `Documented: ${l.source}` : l.source,
      });
    else
      out.push({
        id,
        level: "ok",
        title: `${value.toLocaleString()} ${label}`,
        detail: `Limit ${l.value.toLocaleString()} (${l.documented ? "documented" : "user-reported"})`,
      });
  };
  lim("stitches", "stitches", stats.stitches, machine.maxStitches);
  lim("colours", "colour changes", stats.colorChanges, machine.maxColorChanges);
  // The file's colour behaviour comes from the format table, not a guess:
  // PES/JEF store a table colour, VP3/XXX/TBF the exact thread, DST/EXP/U01 none.
  if (!opts.format || exportFormatInfo(opts.format).colors === "none") {
    out.push({
      id: "nocolours",
      level: "warn",
      title: "No colours in the file",
      detail: "The machine stops at every change; load the threads in the order listed below",
    });
  }
  return out;
}
