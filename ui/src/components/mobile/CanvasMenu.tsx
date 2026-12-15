// The canvas's small-screen menu: the view controls that used to float over the
// canvas, kept beside the zoom pill so the canvas itself stays clear. The tool
// selector is the button beside it, not a row in here.
import { Ellipsis as MoreHorizontal, Scissors } from "@gravity-ui/icons";
import { Button } from "@heroui/react";
import { useEffect, useRef, useState } from "react";
import { useAndroidBack } from "../../lib/androidBack";
import { useStore } from "../../store";
import { Menu } from "../MenuBar";
import type { MenuItem } from "../menuModel";
import { useDismiss } from "../ui";
import { VIEW_MODE_OPTIONS } from "../viewModeOptions";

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
  useDismiss(!!at, () => setAt(null), ['[role="menu"]', trigger]);
  // Android's Back closes the menu before it reaches the app or the tool
  useAndroidBack(() => setAt(null), !!at);

  const items: MenuItem[] = [
    ...VIEW_MODE_OPTIONS.map(({ id, label, icon }) => ({
      label,
      icon,
      checked: view === id,
      hint:
        id === "vector"
          ? "Clean shapes for drawing and node editing"
          : id === "stitch"
            ? "Every stitch, as the machine sews it"
            : "Thread sheen and fabric texture",
      run: () => setViewMode(id),
    })),
    "-",
    {
      label: "Finished piece",
      icon: Scissors,
      checked: finished,
      disabled: view === "vector",
      disabledHint: "Switch to Stitch or Realistic view to use it",
      hint: "Hide jump threads and basting from the preview",
      run: () => set({ finished: !finished }),
    },
  ];

  const triggerTitle = { "data-tip": "Canvas menu — view modes" };
  return (
    <>
      <Button
        ref={trigger}
        variant="ghost"
        isIconOnly
        size="sm"
        className="size-11 shrink-0 rounded-[var(--r-sm)]"
        aria-haspopup="menu"
        aria-expanded={!!at}
        aria-label="Canvas menu — view modes"
        {...triggerTitle}
        onClick={(e) => {
          if (at) return setAt(null);
          const r = e.currentTarget.getBoundingClientRect();
          setAt({ x: r.left, y: r.top - 2 });
        }}
      >
        <MoreHorizontal width={16} height={16} />
      </Button>
      {at && <Menu items={items} x={at.x} y={at.y} up label="Canvas view" hints onClose={() => setAt(null)} />}
    </>
  );
}
