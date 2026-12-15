// Pure needle board logic: what a needle colour change does to the board and
// the design's threads, which design thread is sewn on which needle, and which
// objects a thread change writes to. The store-aware actions are in
// needleBoardStore.ts.

import type { DesignObject, StitchDocument, Thread } from "../types";
import { setupSpools, spoolForColour, type MachineSetup, type NeedleThread } from "./needleSetup";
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

/** The machine needle (0-based) a design thread is sewn on, or -1 when no needle is chosen yet. */
export function needleOfThread(t: { needle?: number } | undefined): number {
  return t && typeof t.needle === "number" && Number.isInteger(t.needle) && t.needle >= 0 ? t.needle : -1;
}

/**
 * The design threads one part sews with: its own thread and a layered 3D
 * satin's inner-layer thread. Lettering recipe and palette references are not
 * counted unless an object actually sews with them.
 */
export function partThreadIds(o: Pick<DesignObject, "thread" | "stitch">): string[] {
  const base = o.stitch?.type === "satin" ? o.stitch.layered?.baseThread : undefined;
  return base && base !== o.thread ? [o.thread, base] : [o.thread];
}

/** The design threads that parts use, in the order they first appear. */
export function usedThreadIds(doc: Pick<StitchDocument, "objects">): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const o of doc.objects) {
    for (const id of partThreadIds(o)) {
      if (!id || seen.has(id)) continue;
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

/** One colour in the design and how many parts use it. */
export interface DesignColour {
  thread: Thread;
  parts: number;
}

/** The colours the design's parts sew with, in the order they first appear. */
export function designColours(doc: Pick<StitchDocument, "objects" | "threads">): DesignColour[] {
  const byId = new Map(doc.threads.map((t) => [t.id, t]));
  const counts = new Map<string, number>();
  for (const o of doc.objects) {
    for (const id of partThreadIds(o)) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  const out: DesignColour[] = [];
  for (const [id, parts] of counts) {
    const thread = byId.get(id);
    if (thread) out.push({ thread, parts });
  }
  return out;
}

const rgbOf = (hex: string): [number, number, number] => {
  const v = /^#[0-9a-f]{6}$/i.test(hex) ? parseInt(hex.slice(1), 16) : 0x4a4a4a;
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
};

/**
 * Put every used design colour on a machine needle. With `keep`, a thread
 * already on a needle of this machine stays there. Colours that match a
 * needle's thread take that needle first, then the first free needle; a design
 * with more colours than needles shares the closest needle (the machine stops
 * so the needle can be rethreaded). Returns the same list when nothing changes.
 */
export function autoAssignNeedles(
  threads: Thread[],
  usedIds: readonly string[],
  spools: readonly { color: string }[],
  opts: { keep?: boolean } = {},
): Thread[] {
  const count = spools.length;
  if (!count) return threads;
  const byId = new Map(threads.map((t) => [t.id, t]));
  const used = usedIds.filter((id) => byId.has(id));
  const result = new Map<string, number>();
  const claimed = new Set<number>();
  if (opts.keep !== false) {
    for (const id of used) {
      const n = needleOfThread(byId.get(id));
      if (n >= 0 && n < count) {
        result.set(id, n);
        claimed.add(n);
      }
    }
  }
  for (const id of used) {
    if (result.has(id)) continue;
    const color = byId.get(id)!.color.toLowerCase();
    const n = spools.findIndex((sp, i) => !claimed.has(i) && sp.color.toLowerCase() === color);
    if (n >= 0) {
      result.set(id, n);
      claimed.add(n);
    }
  }
  for (const id of used) {
    if (result.has(id)) continue;
    let n = 0;
    while (n < count && claimed.has(n)) n++;
    if (n < count) {
      result.set(id, n);
      claimed.add(n);
    }
  }
  for (const id of used) {
    if (result.has(id)) continue;
    const [r, g, b] = rgbOf(byId.get(id)!.color);
    let best = 0;
    let bestD = Infinity;
    spools.forEach((sp, i) => {
      const [sr, sg, sb] = rgbOf(sp.color);
      const d = Math.hypot(sr - r, sg - g, sb - b);
      if (d < bestD) {
        best = i;
        bestD = d;
      }
    });
    result.set(id, best);
  }
  let changed = false;
  const out = threads.map((t) => {
    const n = result.get(t.id);
    if (n !== undefined) {
      if (t.needle === n) return t;
      changed = true;
      return { ...t, needle: n };
    }
    const before = needleOfThread(t);
    if (t.needle !== undefined && (before < 0 || before >= count)) {
      changed = true;
      const rest = { ...t };
      delete rest.needle;
      return rest;
    }
    return t;
  });
  return changed ? out : threads;
}

/** The design threads with every used colour placed on a needle of `setup`. */
export function assignNeedlesForSetup(doc: Pick<StitchDocument, "objects" | "threads">, setup: MachineSetup, keep = true): Thread[] {
  const used = usedThreadIds(doc);
  if (!used.length) return doc.threads;
  return autoAssignNeedles(doc.threads, used, setupSpools(setup), { keep });
}

/**
 * The board change for a new needle colour: the new spools and the spool the
 * needle now holds. Null when the needle is missing or its colour is unchanged.
 */
export function needleRecolour(
  spools: readonly NeedleThread[],
  index: number,
  color: string,
  designThreads: readonly NeedleThread[],
): { spools: NeedleThread[]; next: NeedleThread } | null {
  const old = spools[index];
  if (!old) return null;
  const next = spoolForColour(color, designThreads);
  if (old.color.toLowerCase() === next.color.toLowerCase()) return null;
  return { spools: spools.map((t, k) => (k === index ? next : t)), next };
}

/**
 * Move the given design threads to needle `index` and give them the colour
 * loaded in that needle (`spool`, as shown on the board before the move).
 * Other colours sharing the needle keep their own colour for a later rethread.
 */
export function assignedToNeedle(
  threads: Thread[],
  ids: Iterable<string>,
  index: number,
  spool: NeedleThread,
): Thread[] {
  const targets = new Set(ids);
  let changed = false;
  const out = threads.map((t) => {
    if (!targets.has(t.id)) return t;
    const sameColour = t.color.toLowerCase() === spool.color.toLowerCase();
    if (t.needle === index && sameColour) return t;
    changed = true;
    const edit = colourEdit(t, spool.color, t.color);
    return {
      ...t,
      needle: index,
      color: edit.color,
      brand: edit.brand ?? t.brand,
      code: edit.code ?? t.code,
      name: spool.name || spool.color.toUpperCase(),
    };
  });
  return changed ? out : threads;
}

/**
 * The design's threads after the needle at `index` moved to `next`. One
 * thread on the needle changes with it; when several design colours share a
 * needle, only the colour loaded in it (whose colour matches `from`) changes.
 */
export function recolouredThreads(threads: Thread[], index: number, next: NeedleThread, from?: string): Thread[] {
  const linked = threads.filter((t) => needleOfThread(t) === index);
  const match = from ? linked.filter((t) => t.color.toLowerCase() === from.toLowerCase()) : linked;
  const chosen = linked.length <= 1 ? linked : match.length ? match : linked.slice(0, 1);
  if (!chosen.length) return threads;
  const pick = new Set(chosen.map((t) => t.id));
  let changed = false;
  const out = threads.map((t) => {
    if (!pick.has(t.id)) return t;
    changed = true;
    const edit = colourEdit(t, next.color, t.color);
    return {
      ...t,
      color: edit.color,
      brand: edit.brand ?? t.brand,
      code: edit.code ?? t.code,
      name: next.name || next.color.toUpperCase(),
    };
  });
  return changed ? out : threads;
}
