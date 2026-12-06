import { useCallback, useEffect, useState, type RefObject } from "react";

/**
 * Marks a scroll container with the sides that still have content:
 * `data-scroll="up"`, `"down"`, `"up down"`, or no attribute when it all fits.
 *
 * Touch browsers hide their scrollbar until the finger is already dragging, so
 * a panel on a phone looks like it ends where the visible rows end. The
 * stylesheet masks or shades the marked edge instead, and it disappears at the
 * end of the list, so the cue never lies.
 *
 * Returns the ref to put on the scroller. Pass the ref the rest of the panel
 * already uses (`useSections` needs the same element) to fill both at once.
 * `axis` is `x` for a strip that scrolls sideways (up is its left edge, down
 * its right edge).
 */
export function useScrollHint<T extends HTMLElement>(ref?: RefObject<T | null>, axis: "x" | "y" = "y") {
  const [node, setNode] = useState<T | null>(null);
  const attach = useCallback(
    (el: T | null) => {
      if (ref) ref.current = el;
      setNode(el);
    },
    [ref],
  );

  useEffect(() => {
    if (!node) return;
    let frame = 0;
    const mark = () => {
      frame = 0;
      const start = axis === "x" ? node.scrollLeft : node.scrollTop;
      const span = axis === "x" ? node.clientWidth : node.clientHeight;
      const total = axis === "x" ? node.scrollWidth : node.scrollHeight;
      const up = start > 2;
      const down = start + span < total - 2;
      const value = up && down ? "up down" : up ? "up" : down ? "down" : "";
      if ((node.dataset.scroll ?? "") !== value) {
        if (value) node.dataset.scroll = value;
        else delete node.dataset.scroll;
      }
    };
    // scrolling is frequent: measure once per frame, not once per event
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(mark);
    };
    node.addEventListener("scroll", schedule, { passive: true });
    // the box changes with the window, the content without resizing it: watch
    // the rows too, so the cue clears when the list grows to the end
    const box = new ResizeObserver(mark);
    box.observe(node);
    const watched = new Set<Element>();
    const watchRows = () => {
      for (const child of watched) {
        if (node.contains(child)) continue;
        box.unobserve(child);
        watched.delete(child);
      }
      for (const child of node.children) {
        if (watched.has(child)) continue;
        box.observe(child);
        watched.add(child);
      }
    };
    watchRows();
    const content = new MutationObserver(() => {
      watchRows();
      mark();
    });
    content.observe(node, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "style", "hidden"] });
    // the first paint can still be missing its fonts, and a panel can be
    // mounted before the layout settles: mark once those are in
    const later = window.setTimeout(mark, 300);
    void document.fonts?.ready.then(mark);
    window.addEventListener("resize", schedule);
    mark();
    return () => {
      clearTimeout(later);
      cancelAnimationFrame(frame);
      node.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      box.disconnect();
      content.disconnect();
    };
  }, [node, axis]);

  return attach;
}
