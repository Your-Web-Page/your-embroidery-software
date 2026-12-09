// Registration crosses: the name the split gives them, the editor's screen
// marks and the colour of those marks.

import { objectBoundsCached } from "./geometry";
import type { StitchDocument, Vec2 } from "../types";

/** The name Divide for hoops gives the crosses it sews first in each section. */
export const REGISTRATION_CROSS = "Registration cross";
/** The red plus the editor draws for a cross when the sewn one is too small to read. */
export const REGISTRATION_MARK = "#d21f3c";

export interface RegistrationMark {
  at: Vec2;
  size: number;
}

/** The crosses' centres and arm size, for the editor's screen markers. */
export function registrationMarks(doc: Pick<StitchDocument, "objects">): RegistrationMark[] {
  return doc.objects.flatMap((o) => {
    if (!o.visible || o.name !== REGISTRATION_CROSS) return [];
    const b = objectBoundsCached(o);
    return b ? [{ at: [b.x + b.w / 2, b.y + b.h / 2] as Vec2, size: Math.max(b.w, b.h) / 2 }] : [];
  });
}
