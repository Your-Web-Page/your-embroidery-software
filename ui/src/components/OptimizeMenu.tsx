// Optimise and what it may change: a split button in the top bar. The button
// runs the optimiser (lib/actions optimizeOrder) with the steps ticked in the
// flyout under its arrow; the steps stay ticked across designs (Preferences).

import { Check, ChevronDown, Sparkles } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { SewOrder } from "../icons/stitch";
import { optimizeOrder } from "../lib/actions";
import { optimizeSteps, optimizesNothing } from "../lib/prefs";
import { useStore } from "../store";
import type { OptimizeSteps } from "../types";
import { placeNear, useDismiss, Btn } from "./ui";

export type OptimizeStep = { id: keyof OptimizeSteps; label: string; hint: string };

/** What the order may change. */
export const ORDER_STEPS: OptimizeStep[] = [
  {
    id: "colors",
    label: "Group colours",
    hint: "Sew all the objects in one thread colour together — fewer colour changes",
  },
  {
    id: "travel",
    label: "Shortest way",
    hint: "Within each thread colour, sew the nearest object next — shorter jumps and fewer trims",
  },
  {
    id: "centerOut",
    label: "Centre out",
    hint: "Sew from the middle outwards (bottom up on caps) so the fabric is pushed to the edges instead of bunching — on by default for caps and stretchy fabrics",
  },
  {
    id: "outlines",
    label: "Outlines with their shape",
    hint: "Sew each outline right after the shape it borders, before the fabric can shift, so it lands on the edge — costs colour changes; on by default for stretchy fabrics",
  },
  {
    id: "foamLast",
    label: "3D foam last",
    hint: "Sew satins over 3D foam as late as the stacking allows — anything sewn after the foam flattens it",
  },
];
/** What it may change on the objects. */
export const OBJECT_STEPS: OptimizeStep[] = [
  {
    id: "ends",
    label: "End points",
    hint: "End each object on the side nearest the next one in its thread colour, when that saves more than 1 mm of travel. On stretchy fabrics a fill with both its start and end set keeps them: they decide which way its rows push",
  },
  {
    id: "links",
    label: "Reset moved connections",
    hint: "When reordering changes which object sews next, a Sew or Jump you set by hand goes back to Automatic",
  },
];
/** Which objects may move. */
export const SCOPE_STEPS: OptimizeStep[] = [
  {
    id: "locked",
    label: "Move locked objects",
    hint: "Let locked objects move too — when off, they keep their place and the others are reordered around them",
  },
  {
    id: "selectionOnly",
    label: "Only the selection",
    hint: "Reorder only the selected objects, among their neighbours in the sewing order",
  },
];

export function OptimizeButton() {
  const [at, setAt] = useState<DOMRect | null>(null);
  const caret = useRef<HTMLButtonElement>(null);
  const close = (focus = false) => {
    setAt(null);
    if (focus) caret.current?.focus();
  };
  // Escape is the menu's own (the focus goes back to the caret)
  useDismiss(!!at, () => setAt(null), [".optimize-menu", ".optimize-split"], { escape: false });
  return (
    <div className="split-btn optimize-split">
      <Btn
        variant="subtle"
        onClick={optimizeOrder}
        title="Reorder the sewing for fewer colour changes, jumps and trims — pick the steps from the arrow beside it; overlapping objects keep their stacking"
      >
        <SewOrder size={14} /> Optimise
      </Btn>
      <button
        ref={caret}
        className={`btn ghost split-caret ${at ? "open" : ""}`}
        aria-label="What Optimise may change"
        aria-haspopup="menu"
        aria-expanded={!!at}
        title="Choose what Optimise may change"
        onClick={(e) => (at ? close() : setAt(e.currentTarget.parentElement!.getBoundingClientRect()))}
      >
        <ChevronDown size={13} />
      </button>
      {at && <OptimizeMenu anchor={at} onClose={close} />}
    </div>
  );
}

function OptimizeMenu({ anchor, onClose }: { anchor: DOMRect; onClose: (focus?: boolean) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const prefs = useStore((s) => s.prefs);
  const selected = useStore((s) => s.selection.length);
  const fabric = useStore((s) => s.doc.fabric);
  const steps = optimizeSteps(prefs, fabric);
  const [place, setPlace] = useState({ x: anchor.right, y: anchor.bottom + 4 });
  // under the button, its right edge on the button's, kept on screen
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const p = placeNear(anchor, el.offsetWidth, { align: "end", margin: 4, height: el.offsetHeight, flip: false });
    setPlace({ x: p.left, y: p.top });
  }, [anchor]);
  useEffect(() => {
    ref.current?.querySelector<HTMLButtonElement>(".menu-item:not(:disabled)")?.focus({ preventScroll: true });
  }, []);
  const toggle = (id: keyof OptimizeSteps) => useStore.getState().setPrefs({ optimize: { ...prefs.optimize, [id]: !steps[id] } });
  const none = optimizesNothing(steps);
  const item = (st: OptimizeStep, disabled = false) => (
    <button
      key={st.id}
      role="menuitemcheckbox"
      aria-checked={steps[st.id]}
      className="menu-item"
      title={st.hint}
      disabled={disabled}
      onClick={() => toggle(st.id)}
    >
      <span className="check">{steps[st.id] && <Check size={13} />}</span>
      {st.label}
    </button>
  );
  return (
    <div
      ref={ref}
      className="menu optimize-menu"
      role="menu"
      aria-label="What Optimise may change"
      style={{ left: place.x, top: place.y }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          return onClose(true);
        }
        if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
        e.preventDefault();
        e.stopPropagation();
        const f = [...(ref.current?.querySelectorAll<HTMLButtonElement>(".menu-item:not(:disabled)") ?? [])];
        const k = f.indexOf(document.activeElement as HTMLButtonElement);
        f[(k + (e.key === "ArrowDown" ? 1 : f.length - 1)) % f.length]?.focus();
      }}
    >
      <div className="menu-label">Order</div>
      {ORDER_STEPS.map((st) => item(st))}
      <div className="menu-label">Objects</div>
      {OBJECT_STEPS.map((st) => item(st))}
      <div className="menu-sep" role="separator" />
      {item(SCOPE_STEPS[0])}
      {item(
        {
          ...SCOPE_STEPS[1],
          label: selected ? `Only the selection (${selected})` : SCOPE_STEPS[1].label,
          hint: selected ? SCOPE_STEPS[1].hint : "Select objects on the canvas first to reorder only them",
        },
        !selected,
      )}
      <div className="menu-sep" role="separator" />
      <button
        role="menuitem"
        className="menu-item"
        disabled={none}
        title={none ? "Tick at least one step above to optimise" : "Reorder the design now with the ticked steps"}
        onClick={() => {
          onClose();
          optimizeOrder();
        }}
      >
        <span className="check">
          <SewOrder size={14} />
        </span>
        Optimise now
      </button>
      <div className="menu-sep" role="separator" />
      <button
        role="menuitem"
        className="menu-item"
        title="Ask the AI set up in your environment which stitch settings this design would sew better with — you see every change before it is applied"
        onClick={() => {
          onClose();
          useStore.getState().setDialog("ai");
        }}
      >
        <span className="check">
          <Sparkles size={14} />
        </span>
        AI optimise…
      </button>
      <p className="menu-note">Overlapping objects always keep their stacking, whatever is ticked.</p>
    </div>
  );
}
