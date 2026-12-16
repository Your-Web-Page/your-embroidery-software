// The workspace around the canvas: the tool rail and two docked panels —
// layers & issues, and the properties. How they behave:
//  · Panels are fixed to the window but resizable (floating panels slow
//    people down); Ctrl+\ hides them for room.
//  · A search that opens matching sections and greys out the rest, Ctrl+click
//    on a header to open only that one; the tabs follow the selection.
//  · The object properties stay docked and modeless.
//  · The layout is remembered and can be reset.

import { ChevronsCollapseHorizontal as PanelLeftClose, ChevronsCollapseHorizontal as PanelRightClose, LayoutSideContentLeft as PanelLeftOpen, LayoutSideContentRight as PanelRightOpen, Magnifier as Search, Xmark as X } from "@gravity-ui/icons";
import { Button, Chip, InputGroup, Kbd, Surface, Tabs } from "@heroui/react";
import { useEffect, useLayoutEffect, useRef, useState, type ComponentProps, type CSSProperties, type ReactNode } from "react";
import { clamp, DEFAULT_LAYOUT, LIMITS, type Layout } from "../lib/layout";
import { useStore } from "../store";
import { PropertiesPanel, ScenePanel } from "./Dock";
import { IssuesPanel, useIssueCount } from "./IssuesPanel";
import { PanelBoundary } from "./PanelBoundary";
import { LayersPanel } from "./LayersPanel";
import { ElementInfoSection } from "./ElementInfo";
import { useScrollHint } from "../lib/useScrollHint";
import { setPanel } from "../lib/panelActions";
import { overlayOpen } from "../lib/overlay";
import { followPointer, SectionScope } from "./ui";

function Mini({ className = "", ...props }: ComponentProps<typeof Button>) {
  return <Button variant="ghost" size="sm" isIconOnly className={`size-7 min-w-7 p-0${className ? ` ${className}` : ""}`} {...props} />;
}

const isMac = typeof navigator !== "undefined" && navigator.platform.toLowerCase().includes("mac");

/* ---------------- layout ---------------- */

export function Workspace({ rail, center }: { rail: ReactNode; center: ReactNode }) {
  const layout = useStore((s) => s.layout);
  const tabsShown = useStore((s) => s.tabs.length > 1);
  const activeTab = useStore((s) => s.activeTab);
  const mainRef = useRef<HTMLDivElement>(null);
  const { showOutline, showInspector, outlineSide } = layout;
  const stacked = outlineSide === "right";
  const cols = ["48px"];
  if (!stacked && showOutline) cols.push("var(--outline-w)");
  cols.push("minmax(0, 1fr)");
  if (stacked ? showOutline || showInspector : showInspector) cols.push("var(--inspector-w)");
  const bothSideBySide = !stacked && showOutline && showInspector;
  const style = {
    gridTemplateColumns: cols.join(" "),
    "--outline-w": bothSideBySide
      ? `min(${layout.outlineW}px, max(208px, calc(45vw - 140px)))`
      : `min(${layout.outlineW}px, max(208px, calc(100vw - 320px)))`,
    "--inspector-w": bothSideBySide
      ? `min(${layout.inspectorW}px, max(232px, calc(55vw - 160px)))`
      : `min(${layout.inspectorW}px, max(232px, calc(100vw - 320px)))`,
    "--split": `${layout.split * 100}%`,
  } as CSSProperties;
  const both = showOutline && showInspector;
  return (
    <div
      className={`grid min-h-0 gap-0${stacked ? " min-h-0" : ""}`}
      ref={mainRef}
      style={style}
      id="design-workspace"
      // the surface a closed design tab hands the focus back to; -1 keeps it out
      // of the Tab order (and it is there before the strip disappears)
      tabIndex={-1}
      // the design tabs name the surface they switch; a single design has no tablist
      {...(tabsShown ? { role: "tabpanel", "aria-labelledby": `design-tab-${activeTab}` } : {})}
    >
      {rail}
      {!stacked && showOutline && <OutlinePanel side="left" mainRef={mainRef} />}
      <div className="relative grid min-h-0 min-w-0 overflow-hidden bg-background-secondary">
        {center}
        {!showOutline && (
          <PanelEdge
            side={stacked ? "right" : "left"}
            label="Show layers"
            onOpen={() => setPanel("outline", true)}
            shifted={stacked && !showInspector}
          />
        )}
        {!showInspector && (
          <PanelEdge
            side="right"
            label="Show properties"
            onOpen={() => setPanel("inspector", true)}
            shifted={stacked && !showOutline ? "down" : false}
          />
        )}
      </div>
      {stacked && (showOutline || showInspector) && (
        <Surface data-side-stack className={`relative grid min-h-0 min-w-0 overflow-hidden border-l border-border ${both ? "grid-rows-[var(--split)_6px_minmax(0,1fr)]" : "grid-rows-[minmax(0,1fr)]"}`}>
          <WidthSash prop="inspectorW" edge="left" mainRef={mainRef} />
          {showOutline && <OutlinePanel side="right" mainRef={mainRef} />}
          {both && <SplitSash mainRef={mainRef} />}
          {showInspector && <Inspector mainRef={mainRef} stacked />}
        </Surface>
      )}
      {!stacked && showInspector && <Inspector mainRef={mainRef} />}
    </div>
  );
}

type MainRef = React.RefObject<HTMLDivElement | null>;

/**
 * The edge between a panel and the canvas: drag to resize (the canvas
 * follows live), double-click for the default width, arrow keys when
 * focused; dragged well past the narrowest width, the panel hides.
 */
function WidthSash({ prop, edge, mainRef }: { prop: "outlineW" | "inspectorW"; edge: "left" | "right"; mainRef: MainRef }) {
  const value = useStore((s) => s.layout[prop]);
  const limits = LIMITS[prop];
  const cssVar = prop === "outlineW" ? "--outline-w" : "--inspector-w";
  const stacked = useStore((s) => s.layout.outlineSide === "right");
  const hide: Partial<Layout> =
    prop === "outlineW" ? { showOutline: false } : stacked ? { showOutline: false, showInspector: false } : { showInspector: false };
  const set = (v: number) => useStore.getState().setLayout({ [prop]: clamp(v, limits) });
  return (
    <Sash
      orientation="vertical"
      className={edge === "right" ? "right-[-4px]" : "left-[-4px]"}
      label={prop === "outlineW" ? "Resize the layers panel" : "Resize the properties panel"}
      tip="Drag to resize · drag past minimum to hide · double-click for default width"
      value={value}
      min={limits[0]}
      max={limits[1]}
      onDrag={(start, dx, _dy, live) => {
        const raw = start + (edge === "right" ? dx : -dx);
        live(raw < limits[0] * 0.55);
        mainRef.current?.style.setProperty(cssVar, `${clamp(raw, limits)}px`);
        return raw;
      }}
      onCommit={(raw) => (raw < limits[0] * 0.55 ? useStore.getState().setLayout(hide) : set(raw))}
      onStep={(d) => set(value + (edge === "right" ? d : -d) * 16)}
      onReset={() => set(DEFAULT_LAYOUT[prop])}
    />
  );
}

/** Between the stacked layers and properties. */
function SplitSash({ mainRef }: { mainRef: MainRef }) {
  const split = useStore((s) => s.layout.split);
  const set = (v: number) => useStore.getState().setLayout({ split: clamp(v, LIMITS.split) });
  const height = () => mainRef.current?.querySelector("[data-side-stack]")?.clientHeight || 600;
  return (
    <Sash
      orientation="horizontal"
      label="Resize the layers and properties panels"
      tip="Drag to adjust the split · double-click for default height"
      value={Math.round(split * 100)}
      min={LIMITS.split[0] * 100}
      max={LIMITS.split[1] * 100}
      onDrag={(_start, _dx, dy) => {
        const v = clamp(split + dy / height(), LIMITS.split);
        mainRef.current?.style.setProperty("--split", `${v * 100}%`);
        return v;
      }}
      onCommit={set}
      onStep={(d) => set(split + d * 0.04)}
      onReset={() => set(DEFAULT_LAYOUT.split)}
    />
  );
}

function Sash({
  orientation,
  label,
  tip,
  value,
  min,
  max,
  className = "",
  onDrag,
  onCommit,
  onStep,
  onReset,
}: {
  orientation: "vertical" | "horizontal";
  label: string;
  tip?: string;
  value: number;
  min: number;
  max: number;
  className?: string;
  /** Live change while dragging (no re-render); returns the value to commit. */
  onDrag: (start: number, dx: number, dy: number, collapsing: (on: boolean) => void) => number;
  onCommit: (v: number) => void;
  onStep: (dir: number) => void;
  onReset: () => void;
}) {
  const [drag, setDrag] = useState<"" | "on" | "collapse">("");
  return (
    <div
      role="separator"
      aria-orientation={orientation}
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={min}
      aria-valuemax={max}
      tabIndex={0}
      title={tip ?? `${label} — double-click for default size`}
      className={`z-[6] touch-none ${orientation === "vertical" ? "absolute inset-y-0 w-[calc(var(--sp-unit)*1.75)] cursor-col-resize" : "relative -mt-1 h-[calc(var(--sp-unit)*1.75)] cursor-row-resize"} ${className} ${drag ? "bg-[color-mix(in_srgb,var(--select)_35%,transparent)]" : ""} ${drag === "collapse" ? "opacity-60" : ""}`}
      onDoubleClick={onReset}
      onKeyDown={(e) => {
        const back = orientation === "vertical" ? "ArrowLeft" : "ArrowUp";
        const fwd = orientation === "vertical" ? "ArrowRight" : "ArrowDown";
        if (e.key === back || e.key === fwd) {
          e.preventDefault();
          onStep((e.key === fwd ? 1 : -1) * (e.shiftKey ? 4 : 1));
        } else if (e.key === "Home" || e.key === "Enter") onReset();
      }}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        const el = e.currentTarget;
        el.setPointerCapture(e.pointerId);
        const x0 = e.clientX;
        const y0 = e.clientY;
        let v = value;
        setDrag("on");
        document.body.style.cursor = orientation === "vertical" ? "col-resize" : "row-resize";
        document.body.style.userSelect = "none";
        const move = (ev: PointerEvent) => {
          v = onDrag(value, ev.clientX - x0, ev.clientY - y0, (c) => setDrag(c ? "collapse" : "on"));
        };
        followPointer(el, move, () => {
          document.body.style.cursor = "";
          document.body.style.userSelect = "";
          setDrag("");
          if (v !== value) onCommit(v);
        });
      }}
    />
  );
}

/** A hidden panel leaves a tab on the canvas edge to bring it back. */
function PanelEdge({
  side,
  label,
  onOpen,
  shifted = false,
}: {
  side: "left" | "right";
  label: string;
  onOpen: () => void;
  shifted?: boolean | "down";
}) {
  const Icon = side === "left" ? PanelLeftOpen : PanelRightOpen;
  const pos = shifted === "down" ? "top-[calc(50%_+_22px)]" : shifted ? "top-[calc(50%_-_22px)]" : "top-1/2";
  return (
    <Button
      variant="secondary"
      size="sm"
      isIconOnly
      className={`absolute ${pos} z-10 -translate-y-1/2${side === "left" ? " left-0" : " right-0"}`}
      data-tip={`${label} (${isMac ? "⌘" : "Ctrl+"}\\ toggles all panels)`}
      aria-label={label}
      onPress={onOpen}
    >
      <Icon width={14} height={14} />
    </Button>
  );
}

/* ---------------- panels ---------------- */

function OutlinePanel({ side, mainRef }: { side: "left" | "right"; mainRef: MainRef }) {
  const tab = useStore((s) => s.outlineTab);
  const set = useStore((s) => s.set);
  const issues = useIssueCount();
  const count = useStore((s) => s.doc.objects.length);
  const attachBody = useScrollHint<HTMLDivElement>();
  return (
    <section
      className={`relative grid min-h-0 min-w-0 grid-rows-[minmax(0,1fr)] overflow-hidden bg-surface ${side === "left" ? "border-r border-border" : "border-b border-border"}`}
      aria-label="Layers and issues"
    >
      <Tabs
        className="grid min-h-0 min-w-0 grid-rows-[auto_minmax(0,1fr)] gap-0"
        selectedKey={tab}
        onSelectionChange={(k) => set({ outlineTab: String(k) as "layers" | "issues" })}
      >
        <div className="flex min-h-11 items-center gap-1.5 border-b border-border bg-surface px-2.5 py-1.5">
          <Tabs.ListContainer className="min-w-0 flex-1">
            <Tabs.List aria-label="Layers and issues">
              <Tabs.Tab id="layers" className="gap-1 px-2.5 text-xs" data-tip="Every object in stitch order — the bottom of the list sews first, the top sews last and lies on top">
                <Tabs.Indicator />
                <span>Layers</span>
                {count > 0 && <span className="text-xs tabular-nums text-muted">{count}</span>}
              </Tabs.Tab>
              <Tabs.Tab id="issues" className="gap-1 px-2.5 text-xs" data-tip="Checks for potential sewing problems — warning markers appear on the canvas while this tab is open">
                <Tabs.Indicator />
                <span>Issues</span>
                {issues > 0 && (
                  <Chip size="sm" color="warning" className="h-4 min-w-4 px-1 text-[length:var(--fs-2xs)] leading-none">
                    {issues}
                  </Chip>
                )}
              </Tabs.Tab>
            </Tabs.List>
          </Tabs.ListContainer>
          <div className="ml-auto flex shrink-0 items-center">
            <Mini aria-label="Hide layers panel" data-tip="Hide the Layers panel" onPress={() => setPanel("outline", false)}>
              <PanelLeftClose width={14} height={14} />
            </Mini>
          </div>
        </div>
        <Tabs.Panel id="layers" ref={attachBody} className="@container mt-0 min-h-0 overflow-y-auto p-0 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus">
          <PanelBoundary label="Layers list">
            <LayersPanel />
          </PanelBoundary>
        </Tabs.Panel>
        <Tabs.Panel id="issues" ref={attachBody} className="@container mt-0 min-h-0 overflow-y-auto p-0 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus">
          <PanelBoundary label="Issues list">
            <IssuesPanel />
          </PanelBoundary>
        </Tabs.Panel>
      </Tabs>
      {side === "left" && <WidthSash prop="outlineW" edge="right" mainRef={mainRef} />}
    </section>
  );
}

/* ---------------- properties ---------------- */

function Inspector({ mainRef, stacked }: { mainRef: MainRef; stacked?: boolean }) {
  const tab = useStore((s) => s.inspectorTab);
  const set = useStore((s) => s.set);
  const nSel = useStore((s) => s.selection.length);
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const attachBody = useScrollHint<HTMLDivElement>(bodyRef);

  const had = useRef(false);
  useEffect(() => {
    if (nSel > 0 !== had.current) {
      set({ inspectorTab: nSel > 0 ? "selection" : "design" });
    }
    had.current = nSel > 0;
  }, [nSel, set]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "f" && !useStore.getState().dialog && !overlayOpen()) {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);

  const sections = useSections(bodyRef, query, tab);
  return (
    <section className={`relative grid min-h-0 min-w-0 grid-rows-[minmax(0,1fr)] overflow-hidden bg-surface ${stacked ? "" : "border-l border-border"}`} aria-label="Properties">
      <Tabs
        className="grid min-h-0 min-w-0 grid-rows-[auto_auto_minmax(0,1fr)] gap-0"
        selectedKey={tab}
        onSelectionChange={(k) => set({ inspectorTab: String(k) as "selection" | "design" })}
      >
        <div className="flex min-h-11 items-center gap-1.5 border-b border-border bg-surface px-2.5 py-1.5">
          <Tabs.ListContainer className="min-w-0 flex-1">
            <Tabs.List aria-label="Properties">
              <Tabs.Tab id="selection" className="gap-1 px-2.5 text-xs" data-tip="Settings for the currently selected objects">
                <Tabs.Indicator />
                <span>Selection</span>
                {nSel > 1 && <span className="text-xs tabular-nums text-muted">{nSel}</span>}
              </Tabs.Tab>
              <Tabs.Tab id="design" className="gap-1 px-2.5 text-xs" data-tip="Hoop, fabric, machine and stitch-out settings — saved with the design">
                <Tabs.Indicator />
                <span>Design</span>
              </Tabs.Tab>
            </Tabs.List>
          </Tabs.ListContainer>
          <div className="ml-auto flex shrink-0 items-center">
            <Mini aria-label="Hide properties panel" data-tip="Hide the Properties panel" onPress={() => setPanel("inspector", false)}>
              <PanelRightClose width={14} height={14} />
            </Mini>
          </div>
        </div>
        <div className="px-2.5 pt-2.5 pb-1.5">
          <InputGroup fullWidth>
            <InputGroup.Prefix>
              <Search width={13} height={13} aria-hidden />
            </InputGroup.Prefix>
            <InputGroup.Input
              ref={searchRef}
              type="search"
              placeholder="Search properties…"
              aria-label="Search properties"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setQuery("");
                  e.currentTarget.blur();
                }
              }}
            />
            <InputGroup.Suffix>
              {query ? (
                <Mini aria-label="Clear search" data-tip="Clear search (Esc)" onPress={() => setQuery("")}>
                  <X width={13} height={13} />
                </Mini>
              ) : (
                <Kbd>{isMac ? "⌘F" : "Ctrl+F"}</Kbd>
              )}
            </InputGroup.Suffix>
          </InputGroup>
        </div>
        <Tabs.Panel
          id="selection"
          ref={attachBody}
          className="@container mt-0 min-h-0 overflow-x-hidden overflow-y-auto bg-surface p-0 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus [&_[data-row]]:mt-1.5 [&_[data-section]]:py-2"
        >
          <SectionScope.Provider value={{ scope: "selection", query }}>
            <PropertiesPanel />
          </SectionScope.Provider>
          {query && sections.none && (
            <div className="flex flex-col items-start gap-1.5 p-3 text-sm leading-normal text-muted">
              <span>No property in Selection matches “{query}”.</span>
              <Button variant="ghost" size="sm" onPress={() => set({ inspectorTab: "design" })}>
                Check Design tab
              </Button>
            </div>
          )}
        </Tabs.Panel>
        <Tabs.Panel
          id="design"
          ref={attachBody}
          className="@container mt-0 min-h-0 overflow-x-hidden overflow-y-auto bg-surface p-0 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus [&_[data-row]]:mt-1.5 [&_[data-section]]:py-2"
        >
          <SectionScope.Provider value={{ scope: "design", query }}>
            <ScenePanel />
            <div className="px-3 pb-5 pt-0">
              <ElementInfoSection ids={[]} title="Design info" />
            </div>
          </SectionScope.Provider>
          {query && sections.none && (
            <div className="flex flex-col items-start gap-1.5 p-3 text-sm leading-normal text-muted">
              <span>No property in Design matches “{query}”.</span>
              <Button variant="ghost" size="sm" onPress={() => set({ inspectorTab: "selection" })}>
                Check Selection tab
              </Button>
            </div>
          )}
        </Tabs.Panel>
      </Tabs>
      {!stacked && <WidthSash prop="inspectorW" edge="left" mainRef={mainRef} />}
    </section>
  );
}

/**
 * The search filter for the panel body: rows whose label matches stay,
 * sections whose title matches stay whole, the rest hide. Also reports when
 * a search leaves no visible section.
 */
function useSections(bodyRef: React.RefObject<HTMLDivElement | null>, query: string, tab: string) {
  const [none, setNone] = useState(false);
  const q = query.trim().toLowerCase();
  useLayoutEffect(() => {
    const body = bodyRef.current;
    if (!body) return;
    let raf = 0;
    const scan = () => {
      raf = 0;
      filter(body, q);
      const tops = [...body.querySelectorAll<HTMLElement>('[data-section][data-depth="0"]')];
      const next = !!q && tops.every((el) => el.hasAttribute("data-filtered"));
      setNone(next);
    };
    scan();
    // only a change of the sections themselves moves the filter (values changing
    // inside them do not); while searching every text change can, so then all
    const sections = (n: Node) => n instanceof Element && (n.matches("[data-section]") || !!n.querySelector("[data-section]"));
    const mo = new MutationObserver((recs) => {
      if (raf) return;
      if (q || recs.some((r) => [...r.addedNodes, ...r.removedNodes].some(sections))) raf = requestAnimationFrame(scan);
    });
    mo.observe(body, { childList: true, subtree: true, characterData: true });
    return () => {
      mo.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [bodyRef, q, tab]);
  return { none };
}

/** Visible words of an element: labels and text, not the options of a list or the content of fields. */
function wordsOf(el: Element): string {
  let out = "";
  const walk = (n: Node) => {
    if (n.nodeType === Node.TEXT_NODE) out += " " + n.textContent;
    else if (n.nodeType === Node.ELEMENT_NODE && !/^(SELECT|OPTION|TEXTAREA|svg)$/i.test((n as Element).tagName)) n.childNodes.forEach(walk);
  };
  walk(el);
  return out.toLowerCase();
}

function setFiltered(el: Element, hidden: boolean) {
  if (hidden) el.setAttribute("data-filtered", "");
  else el.removeAttribute("data-filtered");
  (el as HTMLElement).style.display = hidden ? "none" : "";
}

function setHit(el: Element, on: boolean) {
  if (on) el.setAttribute("data-hit", "");
  else el.removeAttribute("data-hit");
  (el as HTMLElement).style.color = on ? "var(--accent)" : "";
}

function filter(body: HTMLElement, q: string) {
  body.querySelectorAll("[data-filtered]").forEach((e) => setFiltered(e, false));
  body.querySelectorAll("[data-hit]").forEach((e) => setHit(e, false));
  if (!q) return;
  // deepest first: a section knows whether its inner sections kept anything
  const secs = [...body.querySelectorAll<HTMLElement>("[data-section]")].reverse();
  for (const sec of secs) {
    if ((sec.dataset.section ?? "").toLowerCase().includes(q)) {
      sec.querySelectorAll("[data-filtered]").forEach((e) => setFiltered(e, false));
      const head = sec.querySelector(":scope > div:first-child");
      if (head) setHit(head, true);
      continue;
    }
    let any = false;
    for (const child of [...sec.children]) {
      if (child === sec.firstElementChild) continue;
      const keep = child.hasAttribute("data-section") ? !child.hasAttribute("data-filtered") : wordsOf(child).includes(q);
      if (keep) {
        any = true;
        child.querySelectorAll(":scope label, :scope .grid > :first-child").forEach((l) => {
          if (wordsOf(l).includes(q)) setHit(l, true);
        });
        if (!child.hasAttribute("data-section") && wordsOf(child).includes(q) && child.matches(".grid")) {
          const label = child.querySelector("label");
          if (label) setHit(label, true);
        }
      } else setFiltered(child, true);
    }
    if (!any) setFiltered(sec, true);
  }
}
