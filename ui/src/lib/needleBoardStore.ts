// What the needle board does to a design: put each design colour on a machine
// needle, and change the thread colour in a needle. Shared by the needle board
// in Machine settings and the Needle section of the Properties panel, so both
// do the same thing.

import type { StitchDocument, Thread } from "../types";
import { useStore } from "../store";
import { uid } from "./geometry";
import { needleRecolour, partThreadIds, recolouredThreads } from "./needleBoard";
import { ownMachineCopy, rememberSetup, saveMachineSetup, setupOfDesign, spoolsOf } from "./needleSetup";

/** The threads that changed and how many parts use them. */
export interface AssignResult {
  threadIds: string[];
  count: number;
}

/**
 * Put the given design threads (colours) on the needle at `index` (0-based).
 * Every part of a colour follows its thread, and the first colour becomes the
 * active colour for new parts. Returns null when the machine has no such needle.
 */
export function assignColoursToNeedle(threadIds: readonly string[], index: number): AssignResult | null {
  const s = useStore.getState();
  const before = s.doc;
  const spools = spoolsOf(setupOfDesign(before.machine.profile), before.threads);
  if (!spools[index]) return null;
  const have = new Set(before.threads.map((t) => t.id));
  const ids = [...new Set(threadIds.filter((id) => have.has(id)))];
  if (!ids.length) return null;
  const targets = new Set(ids);
  const count = before.objects.filter((o) => partThreadIds(o).some((id) => targets.has(id))).length;
  s.commit((d) => {
    let changed = false;
    const threads = d.threads.map((t) => {
      if (!targets.has(t.id) || t.needle === index) return t;
      changed = true;
      return { ...t, needle: index };
    });
    return changed ? { ...d, threads } : d;
  });
  useStore.getState().set({ activeThread: ids[0] });
  return { threadIds: ids, count };
}

/**
 * Put the colours of the selected parts on the needle at `index` (0-based).
 * All parts of each selected colour follow it; no part's colour is changed.
 * With nothing selected, the needle becomes the active needle for new parts.
 */
export function assignToNeedle(ids: readonly string[], index: number): AssignResult | null {
  const s = useStore.getState();
  const before = s.doc;
  const spools = spoolsOf(setupOfDesign(before.machine.profile), before.threads);
  if (!spools[index]) return null;
  const picked = before.objects.filter((o) => ids.includes(o.id));
  if (!picked.length) {
    const threadId = ensureNeedleThread(index);
    return threadId ? { threadIds: [threadId], count: 0 } : null;
  }
  const have = new Set(before.threads.map((t) => t.id));
  const targetThreads = [...new Set(picked.flatMap((o) => partThreadIds(o)).filter((id) => have.has(id)))];
  if (!targetThreads.length) return { threadIds: [], count: 0 };
  return assignColoursToNeedle(targetThreads, index);
}

/** A copy of `doc` with the thread linked to machine needle `index` present. For dialog previews that must not change the design. */
export function withNeedleThread(doc: StitchDocument, index: number): { doc: StitchDocument; threadId: string } | null {
  const setup = setupOfDesign(doc.machine.profile);
  const spools = spoolsOf(setup, doc.threads);
  const spool = spools[index];
  if (!spool) return null;
  const linked = doc.threads.filter((t) => t.needle === index);
  if (linked.length) {
    const own = setup.threads[index];
    const pick = (own && linked.find((t) => t.color.toLowerCase() === own.color.toLowerCase())) || linked[0];
    return { doc, threadId: pick.id };
  }
  const threadId = uid("t");
  const t: Thread = {
    id: threadId,
    name: spool.name || spool.color.toUpperCase(),
    color: spool.color,
    brand: spool.brand ?? "",
    code: spool.code ?? "",
    needle: index,
  };
  return { doc: { ...doc, threads: [...doc.threads, t] }, threadId };
}

/** The design thread linked to machine needle `index`, created from the needle's colour when missing. A `quiet` call changes the design without a history step, for a new object that commits right after. Set `activate` false to keep the current active needle for new parts. */
export function ensureNeedleThread(index: number, quiet = false, activate = true): string | null {
  const s = useStore.getState();
  const prep = withNeedleThread(s.doc, index);
  if (!prep) return null;
  if (quiet) {
    const patch = { ...(prep.doc !== s.doc ? { doc: prep.doc } : {}), ...(activate ? { activeThread: prep.threadId } : {}) };
    if (Object.keys(patch).length) useStore.getState().set(patch);
  } else {
    if (prep.doc !== s.doc) s.commit(() => prep.doc);
    if (activate) useStore.getState().set({ activeThread: prep.threadId });
  }
  return prep.threadId;
}

/** The machine needle whose spool is closest to `color`, preferring an exact match and skipping `used` needles when possible. */
export function needleIndexForColour(color: string, used?: ReadonlySet<number>): number | null {
  const s = useStore.getState();
  const spools = spoolsOf(setupOfDesign(s.doc.machine.profile), s.doc.threads);
  if (!spools.length) return null;
  const rgb = (hex: string) => (/^#[0-9a-f]{6}$/i.test(hex) ? parseInt(hex.slice(1), 16) : 0x4a4a4a);
  const value = rgb(color);
  const base = [(value >> 16) & 255, (value >> 8) & 255, value & 255];
  const target = color.toLowerCase();
  const pick = (skip: boolean): number => {
    let best = -1;
    let bestD = Infinity;
    spools.forEach((sp, i) => {
      if (skip && used?.has(i)) return;
      const v = rgb(sp.color);
      const d = Math.hypot(((v >> 16) & 255) - base[0], ((v >> 8) & 255) - base[1], (v & 255) - base[2]);
      if (d < bestD) {
        best = i;
        bestD = d;
      }
    });
    return best;
  };
  const exact = spools.findIndex((sp, i) => !used?.has(i) && sp.color.toLowerCase() === target);
  if (exact >= 0) return exact;
  const nearest = pick(true);
  if (nearest >= 0) return nearest;
  const fallback = pick(false);
  return fallback >= 0 ? fallback : null;
}

/** The design thread linked to the machine needle closest to `color`; created silently so a new part lands on a needle. */
export function needleThreadForColour(color: string, used?: Set<number>): string | null {
  const index = needleIndexForColour(color, used);
  if (index == null) return null;
  const s = useStore.getState();
  const prep = withNeedleThread(s.doc, index);
  if (!prep) return null;
  used?.add(index);
  if (prep.doc !== s.doc) useStore.getState().set({ doc: prep.doc });
  return prep.threadId;
}

/**
 * Change the thread colour loaded in the needle at `index` (0-based). The
 * colour is saved on the machine (a listed machine becomes a copy of your
 * own). The design colour loaded in that needle changes with it; other colours
 * sharing the needle for a later rethread keep theirs. Returns true when changed.
 */
export function changeNeedleColour(index: number, color: string): boolean {
  const s = useStore.getState();
  const doc = s.doc;
  const setup = setupOfDesign(doc.machine.profile);
  const spools = spoolsOf(setup, doc.threads);
  const old = spools[index];
  const plan = needleRecolour(spools, index, color, doc.threads);
  if (!old || !plan) return false;
  const target = ownMachineCopy(setup, spools, doc.hoop);
  saveMachineSetup({ ...target, threads: plan.spools });
  const fork = target.id !== setup.id;
  const threads = recolouredThreads(doc.threads, index, plan.next, old.color);
  if (fork || threads !== doc.threads) {
    s.commit((cur) => {
      const nextThreads = recolouredThreads(cur.threads, index, plan.next, old.color);
      return {
        ...cur,
        ...(fork ? { machine: { ...cur.machine, profile: target.id } } : {}),
        ...(nextThreads !== cur.threads ? { threads: nextThreads } : {}),
      };
    });
  }
  if (fork) rememberSetup(target.id);
  return true;
}
