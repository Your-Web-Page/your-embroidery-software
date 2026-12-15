// Pure needle board logic: which objects a thread change writes to, and what
// a needle colour change does to the board and the design's threads. The
// store-aware actions are in needleBoardStore.ts.

import type { DesignObject, Thread } from "../types";
import { spoolForColour, type NeedleThread } from "./needleSetup";
import { colourEdit } from "./threadTools";

/**
 * The objects a thread change writes to: a linked clone follows its original,
 * so the change goes to the original (or the clone's own id when its original
 * is gone). One target per selected object, without repeats.
 */
export function threadTargets(objects: readonly DesignObject[], ids: Iterable<string>): string[] {
  const byId = new Map(objects.map((o) => [o.id, o]));
  const out: string[] = [];
  const seen = new Set<string>();
  for (const id of ids) {
    let o = byId.get(id);
    if (!o) continue;
    for (let depth = 0; o.clone && depth < 9; depth++) {
      const src = byId.get(o.clone.of);
      if (!src || src.id === o.id) break;
      o = src;
    }
    if (!seen.has(o.id)) {
      seen.add(o.id);
      out.push(o.id);
    }
  }
  return out;
}

/**
 * The board and thread changes for a new needle colour: the new spools, the
 * old colour, the new spool, and whether the old colour's threads change (they
 * stay when another needle still holds that colour). Null when the needle is
 * missing or its colour is unchanged.
 */
export function needleRecolour(
  spools: readonly NeedleThread[],
  index: number,
  color: string,
  designThreads: readonly NeedleThread[],
): { spools: NeedleThread[]; oldColour: string; next: NeedleThread; recolor: boolean } | null {
  const old = spools[index];
  if (!old) return null;
  const next = spoolForColour(color, designThreads);
  const oldColour = old.color.toLowerCase();
  if (oldColour === next.color.toLowerCase()) return null;
  const changed = spools.map((t, k) => (k === index ? next : t));
  const recolor = !changed.some((t, k) => k !== index && t.color.toLowerCase() === oldColour);
  return { spools: changed, oldColour, next, recolor };
}

/** The design's threads after a needle moved from `oldColour` to `next`. */
export function recolouredThreads(threads: readonly Thread[], oldColour: string, next: NeedleThread): Thread[] {
  const old = oldColour.toLowerCase();
  return threads.map((t) => {
    if (t.color.toLowerCase() !== old) return t;
    const edit = colourEdit(t, next.color, t.color);
    return {
      ...t,
      color: edit.color,
      brand: edit.brand ?? t.brand,
      code: edit.code ?? t.code,
      name: next.name || next.color.toUpperCase(),
    };
  });
}
