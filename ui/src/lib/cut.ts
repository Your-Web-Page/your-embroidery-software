// Cutter tool: Ink/Stitch "Cut satin column", generalised.
//  • paths (running, satin centre lines, manual) are split exactly at a point
//    on the curve (de Casteljau), keeping the Bézier shape
//  • fills are cut where the drawn line runs inside them (lib/regions), into two objects

import type { DesignObject, PathNode, StitchDocument, SubPath, Vec2 } from "../types";
import { insertNode, nearestOnPaths, nearestOnSubPath, segmentPoint } from "./bezier";
import { unlinkClone } from "./clones";
import { gradientLayers, layerSetOf, rampMembers } from "./fillLayers";
import { satinRailIndices, uid } from "./geometry";
import { chordsOf, insideRegion, midOf, pointInside, regionPaths, regionsOf, splitRegion, type Region } from "./regions";
import { parentOf, withParent } from "./groups";
import { keepPins } from "./pins";
import { pruneGroups } from "./layerRows";
import { tartanLayers } from "./tartan";

/** Split sub-path `sp` at segment `seg`, parameter `t` (the curve's shape kept). */
function splitSubPath(sp: SubPath, seg: number, t: number): SubPath[] {
  const { sp: cut, index } = insertNode(sp, seg, t);
  const nodes = cut.nodes;
  const mid = nodes[index];
  const before: PathNode = { p: mid.p, ...(mid.i ? { i: mid.i } : {}) };
  const after: PathNode = { p: mid.p, ...(mid.o ? { o: mid.o } : {}) };
  if (sp.closed) {
    // opening a closed path: it starts and ends at the cut
    return [{ closed: false, nodes: [after, ...nodes.slice(index + 1), ...nodes.slice(0, index), before] }];
  }
  return [
    { closed: false, nodes: [...nodes.slice(0, index), before] },
    { closed: false, nodes: [after, ...nodes.slice(index + 1)] },
  ];
}

/** Cut a path object at the nearest point to `q`. Returns the replacement objects. */
/**
 * Cut a two-rail satin across: both rails split at matching points (the
 * clicked rail where clicked, the other rail where it comes nearest), the
 * rungs and direction guides go with the half they lie in. (Ink/Stitch
 * "Cut satin column".) Null when the object is not a two-rail satin.
 */
export function cutSatinObject(o: DesignObject, q: Vec2): DesignObject[] | null {
  if (o.stitch.type !== "satin") return null;
  const rails = o.paths.map((sp, i) => ({ sp, i })).filter((x) => x.sp.nodes.length >= 2);
  if (rails.length < 2) return null;
  // the rails as the engine picks them
  const ri = satinRailIndices(o.paths);
  if (!ri) return null;
  const [r0, r1] = [
    { sp: o.paths[ri[0]], i: ri[0] },
    { sp: o.paths[ri[1]], i: ri[1] },
  ];
  const h0 = nearestOnSubPath(o.paths[r0.i], q);
  const h1 = nearestOnSubPath(o.paths[r1.i], q);
  if (!h0 || !h1) return null;
  // the clicked rail is the nearer one; the other is cut where it is nearest to that point
  const [hitA, ia, ib] = h0.d <= h1.d ? [h0, r0.i, r1.i] : [h1, r1.i, r0.i];
  const pa = segmentPoint(o.paths[ia], hitA.seg, hitA.t);
  const hitB = nearestOnSubPath(o.paths[ib], pa);
  if (!hitB) return null;
  const pa2 = splitSubPath(o.paths[ia], hitA.seg, hitA.t);
  const pb2 = splitSubPath(o.paths[ib], hitB.seg, hitB.t);
  if (pa2.length < 2 || pb2.length < 2) return null;
  const pb = segmentPoint(o.paths[ib], hitB.seg, hitB.t);
  // which half a point belongs to: the side of the cut line it lies on, like the first half
  const firstSide = (() => {
    const ref = pa2[0].nodes[0].p;
    return Math.sign((pb[0] - pa[0]) * (ref[1] - pa[1]) - (pb[1] - pa[1]) * (ref[0] - pa[0])) || 1;
  })();
  const inFirst = (p: Vec2) => Math.sign((pb[0] - pa[0]) * (p[1] - pa[1]) - (pb[1] - pa[1]) * (p[0] - pa[0])) === firstSide;
  const mid = (sp: SubPath): Vec2 => {
    const f = sp.nodes[0].p;
    const l = sp.nodes[sp.nodes.length - 1].p;
    return [(f[0] + l[0]) / 2, (f[1] + l[1]) / 2];
  };
  const rungs = o.paths.filter((_, i) => i !== ia && i !== ib);
  const guides = o.stitch.guides ?? [];
  const half = (k: 0 | 1): DesignObject => {
    const keep = (p: Vec2) => (k === 0 ? inFirst(p) : !inFirst(p));
    const railsK = [pa2[k], pb2[k]];
    const st = { ...o.stitch, guides: guides.filter((g) => keep([(g[0][0] + g[1][0]) / 2, (g[0][1] + g[1][1]) / 2])) };
    return {
      ...o,
      id: uid(),
      name: `${o.name} ${k ? "b" : "a"}`,
      paths: [...railsK, ...rungs.filter((r) => keep(mid(r)))],
      stitch: st,
    };
  };
  return keepPins(o, [half(0), half(1)]);
}

export function cutPathObject(o: DesignObject, q: Vec2): DesignObject[] | null {
  const hit = nearestOnPaths(o.paths, q);
  if (!hit) return null;
  const sp = o.paths[hit.sp];
  const parts = splitSubPath(sp, hit.seg, hit.t);
  // a closed path opened: still one object
  if (parts.length === 1) return keepPins(o, [{ ...o, paths: o.paths.map((p, i) => (i === hit.sp ? parts[0] : p)) }]);
  const before = o.paths.slice(0, hit.sp);
  const after = o.paths.slice(hit.sp + 1);
  return keepPins(o, [
    { ...o, id: uid(), name: `${o.name} a`, paths: [...before, parts[0]] },
    { ...o, id: uid(), name: `${o.name} b`, paths: [parts[1], ...after] },
  ]);
}

/**
 * Cut a fill object along the segment a→b: only where the segment runs
 * inside the shape from edge to edge (lib/regions), so a short cut across one
 * stroke of a letter leaves its other strokes whole. The pieces and the parts
 * it doesn't cross go to two objects by the side of the line they lie on.
 * Null if the segment cuts nothing, or everything stays on one side.
 */
export function cutFillObject(o: DesignObject, a: Vec2, b: Vec2): DesignObject[] | null {
  const d: Vec2 = [b[0] - a[0], b[1] - a[1]];
  const l = Math.hypot(d[0], d[1]);
  if (l < 1e-6) return null;
  const n: Vec2 = [-d[1] / l, d[0] / l];
  const side = (p: Vec2) => (p[0] - a[0]) * d[1] - (p[1] - a[1]) * d[0];
  const left: Region[] = [];
  const right: Region[] = [];
  let cut = false;
  for (const g of regionsOf(o)) {
    const chords = chordsOf(g, a, b);
    if (!chords.length) {
      (side(pointInside(g)) >= 0 ? left : right).push(g);
      continue;
    }
    cut = true;
    for (const piece of splitRegion(g, a, b)) {
      // which side of a chord it lies on, just off the chord
      let s = 0;
      for (const c of chords) {
        const m = midOf(c[0], c[1]);
        const eps = 0.02;
        if (insideRegion(piece, [m[0] + n[0] * eps, m[1] + n[1] * eps])) s = side([m[0] + n[0], m[1] + n[1]]);
        else if (insideRegion(piece, [m[0] - n[0] * eps, m[1] - n[1] * eps])) s = side([m[0] - n[0], m[1] - n[1]]);
        if (s) break;
      }
      if (!s) s = side(pointInside(piece));
      (s >= 0 ? left : right).push(piece);
    }
  }
  if (!cut || !left.length || !right.length) return null;
  return keepPins(o, [
    { ...o, id: uid(), name: `${o.name} a`, paths: left.flatMap(regionPaths) },
    { ...o, id: uid(), name: `${o.name} b`, paths: right.flatMap(regionPaths) },
  ]);
}

/** Where the segment a→b would cut the object: the stretches inside it from edge to edge. */
export function cutChords(o: DesignObject, a: Vec2, b: Vec2): [Vec2, Vec2][] {
  return regionsOf(o).flatMap((g) => chordsOf(g, a, b));
}

/** A cut half of a layer: in the half's own gradient / tartan / blend `to` (the set was `from`). */
function intoSet(o: DesignObject, from: string, to: string): DesignObject {
  if (o.stitch.type !== "fill") return o;
  const st = o.stitch;
  return {
    ...o,
    group: o.group === from ? to : o.group,
    stitch: {
      ...st,
      ...(st.gradient?.group === from ? { gradient: { ...st.gradient, group: to } } : {}),
      ...(st.tartan?.group === from ? { tartan: { ...st.tartan, group: to } } : {}),
      ...(st.ramp?.group === from ? { ramp: { ...st.ramp, group: to } } : {}),
    },
  };
}

/** "Shape · colour 2" cut into "Shape a · colour 2" and "Shape b · colour 2". */
const halfName = (name: string, half: "a" | "b") => name.replace(/^(.*?)( · colour \d+)?$/, `$1 ${half}$2`);

/**
 * Cut the fills `targets` of `doc` along the line through a→b (the Cutter
 * tool). A gradient, tartan or colour blend is cut as one: all its layers,
 * each half a set of its own (new group, the layers numbered as before). A
 * set with a layer that isn't among `targets` (locked, hidden) is left
 * whole and counted in `left`. A linked clone cut becomes plain pieces.
 * `n`: how many shapes were cut (a set counts once).
 */
export function cutFills(doc: StitchDocument, targets: DesignObject[], a: Vec2, b: Vec2): { doc: StitchDocument; n: number; left: number } {
  const replace = new Map<string, DesignObject[]>();
  const tids = new Set(targets.map((o) => o.id));
  const seen = new Set<string>();
  let parents = doc.groupParents;
  let names = doc.groupNames;
  let n = 0;
  let left = 0;
  for (const o0 of targets) {
    const o = o0.clone ? unlinkClone(o0, doc) : o0;
    const key = layerSetOf(o);
    if (!key || o.stitch.type !== "fill") {
      const parts = cutFillObject(o, a, b);
      if (parts) {
        replace.set(o.id, parts);
        n++;
      }
      continue;
    }
    if (seen.has(key)) continue;
    seen.add(key);
    const st = o.stitch;
    const from = st.gradient?.group ?? st.tartan?.group ?? st.ramp!.group!;
    const members = st.gradient ? gradientLayers(doc, from) : st.tartan ? tartanLayers(doc, from) : rampMembers(doc, o.id);
    const cut = members.map((m) => (tids.has(m.id) ? cutFillObject(m, a, b) : null));
    if (cut.some((c) => !c)) {
      left++;
      continue;
    }
    const own = st.gradient || st.tartan ? members.some((m) => m.group === from) : false;
    const halves = (["a", "b"] as const).map((h) => ({ h, set: uid(st.gradient || st.tartan ? "g" : "blend") }));
    const pieces = halves.flatMap(({ h, set }, k) => members.map((m, i) => ({ ...intoSet(cut[i]![k], from, set), name: halfName(m.name, h) })));
    // the halves where the first layer was, each set's layers together
    replace.set(members[0].id, pieces);
    for (const m of members.slice(1)) replace.set(m.id, []);
    if (own) {
      const around = parentOf(doc, from);
      for (const { set } of halves) {
        parents = withParent(parents, set, around);
        if (doc.groupNames?.[from]) names = { ...names, [set]: doc.groupNames[from] };
      }
    }
    n++;
  }
  if (!replace.size) return { doc, n: 0, left };
  const out: StitchDocument = { ...doc, objects: doc.objects.flatMap((x) => replace.get(x.id) ?? [x]) };
  if (parents) out.groupParents = parents;
  if (names) out.groupNames = names;
  return { doc: pruneGroups(out), n, left };
}
