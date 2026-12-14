// A fill and an outline on the same shape: the document changes. The app sews
// one stitch style per object, so an outline is a second object on the same
// paths, grouped with the fill — one click then picks both, and each keeps its
// own stitch settings. Pure functions on documents; the commands are in
// lib/fillOutline.

import type { DesignObject, StitchDocument, StitchParams, Vec2 } from "../types";
import { defaultFill, defaultRunning, uid } from "./geometry";
import { nextGroupName, pruneGroups } from "./layerRows";

/** The objects an "add" works on: the selection, without hidden or locked ones. */
const targets = (d: StitchDocument, ids: string[]) => d.objects.filter((o) => ids.includes(o.id) && o.visible && !o.locked);

/** The object's paths as its own copy, so the two objects never share a point. */
const copyPaths = (o: DesignObject) =>
  o.paths.map((sp) => ({
    ...sp,
    nodes: sp.nodes.map((n) => ({
      ...n,
      p: [...n.p] as Vec2,
      ...(n.i ? { i: [...n.i] as Vec2 } : {}),
      ...(n.o ? { o: [...n.o] as Vec2 } : {}),
    })),
  }));

const hasClosed = (o: DesignObject) => o.paths.some((p) => p.closed && p.nodes.length >= 3);

/** The document without object `id` (its group goes when it is left empty). */
export function withObjectRemoved(d: StitchDocument, id: string): StitchDocument {
  return pruneGroups({ ...d, objects: d.objects.filter((x) => x.id !== id) });
}

/** The document with object `id` shown or hidden. */
export function withObjectShown(d: StitchDocument, id: string, on: boolean): StitchDocument {
  return { ...d, objects: d.objects.map((x) => (x.id === id ? { ...x, visible: on } : x)) };
}

/**
 * The other half of the pair: the outline of a fill, or the fill of an outline.
 * It is in the same group and has the same shape, so a style picked for the
 * other half changes it instead of adding a second one.
 */
export function siblingOf(d: StitchDocument, o: DesignObject): DesignObject | undefined {
  const isLine = (x: DesignObject) => x.stitch.type === "running" || x.stitch.type === "satin";
  const want = o.stitch.type === "fill" ? isLine : (x: DesignObject) => x.stitch.type === "fill";
  const sameShape = (x: DesignObject) => x.paths.length === o.paths.length && x.paths.every((p, i) => p.nodes.length === o.paths[i].nodes.length);
  return d.objects.find((x) => x.id !== o.id && !!x.group && x.group === o.group && want(x) && sameShape(x));
}

/** The document with an outline added to each of `ids`, and the new outlines' ids. */
export function withOutlineAdded(d: StitchDocument, ids: string[], stitch?: StitchParams): { doc: StitchDocument; made: string[] } {
  const objects = [...d.objects];
  let groupNames = d.groupNames;
  const made: string[] = [];
  for (const o of targets(d, ids)) {
    const i = objects.findIndex((x) => x.id === o.id);
    if (i < 0) continue;
    // the pair shares a group, so one click picks the fill and the outline
    const g = o.group ?? uid("g");
    if (!o.group) {
      groupNames = { ...groupNames, [g]: nextGroupName({ ...d, groupNames }) };
      objects[i] = { ...objects[i], group: g };
    }
    // a second outline on an outline is numbered, not "outline outline"
    const isLine = o.stitch.type === "running" || o.stitch.type === "satin";
    const nth = objects.filter((x) => x.group === g && (x.stitch.type === "running" || x.stitch.type === "satin")).length;
    const outline: DesignObject = {
      id: uid(),
      name: isLine ? `${o.name} ${nth + 1}` : `${o.name} outline`,
      thread: o.thread,
      visible: true,
      locked: false,
      paths: copyPaths(o),
      stitch: stitch ?? { type: "running", ...defaultRunning(), beanRepeats: 0 },
      trimAfter: false,
      stopAfter: false,
      group: g,
    };
    objects.splice(i + 1, 0, outline);
    made.push(outline.id);
  }
  return { doc: { ...d, objects, groupNames }, made };
}

/** The document with a fill added under each of `ids` (closed paths only), and the new fills' ids. */
export function withFillAdded(d: StitchDocument, ids: string[], stitch?: StitchParams): { doc: StitchDocument; made: string[] } {
  const objects = [...d.objects];
  let groupNames = d.groupNames;
  const made: string[] = [];
  for (const o of targets(d, ids).filter(hasClosed)) {
    const i = objects.findIndex((x) => x.id === o.id);
    if (i < 0) continue;
    const g = o.group ?? uid("g");
    if (!o.group) {
      groupNames = { ...groupNames, [g]: nextGroupName({ ...d, groupNames }) };
      objects[i] = { ...objects[i], group: g };
    }
    const fill: DesignObject = {
      id: uid(),
      name: `${o.name} fill`,
      thread: o.thread,
      visible: true,
      locked: false,
      paths: copyPaths(o),
      stitch: stitch ?? { type: "fill", ...defaultFill() },
      trimAfter: false,
      stopAfter: false,
      group: g,
    };
    objects.splice(i, 0, fill);
    made.push(fill.id);
  }
  return { doc: { ...d, objects, groupNames }, made };
}
