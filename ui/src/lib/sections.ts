// One file per top-level group: the groups the design is organised in. Objects
// no group holds go into a final "Ungrouped" section, so nothing is left out.
// Pure functions on documents.

import type { StitchDocument } from "../types";
import { boxCentre, objectBounds } from "./geometry";
import { topGroupOf } from "./groups";
import { cleanFileName } from "./machines";

/** The name of the crosshair a section starts sewing on, if it has one. */
export const SECTION_CROSSHAIR = "Start crosshair";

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

/**
 * Where a section's file begins: the needle starts on the section's **start
 * crosshair**, the first thing it sews. The alignment crosshair in the gap is
 * only for the laser, so the file does not start there. Null when the section
 * has no start crosshair (crosshairs off, or a section too small to hold one):
 * then the file starts as the origin says.
 */
export function startAt(doc: StitchDocument, section: DesignSection): [number, number] | null {
  for (const id of section.ids) {
    const o = doc.objects.find((x) => x.id === id);
    if (o?.name !== SECTION_CROSSHAIR) continue;
    const b = objectBounds(o);
    if (b) return boxCentre(b);
  }
  return null;
}

/**
 * The design restricted to one section: its objects only, no groups. A section
 * with a start crosshair also begins the needle there (startAt).
 */
export function sectionDoc(doc: StitchDocument, section: DesignSection): StitchDocument {
  const wanted = new Set(section.ids);
  const start = startAt(doc, section);
  return {
    ...doc,
    objects: doc.objects.filter((o) => wanted.has(o.id)),
    groupNames: undefined,
    groupParents: undefined,
    ...(start ? { options: { ...(doc.options ?? {}), origin: start } } : {}),
  } as StitchDocument;
}

/** `design_hoop-1-top-left`: the file name shared by a section's exports. */
export function sectionFileBase(design: string, section: DesignSection): string {
  return `${cleanFileName(design) || "design"}_${fileSlug(section.name)}`;
}
