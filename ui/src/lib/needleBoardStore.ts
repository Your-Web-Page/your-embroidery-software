// What the needle board does to a design: sew parts with a needle, and change
// the thread colour in a needle. Shared by the needle board in Machine settings
// and the Thread section of the Properties panel, so both do the same thing.

import { useStore } from "../store";
import { uid } from "./geometry";
import { needleRecolour, recolouredThreads, threadTargets } from "./needleBoard";
import { ownMachineCopy, rememberSetup, saveMachineSetup, setupOfDesign, spoolsOf } from "./needleSetup";
import { setObjectsThread } from "./textSettle";

/**
 * Move the given objects to the needle at `index` (0-based) and make it the
 * active thread. Returns the thread id and how many objects were moved; null
 * when the machine has no such needle. A linked clone's needle goes on its
 * original, which the clone follows.
 */
export function assignToNeedle(ids: readonly string[], index: number): { threadId: string; count: number } | null {
  const s = useStore.getState();
  const before = s.doc;
  const spool = spoolsOf(setupOfDesign(before.machine.profile), before.threads)[index];
  if (!spool) return null;
  const picked = ids.filter((id) => before.objects.some((o) => o.id === id));
  const targets = threadTargets(before.objects, picked);
  const hit = before.threads.find((t) => t.color.toLowerCase() === spool.color.toLowerCase());
  let threadId = hit?.id ?? "";
  if (targets.length || !hit) {
    s.commit((d) => {
      const have = d.threads.find((t) => t.color.toLowerCase() === spool.color.toLowerCase());
      const id = have?.id ?? uid("t");
      threadId = id;
      const threads = have ? d.threads : [...d.threads, { id, name: spool.name || spool.color.toUpperCase(), color: spool.color, brand: "", code: "" }];
      return { ...d, threads, objects: targets.length ? setObjectsThread(d.objects, targets, id) : d.objects };
    });
  }
  useStore.getState().set({ activeThread: threadId });
  return { threadId, count: picked.length };
}

/**
 * Change the colour of the thread in the needle at `index` (0-based). The
 * colour is saved on the machine (a listed machine becomes a copy of your
 * own) and every design thread of the old colour changes with it, so every
 * part sewn with that needle changes colour too. Returns true when changed.
 */
export function changeNeedleColour(index: number, color: string): boolean {
  const s = useStore.getState();
  const doc = s.doc;
  const setup = setupOfDesign(doc.machine.profile);
  const spools = spoolsOf(setup, doc.threads);
  const plan = needleRecolour(spools, index, color, doc.threads);
  if (!plan) return false;
  const target = ownMachineCopy(setup, spools);
  saveMachineSetup({ ...target, threads: plan.spools });
  if (target.id !== setup.id) {
    s.commit((cur) => ({ ...cur, machine: { ...cur.machine, profile: target.id } }));
    rememberSetup(target.id);
  }
  if (!plan.recolor || !doc.threads.some((t) => t.color.toLowerCase() === plan.oldColour)) return true;
  s.commit((cur) => ({ ...cur, threads: recolouredThreads(cur.threads, plan.oldColour, plan.next) }));
  return true;
}
