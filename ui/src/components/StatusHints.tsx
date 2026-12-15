// The keys and clicks of the current situation along the bottom: what the
// active tool does now, and — while Shift,
// Ctrl or Alt is held — what that modifier changes.

import { HandPointDown, HandPointUp, SlidersVertical } from "@gravity-ui/icons";
import { useEffect, useState } from "react";
import { useStore } from "../store";

/** One hint: its keys (mouse: LMB, RMB, MMB, Wheel, Drag) and what it does. */
type Hint = [string[], string];

const mod = typeof navigator !== "undefined" && /Mac/.test(navigator.platform) ? "⌘" : "Ctrl";

function hintsFor(s: ReturnType<typeof useStore.getState>): Hint[] {
  if (s.dialog)
    return [
      [["Esc"], "Close"],
      [["Drag"], "Move by the title bar"],
    ];
  if (s.refEdit)
    return [
      [["Drag"], "Move picture"],
      [["Drag", "corner"], "Scale"],
      [["Shift", "Drag"], "Scale freely"],
      [["Drag", "knob"], "Rotate"],
      [["Shift", "Drag", "knob"], "Rotate in 15° steps"],
      [["Arrows"], "Nudge"],
      [["Enter"], "Done"],
      [["Del"], "Remove picture"],
    ];
  if (s.anim.index != null)
    return [
      [["Drag", "timeline"], "Scrub"],
      [["Click", "object"], "Select · Shift adds"],
      [["Ctrl", "Wheel"], "Zoom"],
      [["←", "→"], "One stitch"],
      [["Shift", "←", "→"], "Colour block"],
      [["Home", "End"], "Start · end"],
      [["Esc"], "Close"],
      [["LMB"], "Back to editing"],
    ];
  if (s.editingText)
    return [
      [["Type"], "Edit the text"],
      [["Enter"], "New line"],
      [["Esc"], "Finish"],
      [["Drag", "handles"], "Arch · spacing"],
    ];
  const sel = s.selection.length;
  switch (s.tool) {
    case "select":
      return sel
        ? [
            [["Drag"], "Move"],
            [["Alt", "Drag"], "Move a copy"],
            [["Shift", "LMB"], "Add / remove"],
            [["Ctrl", "LMB"], "Pick inside a group"],
            [["Drag", "corner"], "Scale"],
            [["Shift", "Drag", "corner"], "Keep proportions"],
            [["Alt", "Drag", "corner"], "Scale from the centre"],
            [["Ctrl", "Drag", "side"], "Skew"],
            [["Drag", "outside corner"], "Rotate"],
            [["Shift", "Drag", "outside corner"], "Rotate in 15° steps"],
            [["Ctrl", "Drag"], "Ignore smart guides"],
            [["DblClick"], "Edit nodes"],
            [["Arrows"], `Nudge ${s.prefs.nudge} mm`],
            [["Shift", "Arrows"], `Nudge ${s.prefs.nudgeBig} mm`],
            [["[", "]"], "Fill angle · satin width"],
            [["Del"], "Delete"],
            [[mod, "D"], "Duplicate"],
            [[mod, "G"], "Group"],
          ]
        : [
            [["LMB"], "Select"],
            [["Drag"], "Box select"],
            [["Shift", "LMB"], "Add to selection"],
            [["Ctrl", "LMB"], "Pick inside a group"],
            [["DblClick", "picture"], "Adjust a reference picture"],
            [[mod, "A"], "Select all"],
          ];
    case "node":
      if (!sel)
        return [
          [["LMB"], "Choose a shape to edit"],
          [["Esc"], "Back to select"],
        ];
      return s.nodeSel.length
        ? [
            [["Drag"], `Move ${s.nodeSel.length} point${s.nodeSel.length > 1 ? "s" : ""}`],
            [["Shift", "Drag"], "Straight only"],
            [["Ctrl", "Drag"], "Ignore snapping"],
            [["Shift", "LMB"], "Add / remove a point"],
            [["Shift", "Drag"], "Box: add points"],
            [["Alt", "Drag"], "Box: remove points"],
            [["Arrows"], `Nudge ${s.prefs.nodeNudge} mm`],
            [["Shift", "Arrows"], `Nudge ${s.prefs.nodeNudgeBig} mm`],
            [["Del"], "Delete, keep shape"],
            [["Shift", "Del"], "Plain delete"],
            [["Shift", "C"], "Corner"],
            [["Shift", "S"], "Smooth"],
            [["Shift", "Y"], "Symmetric"],
            [["Shift", "L"], "Straight segments"],
            [["Shift", "U"], "Curved segments"],
            [["Shift", "B"], "Break"],
            [["Shift", "J"], "Join"],
            [[mod, "Alt", "J"], "Average"],
            [["Esc"], "Deselect points"],
          ]
        : [
            [["LMB"], "Select a point"],
            [["Drag"], "Box select points"],
            [["Shift", "Drag"], "Box: add points"],
            [["LMB", "path"], "Add a point"],
            [["Drag", "path"], "Bend the curve"],
            [["Alt", "LMB"], "Delete a point"],
            [[mod, "LMB", "path"], "Satin: add a point on both sides"],
            [["Alt", "LMB", "line"], "Satin: delete a guide or point pair"],
            [["DblClick"], "Smooth ↔ corner"],
            [["Alt", "Drag", "handle"], "Break the handles"],
            [["Drag", "corner widget"], "Round the corner"],
            [["Shift", "Drag", "corner widget"], "Round every corner"],
            [[mod, "A"], "Select all points"],
          ];
    case "pen":
    case "satin": {
      const satin = s.tool === "satin";
      const width: Hint[] = satin
        ? [
            [["Wheel"], "Width"],
            [["[", "]"], "Width"],
          ]
        : [];
      return s.drafting
        ? [
            [["LMB"], "Corner point"],
            [["Drag"], "Curve point"],
            [["Shift", "LMB"], satin ? "15° angles" : "45° angles"],
            [["Alt", "Drag"], "Break the handles"],
            [["Space", "Drag"], "Move the point"],
            [["Ctrl", "LMB"], "Ignore snapping"],
            [["LMB", "first point"], "Close"],
            [["Alt", "LMB", "point"], "Delete point"],
            ...width,
            [["Backspace"], "Remove last point"],
            [["Enter"], "Finish"],
          ]
        : [[["LMB"], "Start with a corner"], [["Drag"], "Start with a curve"], [["LMB", "path end"], "Continue that path"], ...width];
    }
    case "curve":
      return s.drafting
        ? [
            [["LMB"], "Smooth point"],
            [["Double-click", "point"], "Corner ↔ smooth"],
            [["Drag", "point"], "Move it"],
            [["LMB", "first point"], "Close"],
            [["Alt", "LMB", "point"], "Delete it"],
            [["Backspace"], "Remove the last point"],
            [["Enter"], "Finish"],
          ]
        : [
            [["LMB"], "Start the path"],
            [["LMB", "path end"], "Continue that path"],
          ];
    case "freehand":
      return [
        [["Drag"], "Draw"],
        [["Drag", "back to the start"], "Close"],
      ];
    case "rect":
    case "ellipse":
      return [
        [["Drag"], "Draw"],
        [["Shift", "Drag"], "Square / regular"],
      ];
    case "text":
      return [
        [["LMB"], "Place lettering"],
        [["LMB", "lettering"], "Edit it"],
      ];
    case "gradient": {
      const m = s.toolOptions.gradient.mode ?? "colour";
      if (m !== "colour" || s.doc.objects.some((o) => s.selection.includes(o.id) && o.stitch.type === "fill" && o.stitch.ramp))
        return [
          [["Drag"], m === "blend" ? "Blend across the shape (this colour fades out)" : "Density across the shape (dense → open)"],
          [["Shift", "Drag"], "In 45° steps"],
          [["Drag", "dot"], "Move the dense end"],
          [["Drag", "ring"], "Move the open end"],
          [["LMB"], "Select a shape"],
        ];
      return [
        [["Drag"], "Gradient across the shape"],
        [["LMB", "line"], "Add a stop"],
        [["Alt", "LMB", "stop"], "Remove stop"],
        [["DblClick", "stop"], "Remove stop"],
      ];
    }
    case "guides":
      return sel
        ? [
            [["Drag", "across"], "Add a direction guide"],
            [["Drag", "end"], "Turn it"],
            [["Drag", "guide"], "Move it"],
            [["LMB", "line"], "Select it (Del deletes it)"],
            [["Alt", "LMB", "line"], "Delete it"],
            [["LMB", "other"], "Pick another satin"],
          ]
        : [[["LMB"], "Choose a satin column"]];
    case "builder":
      return sel
        ? [
            [["LMB", "region"], "Make it its own shape"],
            [["Drag", "across regions"], "Merge them"],
            [["Alt", "Drag"], "Delete regions"],
            [["Shift", "LMB", "shape"], "Add a shape"],
            [["LMB", "empty"], "Deselect"],
          ]
        : [
            [["LMB"], "Choose a shape"],
            [["Shift", "LMB"], "Add overlapping shapes"],
          ];
    case "ruler":
      return [[["Drag"], "Measure"]];
    case "pan":
      return [[["Drag"], "Pan"]];
    default:
      return [];
  }
}

const NAV: Hint[] = [
  [["MMB"], "Pan"],
  [["Wheel"], "Zoom"],
  [["Space", "Drag"], "Pan"],
];

const MOUSE = new Set(["LMB", "RMB", "MMB", "Wheel", "Drag", "DblClick"]);
const MODS = ["Shift", "Ctrl", "Alt", "⌘"];

/** Mouse-button hint glyph from @gravity-ui/icons. */
const kbdClass =
  "inline-flex h-4 min-w-4 items-center justify-center rounded-[var(--r-xs)] border border-[var(--border-strong)] border-b-2 bg-[var(--bg-3)] px-1 text-[length:var(--fs-2xs)] leading-[13px] font-semibold text-[var(--text)]";

function Mouse({ b }: { b: string }) {
  const Icon = b === "RMB" ? HandPointDown : b === "MMB" || b === "Wheel" ? SlidersVertical : HandPointUp;
  return <Icon className="shrink-0" width={11} height={15} aria-label={b} />;
}

function Keys({ keys }: { keys: string[] }) {
  return (
    <span className="inline-flex items-center gap-0.5">
      {keys.map((k, i) =>
        MOUSE.has(k) ? (
          <span key={i} className="inline-flex items-center gap-0.5 text-[var(--muted)]">
            <Mouse b={k} />
            {k === "Drag" ? (
              <small className="text-[length:var(--fs-2xs)] text-[var(--faint)]">drag</small>
            ) : k === "DblClick" ? (
              <small className="text-[length:var(--fs-2xs)] text-[var(--faint)]">×2</small>
            ) : k === "Wheel" ? (
              <small className="text-[length:var(--fs-2xs)] text-[var(--faint)]">wheel</small>
            ) : null}
          </span>
        ) : /^[a-z]/.test(k) ? (
          <small key={i} className="text-[length:var(--fs-2xs)] text-[var(--faint)]">
            {k}
          </small>
        ) : (
          <kbd key={i} className={kbdClass}>
            {k}
          </kbd>
        ),
      )}
    </span>
  );
}

export function StatusHints() {
  const s = useStore();
  const [held, setHeld] = useState<string | null>(null);
  useEffect(() => {
    const read = (e: KeyboardEvent) => setHeld(e.shiftKey ? "Shift" : e.ctrlKey ? "Ctrl" : e.altKey ? "Alt" : e.metaKey ? "⌘" : null);
    const clear = () => setHeld(null);
    window.addEventListener("keydown", read);
    window.addEventListener("keyup", read);
    window.addEventListener("blur", clear);
    return () => {
      window.removeEventListener("keydown", read);
      window.removeEventListener("keyup", read);
      window.removeEventListener("blur", clear);
    };
  }, []);
  if (!s.prefs.hints) return null;
  let hints = hintsFor(s);
  // a held modifier: what it does here (when it does anything)
  const withMod = held ? hints.filter(([k]) => k.includes(held) || (held === "Ctrl" && k.includes(mod))) : [];
  if (withMod.length) hints = withMod;
  // nothing held: the plain hints and keyboard commands; mouse + modifier
  // variants appear while the modifier is held
  const variants = held
    ? []
    : [...new Set(hints.filter(([k]) => k.some((x) => MOUSE.has(x)) && k.some((x) => MODS.includes(x))).map(([k]) => k.find((x) => MODS.includes(x))!))];
  if (!held) hints = hints.filter(([k]) => !(k.some((x) => MOUSE.has(x)) && k.some((x) => MODS.includes(x))));
  const nav = s.dialog || held ? [] : NAV;
  const n = s.selection.length;
  return (
    <div className="col-start-1 row-start-6 flex min-h-[calc(var(--sp-unit)*6.5)] items-center justify-between gap-3 border-t border-border bg-surface-secondary px-3 text-[length:var(--fs-xs)] text-[var(--faint)]" aria-label="Shortcuts">
      <div className="flex min-w-0 items-center gap-3 overflow-hidden whitespace-nowrap">
        {held && withMod.length > 0 && (
          <span className="bg-[var(--accent-soft)] px-1.5 font-semibold text-[var(--accent-text)]">{held}</span>
        )}
        {hints.map(([k, label], i) => (
          <span key={i} className="inline-flex items-center gap-1 text-[var(--faint)]">
            <Keys keys={k} />
            {label}
          </span>
        ))}
        {variants.length > 0 && (
          <span className="inline-flex items-center gap-1 text-[var(--faint)]">
            hold
            {variants.map((v, i) => (
              <kbd key={i} className={kbdClass}>
                {v}
              </kbd>
            ))}
            for more
          </span>
        )}
        {nav.length > 0 && <span className="h-3.5 w-px flex-none bg-[var(--border)] max-[1000px]:hidden" />}
        {nav.map(([k, label], i) => (
          <span key={`n${i}`} className="inline-flex items-center gap-1 text-[var(--faint)] opacity-80 max-[1000px]:hidden">
            <Keys keys={k} />
            {label}
          </span>
        ))}
      </div>
      <span className="flex-none text-[length:var(--fs-xs)] text-[var(--muted)] tabular-nums">
        {n ? `${n} selected · ` : ""}
        {s.doc.objects.length} object{s.doc.objects.length === 1 ? "" : "s"}
        {s.planning ? " · updating stitches…" : ""}
      </span>
    </div>
  );
}
