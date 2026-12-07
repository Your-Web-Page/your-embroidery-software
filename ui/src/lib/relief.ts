// Raised satin: a satin that stands off the fabric. Either it is built up from
// inner layers under the column (raised satin, after the Punch book), or it is
// sewn over a foam sheet. The satin's 3D settings and the border makers share
// these defaults; the stitches come from the core (stitches/layered3d.rs,
// stitches/foam.rs).

import type { FoamOptions, LayeredOptions } from "../types";

/** How a satin stands off the fabric. */
export type Relief = "flat" | "raised" | "foam";

/** The choices, for a segmented control: [value, label, tooltip]. */
export const RELIEF_OPTIONS: readonly (readonly [Relief, string, string])[] = [
  ["flat", "Flat", "A normal satin, flat on the fabric"],
  ["raised", "Raised", "Inner layers under the column build it up, so the edge stands off the fabric"],
  ["foam", "Raised over foam", "A stop to lay a foam sheet, then a denser satin over it: the highest edge"],
];

/** Contour passes over foam: 1 by default, 2 at most. */
export const FOAM_MAX_CONTOUR_PASSES = 2;
/** "40–50 % heavier" (Punch), read as density: 0.40 → 0.28 mm. */
export const FOAM_DENSITY_FACTOR = 1.45;
/** Inner layers of a layered 3D: 2 to 4. */
export const LAYERED3D_MIN_LAYERS = 2;
export const LAYERED3D_MAX_LAYERS = 4;
/** Each inner layer this much narrower than the next, both sides together (0.3 mm a side). */
export const LAYERED3D_SHRINK = 0.6;
/** Narrower than this, the inner layers have no room to rise (mm; the engine's own rule). */
export const RAISED_MIN_WIDTH = 6;

export const defaultFoam = (): FoamOptions => ({ contourPasses: 1, densityFactor: FOAM_DENSITY_FACTOR, caps: true });
export const defaultLayered = (): LayeredOptions => ({ layers: LAYERED3D_MIN_LAYERS, underlayZigzagSpacing: 3, shrinkPerLayer: LAYERED3D_SHRINK });

/** The 3D blocks for a relief choice: a plain satin, inner layers, or foam. */
export function reliefBlocks(relief: Relief = "flat"): { foam?: FoamOptions; layered?: LayeredOptions } {
  return relief === "raised" ? { layered: defaultLayered() } : relief === "foam" ? { foam: defaultFoam() } : {};
}
