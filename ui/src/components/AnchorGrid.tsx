// A point on a box in one click: the nine places (the corners, the middle of
// each side and the centre) as a 3 × 3 picker. Export uses it for the needle
// start (on the design) and the stop position (in the hoop); the coordinates
// beside it stay typed by hand for anywhere else.

import type { KeyboardEvent } from "react";
import type { Box } from "../lib/geometry";
import { anchorIn, anchorOf, PIN_ANCHORS } from "../lib/pins";
import type { Vec2 } from "../types";
import { Btn } from "./ui";

export function AnchorGrid({
  value,
  box,
  onPick,
  label,
  disabled,
}: {
  /** The point now set, to light its place; a point of your own lights none. */
  value: Vec2 | undefined;
  /** The design's (or the hoop's) box, in the same coordinates as `value`. */
  box: Box | null;
  onPick: (p: Vec2) => void;
  /** What the point is for, read out to a screen reader. */
  label: string;
  /** Nothing to put the point on yet (no selection). */
  disabled?: boolean;
}) {
  const at = box && value ? anchorOf(value, box) : null;
  // arrow keys walk the 3 × 3 grid, so a point is one key away from the next
  const step = (e: KeyboardEvent<HTMLDivElement>) => {
    const by: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 };
    const n = by[e.key];
    if (!n) return;
    const buttons = [...e.currentTarget.querySelectorAll("button")].filter((b) => !b.disabled);
    const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const col = i % 3;
    // stay in the row: ← on the left edge and → on the right one do nothing
    if ((n === -1 && col === 0) || (n === 1 && col === 2)) return;
    const next = buttons[i + n];
    if (!next) return;
    e.preventDefault();
    next.focus();
  };
  return (
    <div
      className="inline-grid w-fit grid-cols-3 gap-1"
      role="group"
      aria-label={label}
      title={box ? `${label}: a corner, side or the centre` : `${label}: there is nothing to place it on yet`}
      onKeyDown={step}
    >
      {PIN_ANCHORS.map((a) => {
        const p = box ? anchorIn(box, a.id) : null;
        return (
          <Btn
            key={a.id}
            type="button"
            variant={at === a.id ? "primary" : "secondary"}
            size="small"
            iconOnly
            className="size-6 p-0"
            aria-pressed={at === a.id}
            aria-label={p ? `${label}: ${a.label}, ${p[0].toFixed(1)}, ${p[1].toFixed(1)} mm` : `${label}: ${a.label}`}
            title={p ? `${a.label} — ${p[0].toFixed(1)}, ${p[1].toFixed(1)} mm` : a.label}
            disabled={disabled || !p}
            onClick={() => p && onPick([+p[0].toFixed(2), +p[1].toFixed(2)])}
          >
            <span className="block size-1.5 rounded-[var(--r-full)] bg-current" />
          </Btn>
        );
      })}
    </div>
  );
}
