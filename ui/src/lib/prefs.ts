// User preferences that outlive a design: look, hints, nudging, autosave.
// The view toggles (grid, guides, …) are remembered by the store itself.
import type { Fabric, OptimizeSteps } from "../types";
import { loadMerged, safeSetItem } from "./storage";
import { FABRICS } from "../generated/engine";

export interface Prefs {
  /** Contextual shortcut hints along the bottom. */
  hints: boolean;
  /** Arrow keys move objects by this much (mm), with Shift by `nudgeBig`. */
  nudge: number;
  nudgeBig: number;
  /** Arrow keys move selected points (node tool). */
  nodeNudge: number;
  nodeNudgeBig: number;
  /** Keep the design in the browser storage while working. */
  autosave: boolean;
  /** New points (pen, node tool) snap to existing points. */
  snapPoints: boolean;
  /** This screen's size: device pixels per mm, measured with a ruler (lib/screen). Absent: 96 dpi. */
  screenPxPerMm?: number;
  /** What Optimise may change (the flyout beside the button); missing steps: their defaults. */
  optimize?: Partial<OptimizeSteps>;
}

/** Optimise's steps when nothing is chosen: all but moving locked objects, keeping to the selection, centre out and outlines with their shape. */
export const DEFAULT_OPTIMIZE: OptimizeSteps = {
  colors: true,
  travel: true,
  foamLast: true,
  ends: true,
  links: true,
  locked: false,
  selectionOnly: false,
  centerOut: false,
  outlines: false,
};

/** Fabrics that are sewn centre out unless you choose otherwise: caps (bottom up too) and the ones that stretch (the engine's optimize.rs). */
export const CENTER_OUT_FABRICS: Fabric[] = (Object.keys(FABRICS) as Fabric[]).filter((f) => FABRICS[f].centerOut);

/** The steps Optimise takes on this fabric, with the defaults filled in: on fabrics that stretch, outlines right after their shape (the engine's optimize.rs). */
export const optimizeSteps = (p: Pick<Prefs, "optimize">, fabric?: Fabric): OptimizeSteps => ({
  ...DEFAULT_OPTIMIZE,
  centerOut: !!fabric && CENTER_OUT_FABRICS.includes(fabric),
  outlines: !!fabric && FABRICS[fabric].stretch,
  ...p.optimize,
});

/** Do these steps leave the order as it is (only the scope is ticked)? */
export const optimizesNothing = (s: OptimizeSteps) => !s.colors && !s.travel && !s.centerOut && !s.foamLast && !s.ends && !s.links && !s.outlines;

export const DEFAULT_PREFS: Prefs = {
  hints: true,
  nudge: 0.5,
  nudgeBig: 5,
  nodeNudge: 0.1,
  nodeNudgeBig: 1,
  autosave: true,
  snapPoints: true,
};

const KEY = "yes.prefs";

export function loadPrefs(): Prefs {
  return loadMerged(KEY, DEFAULT_PREFS);
}

export function savePrefs(p: Prefs) {
  safeSetItem(KEY, JSON.stringify(p));
}
