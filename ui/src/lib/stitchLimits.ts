// The limits every control that sets a satin column shares, so the canvas
// tools, the context popover and the properties panel cannot disagree.

/** Satin column width (mm): the drawing tools, the inspector's field and slider, and the [ ] keys. */
export const SATIN_WIDTH = { min: 0.3, max: 15, step: 0.2 } as const;

/** Distance between a satin column's side-to-side stitches (mm). */
export const SATIN_SPACING = { min: 0.2, max: 2, step: 0.01 } as const;
