// Overlays the canvas works out from the document: the GL view of a transform
// being dragged.

import type { StitchDocument } from "../types";
import { type Mat } from "../lib/geometry";

/** The GL view of a drag transform: which objects (by index) and the matrix; the mask is kept while the set is the same. */
export let liveMask: { key: string; n: number; mask: Uint8Array } | null = null;
export function liveFrame(doc: StitchDocument, live: { ids: string[]; m: Mat } | null) {
  if (!live) return null;
  const key = live.ids.join(",");
  if (!liveMask || liveMask.key !== key || liveMask.n !== doc.objects.length) {
    const ids = new Set(live.ids);
    const mask = new Uint8Array(doc.objects.length);
    doc.objects.forEach((o, i) => {
      if (ids.has(o.id)) mask[i] = 255;
    });
    liveMask = { key, n: doc.objects.length, mask };
  }
  return { key, mask: liveMask.mask, m: live.m };
}
