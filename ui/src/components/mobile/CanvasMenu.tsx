// The canvas's small-screen menu: the view controls that used to float over the
// canvas, kept beside the zoom pill so the canvas itself stays clear. The tool
// selector is the button beside it, not a row in here.
import { MoreHorizontal, Scissors } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useAndroidBack } from "../../lib/androidBack";
import { useStore } from "../../store";
import { Menu } from "../MenuBar";
import type { MenuItem } from "../menuModel";
import { useDismiss } from "../ui";
import { FINISHED_PIECE_HINT, VIEW_MODE_OPTIONS } from "../viewModeOptions";

/** The view modes button for the zoom pill: it opens the canvas views upwards. */
export function CanvasMenu() {
  const view = useStore((s) => s.viewMode);
  const finished = useStore((s) => s.finished);
  const set = useStore((s) => s.set);
  const setViewMode = useStore((s) => s.setViewMode);
  const trigger = useRef<HTMLButtonElement>(null);
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  // the menu's focus comes back to its trigger when it closes
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && !at) trigger.current?.focus();
    wasOpen.current = !!at;
  }, [at]);
  useDismiss(!!at, () => setAt(null), [".menu", trigger]);
  // Android's Back closes the menu before it reaches the app or the tool
  useAndroidBack(() => setAt(null), !!at);

  const items: MenuItem[] = [
    ...VIEW_MODE_OPTIONS.map(({ id, label, icon, hint }) => ({
      label,
      icon,
      checked: view === id,
      hint,
      run: () => setViewMode(id),
    })),
    "-",
    {
      label: "Finished piece",
      icon: Scissors,
      checked: finished,
      disabled: view === "vector",
      disabledHint: "Switch to Stitch or Realistic view to use Finished piece",
      hint: FINISHED_PIECE_HINT,
      run: () => set({ finished: !finished }),
    },
  ];

  return (
    <>
      <button
        ref={trigger}
        className="mzoom-btn mzoom-menu"
        aria-haspopup="menu"
        aria-expanded={!!at}
        aria-label="Canvas menu — view modes"
        title="Canvas menu — view modes"
        onClick={(e) => {
          if (at) return setAt(null);
          const r = e.currentTarget.getBoundingClientRect();
          setAt({ x: r.left, y: r.top - 2 });
        }}
      >
        <MoreHorizontal size={16} />
      </button>
      {at && <Menu items={items} x={at.x} y={at.y} up onClose={() => setAt(null)} />}
    </>
  );
}
