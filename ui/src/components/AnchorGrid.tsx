// A point on a box in one click: the nine places (the corners, the middle of
// each side and the centre) shown inside a small outline of the box, so it
// reads as the design (or the hoop). Export uses it for the needle start (on
// the design) and the stop position (in the hoop); the coordinates beside it
// stay typed by hand for anywhere else.

import type { KeyboardEvent } from "react";
import type { Box } from "../lib/geometry";
import { anchorIn, anchorOf, PIN_ANCHORS } from "../lib/pins";
import type { Vec2 } from "../types";
import { Btn } from "./ui";

const MAX_W = 104;
const MAX_H = 68;
const MIN_SIDE = 44;

/** The box drawn at its own shape, kept between the smallest and largest sizes. */
function boxSize(box: Box | null): { width: number; height: number } {
  if (!box || box.w <= 0 || box.h <= 0) return { width: 84, height: 56 };
  const ratio = box.w / box.h;
  let w = MAX_W;
  let h = w / ratio;
  if (h > MAX_H) {
    h = MAX_H;
    w = h * ratio;
  }
  if (w < MIN_SIDE) {
    w = MIN_SIDE;
    h = Math.min(MAX_H, w / ratio);
  }
  if (h < MIN_SIDE) {
    h = MIN_SIDE;
    w = Math.min(MAX_W, h * ratio);
  }
  return { width: Math.round(w), height: Math.round(h) };
}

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
  const size = boxSize(box);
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
      className={`relative shrink-0 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-3)] p-1 shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--text)_4%,transparent)] ${disabled || !box ? "opacity-50" : ""}`}
      style={size}
      role="group"
      aria-label={label}
      title={box ? `${label}: pick a corner, a side's middle or the centre` : `${label}: there is nothing to place it on yet`}
      onKeyDown={step}
    >
      <div className="grid h-full w-full grid-cols-3 grid-rows-3 place-items-center">
        {PIN_ANCHORS.map((a) => {
          const p = box ? anchorIn(box, a.id) : null;
          const on = at === a.id;
          return (
            <Btn
              key={a.id}
              type="button"
              variant={on ? "primary" : "transparent"}
              size="small"
              iconOnly
              className={`group size-5 min-w-5 rounded-[var(--r-full)] p-0 ${on ? "" : "hover:bg-[var(--bg-2)]"}`}
              aria-pressed={on}
              aria-label={p ? `${label}: ${a.label}, ${p[0].toFixed(1)}, ${p[1].toFixed(1)} mm` : `${label}: ${a.label}`}
              title={p ? `${a.label} — ${p[0].toFixed(1)}, ${p[1].toFixed(1)} mm` : a.label}
              disabled={disabled || !p}
              onClick={() => p && onPick([+p[0].toFixed(2), +p[1].toFixed(2)])}
            >
              <span
                className={`block rounded-[var(--r-full)] transition-transform ${on ? "size-2 bg-current" : "size-1.5 bg-current text-[var(--faint)] group-hover:scale-125 group-hover:text-[var(--accent)]"}`}
              />
            </Btn>
          );
        })}
      </div>
    </div>
  );
}
