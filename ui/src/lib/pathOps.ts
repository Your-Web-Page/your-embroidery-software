// Path commands on whole objects (the select tool): join open paths at their
// nearest ends, make a compound path from several objects and release it
// again. Pure functions on the document (the menu actions: lib/pathActions.ts).

import type { DesignObject, NodeRef, StitchDocument, SubPath } from "../types";
import { vdist } from "./bezier";
import { isRailSatin, joinNodes } from "./nodeOps";
import { pruneGroups } from "./layerRows";
import { keepPins } from "./pins";
import { uid } from "./geometry";

type End = { ref: NodeRef; p: [number, number] };

/** Objects whose paths these commands must not rewrite: a gradient's or tartan's colour layers (they share one shape) and linked clones (their paths follow the original). */
function untouchable(objs: DesignObject[]): string | null {
  if (objs.some((o) => o.clone)) return "Linked clones follow their original — unlink them first to change their paths";
  if (objs.some((o) => o.stitch.type === "fill" && (o.stitch.gradient || o.stitch.tartan)))
    return "Gradients and tartans share one shape across all their colours — remove the gradient or tartan first";
  return null;
}

/**
 * Do these objects have an end to join? Open paths do; closed shapes have
 * none, so they meet where they cross instead and the join removes the
 * shared middle (a union of what they stitch).
 */
export function joinsAtEnds(objs: DesignObject[]): boolean {
  return objs.some((o) => o.paths.some((sp) => !sp.closed && sp.nodes.length >= 2));
}

/** The ends of the open paths of an object. */
function endsOf(o: DesignObject): End[] {
  const out: End[] = [];
  o.paths.forEach((sp, si) => {
    if (sp.closed || sp.nodes.length < 2) return;
    out.push({ ref: { id: o.id, sp: si, ni: 0 }, p: sp.nodes[0].p });
    out.push({ ref: { id: o.id, sp: si, ni: sp.nodes.length - 1 }, p: sp.nodes[sp.nodes.length - 1].p });
  });
  return out;
}

/** The open paths of one object. */
const openPathsOf = (o: DesignObject) => o.paths.map((sp, si) => ({ sp, si })).filter(({ sp }) => !sp.closed && sp.nodes.length >= 2);

/**
 * Join every open path of one object into a single path, each time at the two
 * nearest ends of two different paths. One open path is left as it is (its two
 * ends are closed by the caller when that is what was asked for).
 */
function joinOpenPaths(doc: StitchDocument, id: string): StitchDocument {
  let d = doc;
  // each join takes one path in, so this runs out long before the guard
  for (let guard = 0; guard < 256; guard++) {
    const o = d.objects.find((x) => x.id === id);
    if (!o) return d;
    const ends = endsOf(o);
    let best: { a: End; b: End; dist: number } | null = null;
    for (const a of ends)
      for (const b of ends) {
        if (a.ref.sp >= b.ref.sp) continue;
        const dd = vdist(a.p, b.p);
        if (!best || dd < best.dist) best = { a, b, dist: dd };
      }
    if (!best) return d;
    const r = joinNodes(d, [best.a.ref, best.b.ref]);
    if (r.error) return d;
    d = r.doc;
  }
  return d;
}

/**
 * Join (Ctrl+J): one object with an open path closes it; several objects are
 * joined into one path, each time at the two nearest ends of different paths
 * (into the first object, in stitch order). An object that holds more than one
 * open path joins them all: the result is one path, not a few of them.
 */
export function joinObjects(doc: StitchDocument, ids: string[]): { doc: StitchDocument; error?: string } {
  const objs = doc.objects.filter((o) => ids.includes(o.id) && !o.locked);
  const no = untouchable(objs);
  if (no) return { doc, error: no };
  if (objs.some(isRailSatin)) return { doc, error: "Satin rails are joined in pairs — use the satin tool" };
  if (objs.length === 1) {
    const o = objs[0];
    const open = openPathsOf(o);
    if (!open.length) return { doc, error: "This path is already closed — there are no ends to join" };
    if (open.length === 1) {
      const sp = open[0].sp;
      return joinNodes(doc, [
        { id: o.id, sp: open[0].si, ni: 0 },
        { id: o.id, sp: open[0].si, ni: sp.nodes.length - 1 },
      ]);
    }
    return { doc: pruneGroups(joinOpenPaths(doc, o.id)) };
  }
  if (objs.length < 2) return { doc, error: "Select one open path to close, or several to join (locked objects are skipped)" };
  let d = doc;
  const into = objs[0].id;
  let left = objs.slice(1).map((o) => o.id);
  while (left.length) {
    const a = d.objects.find((o) => o.id === into)!;
    let best: { x: End; y: End; dist: number } | null = null;
    for (const id of left) {
      const b = d.objects.find((o) => o.id === id)!;
      for (const x of endsOf(a))
        for (const y of endsOf(b)) {
          const dd = vdist(x.p, y.p);
          if (!best || dd < best.dist) best = { x, y, dist: dd };
        }
    }
    if (!best) return { doc, error: "Only open paths can be joined — closed shapes have no ends to connect" };
    const r = joinNodes(d, [best.x.ref, best.y.ref]);
    if (r.error) return { doc, error: r.error };
    d = r.doc;
    // the other object is taken in once none of its open paths is left to join
    const other = d.objects.find((o) => o.id === best!.y.ref.id);
    if (!other || !endsOf(other).length) left = left.filter((id) => id !== best!.y.ref.id);
  }
  // the object they went into may hold open paths of its own: join those too
  return { doc: pruneGroups(joinOpenPaths(d, into)) };
}

/**
 * Make compound path (Ctrl+8): the paths of the selected objects become one
 * object (a fill sews the inner ones as holes), with the style of the bottom
 * one (sewn first), at its place.
 */
export function makeCompound(doc: StitchDocument, ids: string[]): { doc: StitchDocument; error?: string } {
  const objs = doc.objects.filter((o) => ids.includes(o.id) && !o.locked && !o.text);
  const no = untouchable(objs);
  if (no) return { doc, error: no };
  if (objs.length < 2) return { doc, error: "Select two or more shapes to combine (locked objects and lettering are skipped)" };
  if (objs.some(isRailSatin)) return { doc, error: "Satin columns can't be combined into one path" };
  const base = objs[0];
  const paths: SubPath[] = objs.flatMap((o) => o.paths);
  const merged: DesignObject = { ...base, paths, textGlyphs: undefined, name: base.name };
  const gone = new Set(objs.slice(1).map((o) => o.id));
  const objects = doc.objects.filter((o) => !gone.has(o.id)).map((o) => (o.id === base.id ? merged : o));
  return { doc: pruneGroups({ ...doc, objects }) };
}

/**
 * Release compound path (Ctrl+Alt+Shift+8): every path of the selected
 * objects becomes an object of its own, with the same style, in the same
 * group, in their place in stitch order.
 */
export function releaseCompound(doc: StitchDocument, ids: string[]): { doc: StitchDocument; ids: string[]; error?: string } {
  const no = untouchable(doc.objects.filter((o) => ids.includes(o.id)));
  if (no) return { doc, ids, error: no };
  const out: string[] = [];
  let changed = false;
  const objects = doc.objects.flatMap((o) => {
    if (!ids.includes(o.id) || o.locked || o.text || o.paths.length < 2 || isRailSatin(o)) {
      if (ids.includes(o.id)) out.push(o.id);
      return [o];
    }
    changed = true;
    return keepPins(
      o,
      o.paths.map((sp, k) => {
        const id = k === 0 ? o.id : uid();
        out.push(id);
        return { ...o, id, name: k === 0 ? o.name : `${o.name} ${k + 1}`, paths: [sp], textGlyphs: undefined };
      }),
    );
  });
  if (!changed) return { doc, ids, error: "Nothing to release — select an object made of several paths" };
  return { doc: { ...doc, objects }, ids: out };
}
