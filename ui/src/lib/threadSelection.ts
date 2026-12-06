// Selecting a thread's objects: one action for the bottom-bar swatch, the
// crosshair in Thread colours and the Threads menu command.

import { useStore } from "../store";

/** Select every object sewn in `threadId` and make that thread active. */
export function selectThreadObjects(threadId: string): number {
  const s = useStore.getState();
  const ids = s.doc.objects.filter((o) => o.thread === threadId).map((o) => o.id);
  s.select(ids);
  s.set({ activeThread: threadId });
  return ids.length;
}
