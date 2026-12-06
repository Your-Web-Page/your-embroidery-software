// What Optimise may change: the labels and hints shared by the title-bar
// popover and the Stitch menu, so both offer the same steps in one order.

import type { OptimizeSteps } from "../types";

export type OptimizeStep = { id: keyof OptimizeSteps; label: string; hint: string };

/** What the order may change. */
export const ORDER_STEPS: OptimizeStep[] = [
  {
    id: "colors",
    label: "Group colours",
    hint: "Sew all the objects in one thread colour together — fewer colour changes",
  },
  {
    id: "travel",
    label: "Shortest way",
    hint: "Within each thread colour, sew the nearest object next — shorter jumps and fewer trims",
  },
  {
    id: "centerOut",
    label: "Centre out",
    hint: "Sew from the middle outwards (bottom up on caps) so the fabric is pushed to the edges instead of bunching — on by default for caps and stretchy fabrics",
  },
  {
    id: "outlines",
    label: "Outlines with their shape",
    hint: "Sew each outline right after the shape it borders, before the fabric can shift, so it lands on the edge — costs colour changes; on by default for stretchy fabrics",
  },
  {
    id: "foamLast",
    label: "3D foam last",
    hint: "Sew satins over 3D foam as late as the stacking allows — anything sewn after the foam flattens it",
  },
];

/** What it may change on the objects. */
export const OBJECT_STEPS: OptimizeStep[] = [
  {
    id: "ends",
    label: "End points",
    hint: "End each object on the side nearest the next one in its thread colour, when that saves more than 1 mm of travel. On stretchy fabrics a fill with both its start and end set keeps them: they decide which way its rows push",
  },
  {
    id: "links",
    label: "Reset moved connections",
    hint: "When reordering changes which object sews next, a Sew or Jump you set by hand goes back to Automatic",
  },
];

/** Which objects may move. */
export const SCOPE_STEPS: OptimizeStep[] = [
  {
    id: "locked",
    label: "Move locked objects",
    hint: "Let locked objects move too — when off, they keep their place and the others are reordered around them",
  },
  {
    id: "selectionOnly",
    label: "Only the selection",
    hint: "Reorder only the selected objects, among their neighbours in the sewing order",
  },
];
