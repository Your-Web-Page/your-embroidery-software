// The commands behind "Add an outline" and "Add a fill" in the Stitch panel:
// the document changes are in lib/fillOutlineDoc.

import { useStore } from "../store";
import type { StitchParams } from "../types";
import { defaultRunning, defaultSatin } from "./geometry";
import { withFillAdded, withOutlineAdded } from "./fillOutlineDoc";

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
