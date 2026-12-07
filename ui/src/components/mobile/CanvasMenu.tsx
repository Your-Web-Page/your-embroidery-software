// The canvas's small-screen menu: the drawing tools and the view controls that
// used to float over the canvas, kept beside the zoom pill so the canvas itself
// stays clear.
import { MoreHorizontal, Scissors } from "lucide-react";
import { useEffect, useRef, useState, type RefObject } from "react";
import { TOOL_ICONS } from "../../icons/toolIcons";
import { useAndroidBack } from "../../lib/androidBack";
import { useStore } from "../../store";
import { Menu } from "../MenuBar";
import type { MenuItem } from "../menuModel";
import { useDismiss } from "../ui";
import { FINISHED_PIECE_HINT, VIEW_MODE_OPTIONS } from "../viewModeOptions";
import { TOOL_INFO } from "./tools";

/** A menu button for the zoom pill, opening the tools and the canvas views upwards. */
export function CanvasMenu({ onTools, buttonRef }: { onTools: () => void; buttonRef?: RefObject<HTMLButtonElement | null> }) {
  const tool = useStore((s) => s.tool);
  const view = useStore((s) => s.viewMode);
  const finished = useStore((s) => s.finished);
  const set = useStore((s) => s.set);
  const setViewMode = useStore((s) => s.setViewMode);
  const localRef = useRef<HTMLButtonElement>(null);
  const trigger = buttonRef ?? localRef;
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  // the menu's focus comes back to its trigger; opening the drawer is the one
  // case where the sheet takes the focus instead
  const wasOpen = useRef(false);
  const opensTools = useRef(false);
  useEffect(() => {
    if (wasOpen.current && !at) {
      if (!opensTools.current) trigger.current?.focus();
      opensTools.current = false;
    }
    wasOpen.current = !!at;
  }, [at, trigger]);
  useDismiss(!!at, () => setAt(null), [".menu", trigger]);
  // Android's Back closes the menu before it reaches the app or the tool
  useAndroidBack(() => setAt(null), !!at);

  const items: MenuItem[] = [
    {
      label: `Tools — ${TOOL_INFO[tool].label}…`,
      icon: TOOL_ICONS[tool],
      hint: `Opens every drawing and editing tool; ${TOOL_INFO[tool].label} is in hand`,
      run: () => {
        opensTools.current = true;
        onTools();
      },
    },
    "-",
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
        aria-label="Canvas menu — tools and view"
        title="Canvas menu — tools and view modes"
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
