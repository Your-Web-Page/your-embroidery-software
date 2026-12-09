// The commands behind "Add an outline" and "Add a fill" in the Stitch panel:
// the document changes are in lib/fillOutlineDoc.

import { useStore } from "../store";
import type { StitchParams } from "../types";
import { defaultRunning, defaultSatin } from "./geometry";
import { withFillAdded, withObjectRemoved, withObjectShown, withOutlineAdded } from "./fillOutlineDoc";

const store = () => useStore.getState();

/**
 * Add an outline to each selected object, on its own paths, and keep the fill.
 * The outline goes right after the fill in stitch order and shares its group,
 * so a click picks both. The new outlines are selected, ready to style.
 */
export function addOutline(kind: "running" | "satin" = "running"): void {
  const s = store();
  const stitch: StitchParams =
    kind === "satin" ? { type: "satin", ...defaultSatin(), width: 2, multi: true } : { type: "running", ...defaultRunning(), beanRepeats: 0 };
  const { doc, made } = withOutlineAdded(s.doc, s.selection, stitch);
  if (!made.length) return s.toast("Select an object to give an outline", "error");
  s.commit(() => doc);
  s.select(made);
  s.toast(`Added ${made.length} outline${made.length > 1 ? "s" : ""} — the fill and the outline are grouped, so one click picks both`);
}

/** Show or hide an outline (or any object) without removing it. */
export function showOutline(id: string, on: boolean): void {
  const s = store();
  if (!s.doc.objects.some((o) => o.id === id)) return;
  s.commit((d) => withObjectShown(d, id, on));
  s.toast(on ? "Outline shown" : "Outline hidden");
}

/** Remove an outline (or any object) in one undo step. */
export function removeOutline(id: string): void {
  const s = store();
  const o = s.doc.objects.find((x) => x.id === id);
  if (!o) return;
  s.commit((d) => withObjectRemoved(d, id));
  const now = store();
  if (now.selection.includes(id)) now.select(now.selection.filter((x) => x !== id));
  now.toast(`Removed ${o.name}`);
}

/**
 * Add a fill under each selected outline, on its own closed paths. The fill
 * goes right before the outline in stitch order and shares its group, so a
 * click picks both. The new fills are selected, ready to style.
 */
export function addFill(): void {
  const s = store();
  const { doc, made } = withFillAdded(s.doc, s.selection);
  if (!made.length) return s.toast("Select a closed outline to give a fill", "error");
  s.commit(() => doc);
  s.select(made);
  s.toast(`Added ${made.length} fill${made.length > 1 ? "s" : ""} — the fill and the outline are grouped, so one click picks both`);
}
