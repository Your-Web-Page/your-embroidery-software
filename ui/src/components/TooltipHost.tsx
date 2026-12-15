// Global accessible tooltip layer: enhances every `title` attribute across the
// app with a fast, themed, multi-line tooltip that also works on keyboard focus
// and disabled controls (so users can always see why a button is unavailable).

import { useEffect, useLayoutEffect, useRef, useState } from "react";

interface TipState {
  text: string;
  rect: DOMRect;
}

const SKIP_TAGS = new Set(["OPTION", "OPTGROUP"]);

export function TooltipHost() {
  const [tip, setTip] = useState<TipState | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number; ready: boolean }>({ left: 0, top: 0, ready: false });
  const boxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let activeEl: HTMLElement | null = null;
    const suppressed = new Map<HTMLElement, string>();
    let showTimer = 0;
    let lastShownAt = 0;

    const hasTip = (el: HTMLElement) => !!(el.getAttribute("title") || el.getAttribute("data-tip") || suppressed.has(el));

    /** Find the closest element with a tooltip (`title` or `data-tip`). */
    const findTipHost = (start: Element | null, x?: number, y?: number): HTMLElement | null => {
      // Disabled buttons suppress direct mouse events in browsers; inspect elements
      // painted above `start` at the pointer so hovering a disabled control still explains why.
      if (x != null && y != null && document.elementsFromPoint) {
        const stack = document.elementsFromPoint(x, y);
        for (const el of stack) {
          if (el === start) {
            if (el instanceof HTMLElement && !SKIP_TAGS.has(el.tagName) && hasTip(el)) return el;
            break;
          }
          if (el instanceof HTMLElement && !SKIP_TAGS.has(el.tagName) && hasTip(el)) return el;
        }
      }
      // Walk up through SVG or HTML ancestors so hovering an icon finds its parent button/row.
      let cur: Element | null = start;
      while (cur) {
        if (cur instanceof HTMLElement && !SKIP_TAGS.has(cur.tagName) && hasTip(cur)) return cur;
        cur = cur.parentElement;
      }
      return null;
    };

    const restore = () => {
      for (const [el, orig] of suppressed) {
        if (el.isConnected && el.getAttribute("title") === null) el.setAttribute("title", orig);
      }
      suppressed.clear();
    };

    const suppress = (host: HTMLElement): string => {
      let text = host.getAttribute("data-tip") ?? "";
      let cur: HTMLElement | null = host;
      while (cur) {
        const t = cur.getAttribute("title");
        if (t != null) {
          if (cur === host && !text) text = t;
          suppressed.set(cur, t);
          cur.removeAttribute("title");
        }
        cur = cur.parentElement;
      }
      return text;
    };

    const hide = () => {
      window.clearTimeout(showTimer);
      showTimer = 0;
      if (activeEl) {
        activeEl = null;
        restore();
      }
      setTip((prev) => {
        if (prev) lastShownAt = performance.now();
        return null;
      });
    };

    const activate = (host: HTMLElement, immediate: boolean) => {
      if (host === activeEl) return;
      window.clearTimeout(showTimer);
      restore();
      activeEl = host;
      const text = suppress(host).trim();
      if (!text) {
        activeEl = null;
        restore();
        setTip(null);
        return;
      }
      const warm = performance.now() - lastShownAt < 450;
      const delay = immediate ? 0 : warm ? 80 : 360;
      const showNow = () => {
        if (activeEl !== host || !host.isConnected) return;
        const rect = host.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) return;
        lastShownAt = performance.now();
        setPos((p) => ({ ...p, ready: false }));
        setTip({ text, rect });
      };
      if (delay === 0) showNow();
      else showTimer = window.setTimeout(showNow, delay);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.buttons !== 0) {
        if (activeEl) hide();
        return;
      }
      const target = e.target instanceof Element ? e.target : null;
      const host = findTipHost(target, e.clientX, e.clientY);
      if (!host) {
        if (activeEl) hide();
        return;
      }
      if (host !== activeEl) activate(host, false);
    };

    const onFocusIn = (e: FocusEvent) => {
      const el = e.target instanceof HTMLElement ? e.target : null;
      if (!el) return;
      try {
        if (!el.matches(":focus-visible")) return;
      } catch {
        return;
      }
      // only a control that carries the tip itself: a text field inside a Row
      // takes the focus when it is clicked or opened, and must not pop up the
      // row's tooltip over the panel
      if (hasTip(el)) activate(el, true);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") hide();
    };

    document.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("pointerdown", hide, true);
    document.addEventListener("pointerleave", hide);
    document.addEventListener("focusin", onFocusIn, true);
    document.addEventListener("focusout", hide, true);
    document.addEventListener("wheel", hide, { passive: true, capture: true });
    document.addEventListener("scroll", hide, { passive: true, capture: true });
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("blur", hide);

    return () => {
      hide();
      document.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerdown", hide, true);
      document.removeEventListener("pointerleave", hide);
      document.removeEventListener("focusin", onFocusIn, true);
      document.removeEventListener("focusout", hide, true);
      document.removeEventListener("wheel", hide, true);
      document.removeEventListener("scroll", hide, true);
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("blur", hide);
    };
  }, []);

  useLayoutEffect(() => {
    if (!tip || !boxRef.current) return;
    const pad = 8;
    const gap = 7;
    const b = boxRef.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let left = tip.rect.left + tip.rect.width / 2 - b.width / 2;
    left = Math.max(pad, Math.min(vw - b.width - pad, left));

    // Prefer below the control unless it would overflow the bottom edge.
    let top = tip.rect.bottom + gap;
    if (top + b.height > vh - pad) {
      const above = tip.rect.top - b.height - gap;
      if (above >= pad) top = above;
      else top = Math.max(pad, vh - b.height - pad);
    }
    setPos({ left: Math.round(left), top: Math.round(top), ready: true });
  }, [tip]);

  if (!tip) return null;
  return (
    <div
      ref={boxRef}
      role="tooltip"
      className={`pointer-events-none fixed z-[calc(var(--z-toast)_+_1)] max-w-[calc(var(--sp-unit)*77.5)] whitespace-pre-line rounded-[var(--r-md)] bg-[var(--inverse)] px-[var(--sp-2-5)] py-[var(--sp-1-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--inverse-fg)] shadow-[var(--shadow-md),0_0_0_1px_var(--inverse-edge)] transition-[opacity,transform] duration-[var(--dur-fast)] ease-[var(--ease)] motion-reduce:transform-none motion-reduce:transition-none ${
        pos.ready ? "translate-y-0 opacity-100" : "translate-y-[var(--sp-0-5)] opacity-0"
      }`}
      style={{ left: pos.left, top: pos.top }}
    >
      {tip.text}
    </div>
  );
}
