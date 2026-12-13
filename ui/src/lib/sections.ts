// One file per top-level group: the groups the design is organised in. Objects
// no group holds go into a final "Ungrouped" section, so nothing is left out.
// Pure functions on documents.

import type { StitchDocument } from "../types";
import { topGroupOf } from "./groups";
import { cleanFileName } from "./machines";

export interface DesignSection {
  /** The group's name, or "Ungrouped". */
  name: string;
  /** Its objects in sewing order. */
  ids: string[];
}

/** A file name that is safe on every system: letters, digits, dash and underscore. */
export function fileSlug(name: string): string {
  const s = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return s || "section";
}

/**
 * The design's sections, in sewing order: one per top-level group that holds a
 * visible object, then the ungrouped objects. Empty when the design has no
 * groups at all (there is nothing to split).
 */
export function designSections(doc: Pick<StitchDocument, "objects"> & Partial<Pick<StitchDocument, "groupNames" | "groupParents">>): DesignSection[] {
  const order: string[] = [];
  const ids = new Map<string, string[]>();
  const loose: string[] = [];
  for (const o of doc.objects) {
    if (!o.visible) continue;
    const g = topGroupOf(doc, o);
    if (!g) {
      loose.push(o.id);
      continue;
    }
    if (!ids.has(g)) {
      ids.set(g, []);
      order.push(g);
    }
    ids.get(g)!.push(o.id);
  }
  const out = order.map((g) => ({ name: doc.groupNames?.[g] || "Group", ids: ids.get(g)! }));
  if (loose.length && out.length) out.push({ name: "Ungrouped", ids: loose });
  return out;
}

/** The design restricted to one section: its objects only, no groups. */
export function sectionDoc(doc: StitchDocument, section: DesignSection): StitchDocument {
  const wanted = new Set(section.ids);
  return {
    ...doc,
    objects: doc.objects.filter((o) => wanted.has(o.id)),
    groupNames: undefined,
    groupParents: undefined,
  } as StitchDocument;
}

/** `design_hoop-1-top-left`: the file name shared by a section's exports. */
export function sectionFileBase(design: string, section: DesignSection): string {
  return `${cleanFileName(design) || "design"}_${fileSlug(section.name)}`;
}
