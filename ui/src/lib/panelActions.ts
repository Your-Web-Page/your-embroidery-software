// Showing and hiding the side panels (View ▸ Panels, Ctrl+\).

import { useSyncExternalStore } from "react";
import { useStore, type State } from "../store";

/** Width at or below which the app shows the phone shell (components/mobile).
 *  Keep in sync with the `@media (max-width: 860px)` blocks in styles/mobile.css. */
export const NARROW_PX = 860;
export const NARROW_QUERY = `(max-width: ${NARROW_PX}px)`;
export const isNarrow = () => window.matchMedia(NARROW_QUERY).matches;

/** `isNarrow()`, re-rendering when the window crosses the breakpoint. */
export function useNarrow() {
  return useSyncExternalStore(watchNarrow, isNarrow, () => false);
}

/**
 * Call `onChange` when the window crosses the breakpoint, and only then. The
 * media query's own event is the fast path; the resize listener is the
 * fallback for a window that changes width without it (an emulated viewport,
 * a slow drag of the window's edge).
 */
export function watchNarrow(onChange: () => void) {
  const mq = window.matchMedia(NARROW_QUERY);
  let narrow = mq.matches;
  const check = () => {
    if (mq.matches === narrow) return;
    narrow = mq.matches;
    onChange();
  };
  mq.addEventListener("change", check);
  window.addEventListener("resize", check);
  return () => {
    mq.removeEventListener("change", check);
    window.removeEventListener("resize", check);
  };
}

/**
 * Show or hide one side panel, and remember it: the same call serves the
 * menu, a panel's × and the handles that open a closed panel.
 */
export function setPanel(panel: "outline" | "inspector", open: boolean) {
  useStore.getState().setLayout(panel === "outline" ? { showOutline: open } : { showInspector: open });
}

/** Issue markers are drawn on the canvas while the Issues tab is in view (the desktop's Layers panel or the phone's Issues sheet). */
export const issuesShown = (s: Pick<State, "outlineTab" | "layout" | "mobileIssues">) => s.outlineTab === "issues" && (s.layout.showOutline || s.mobileIssues);

/** Hide both panels, or bring back the ones there were (Ctrl+\). */
let hidden: { showOutline: boolean; showInspector: boolean } | null = null;
export function togglePanels() {
  const s = useStore.getState();
  const { showOutline, showInspector } = s.layout;
  if (showOutline || showInspector) {
    hidden = { showOutline, showInspector };
    s.setLayout({ showOutline: false, showInspector: false });
  } else {
    s.setLayout(hidden ?? { showOutline: true, showInspector: true });
    hidden = null;
  }
}

export function showIssues() {
  useStore.getState().set({ outlineTab: "issues" });
  setPanel("outline", true);
}

export function showDesign() {
  useStore.getState().set({ inspectorTab: "design" });
  setPanel("inspector", true);
}
