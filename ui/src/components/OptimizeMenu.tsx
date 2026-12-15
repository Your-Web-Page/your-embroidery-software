// Optimise and what it may change: a split button in the top bar. The button
// runs the optimiser (lib/actions optimizeOrder) with the steps ticked in the
// flyout under its arrow; the steps stay ticked across designs (Preferences).

import { Check, ChevronDown } from "@gravity-ui/icons";
import { Button as HeroButton } from "@heroui/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { SewOrder } from "../icons/stitch";
import { optimizeOrder } from "../lib/actions";
import { optimizeSteps, optimizesNothing } from "../lib/prefs";
import { useStore } from "../store";
import type { OptimizeSteps } from "../types";
import { placeNear, useDismiss, Btn } from "./ui";
import { OBJECT_STEPS, ORDER_STEPS, SCOPE_STEPS, type OptimizeStep } from "../lib/optimizeSteps";

export function OptimizeButton() {
  const [at, setAt] = useState<DOMRect | null>(null);
  const caret = useRef<HTMLButtonElement>(null);
  const close = (focus = false) => {
    setAt(null);
    if (focus) caret.current?.focus();
  };
  // Escape is the menu's own (the focus goes back to the caret)
  useDismiss(!!at, () => setAt(null), ["[data-optimize-menu]", "[data-optimize-split]"], { escape: false });
  return (
    <div data-optimize-split className="inline-flex items-stretch [&>*:first-child]:rounded-r-none [&>*:last-child]:rounded-l-none">
      <Btn
        variant="subtle"
        onClick={optimizeOrder}
        title="Reorder the sewing for fewer colour changes, jumps and trims — pick the steps from the arrow beside it; overlapping objects keep their stacking"
      >
        <SewOrder width={14} height={14} /> Optimise
      </Btn>
      <HeroButton
        ref={caret}
        isIconOnly
        size="sm"
        variant="ghost"
        aria-label="What Optimise may change"
        aria-haspopup="menu"
        aria-expanded={!!at}
        {...({ "data-tip": "Choose what Optimise may change" } as object)}
        onClick={(e) => (at ? close() : setAt(e.currentTarget.parentElement!.getBoundingClientRect()))}
      >
        <ChevronDown width={13} height={13} />
      </HeroButton>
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
    ref.current?.querySelector<HTMLButtonElement>('[role="menuitemcheckbox"]:not([data-disabled]), [role="menuitem"]:not([data-disabled])')?.focus({ preventScroll: true });
  }, []);
  const toggle = (id: keyof OptimizeSteps) => useStore.getState().setPrefs({ optimize: { ...prefs.optimize, [id]: !steps[id] } });
  const none = optimizesNothing(steps);
  const item = (st: OptimizeStep, disabled = false) => (
    <Btn
      key={st.id}
      role="menuitemcheckbox"
      aria-checked={steps[st.id]}
      variant="transparent"
      size="small"
      className="h-auto w-full justify-start gap-2 px-2 py-1.5"
      title={st.hint}
      disabled={disabled}
      onClick={() => toggle(st.id)}
    >
      <span className="inline-flex w-[calc(var(--sp-unit)*3.75)] shrink-0 justify-center">{steps[st.id] && <Check width={13} height={13} />}</span>
      {st.label}
    </Btn>
  );
  return (
    <div
      ref={ref}
      data-optimize-menu className="fixed z-[var(--z-menu)] min-h-0 w-[calc(var(--sp-unit)*62.5)] min-w-[calc(var(--sp-unit)*59.5)] max-h-[calc(100vh-8px)] overflow-y-auto overscroll-contain rounded-[var(--r-lg)] border border-[var(--border)] bg-[var(--overlay)] p-[var(--sp-1-5)] text-[var(--overlay-foreground)] shadow-[var(--shadow-lg)]"
      role="menu"
      aria-label="What Optimise may change"
      style={{ left: place.x, top: place.y}}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          return onClose(true);
        }
        if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
        e.preventDefault();
        e.stopPropagation();
        const f = [...(ref.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemcheckbox"]:not([data-disabled]), [role="menuitem"]:not([data-disabled])') ?? [])];
        const k = f.indexOf(document.activeElement as HTMLButtonElement);
        f[(k + (e.key === "ArrowDown" ? 1 : f.length - 1)) % f.length]?.focus();
      }}
    >
      <div className="px-2 pb-0.5 pt-1.5 text-[length:var(--fs-xs)] font-semibold uppercase tracking-[var(--track-caps-wide)] text-[var(--faint)]">Order</div>
      {ORDER_STEPS.map((st) => item(st))}
      <div className="px-2 pb-0.5 pt-1.5 text-[length:var(--fs-xs)] font-semibold uppercase tracking-[var(--track-caps-wide)] text-[var(--faint)]">Objects</div>
      {OBJECT_STEPS.map((st) => item(st))}
      <div className="mx-1.5 my-1.5 h-px bg-[var(--border)]" role="separator" />
      {item(SCOPE_STEPS[0])}
      {item(
        {
          ...SCOPE_STEPS[1],
          label: selected ? `Only the selection (${selected})` : SCOPE_STEPS[1].label,
          hint: selected ? SCOPE_STEPS[1].hint : "Select objects on the canvas first to reorder only them",
        },
        !selected,
      )}
      <div className="mx-1.5 my-1.5 h-px bg-[var(--border)]" role="separator" />
      <Btn
        role="menuitem"
        variant="transparent"
        size="small"
        className="h-auto w-full justify-start gap-2 px-2 py-1.5"
        disabled={none}
        title={none ? "Tick at least one step above to optimise" : "Reorder the design now with the ticked steps"}
        onClick={() => {
          onClose();
          optimizeOrder();
        }}
      >
        <span className="inline-flex w-[calc(var(--sp-unit)*3.75)] shrink-0 justify-center">
          <SewOrder width={14} height={14} />
        </span>
        Optimise now
      </Btn>
      <p className="mx-2 mb-0.5 mt-1 text-[length:var(--fs-xs)] leading-[var(--lh-normal)] text-[var(--muted)]">Overlapping objects always keep their stacking, whatever is ticked.</p>
    </div>
  );
}
