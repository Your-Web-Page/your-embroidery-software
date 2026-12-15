import { ChevronDown, Circle, CircleCheck, FileArrowDown as FileDown, FileArrowDown as Import, FilePlus, Gear as Cog, House, Layers3Diagonal as Layers3, Route, Sliders as SlidersHorizontal, Xmark as X } from "@gravity-ui/icons";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Digitize, Fabric as FabricIcon, Hoop, PatchBorder, StitchFill, StitchRunning, StitchSatin } from "../icons/stitch";
import { TOOL_ICONS } from "../icons/toolIcons";
import { autoRouteSatins, autoRouteSelection } from "../lib/autoRoute";
import { openRoute } from "./RouteDialog";
import { textOnPath } from "../lib/textOps";
import { GradientToolBar, ShapeToolBar } from "./ToolOptions";
import { ArrangeButtons, openOutline, THICKNESS_PRESET } from "./ArrangeTools";
import { BuilderToolBar, GuidesToolBar, NodeToolBar, ToolOptionsBar } from "./ToolOptions";
import { TextBar, useSelectedTextGroup } from "./Lettering";
import { ConvertMenuButton } from "./ConvertTools";
import { fitHoopToDesign, importFile, newDocument } from "../lib/actions";
import { OptimizeButton } from "./OptimizeMenu";
import { normAngle, satinBandsPerOutline } from "../lib/geometry";
import { FABRICS } from "../lib/materials";
import { hoopCopy, rememberHoop, sameHoop, setupOfDesign, useMachineSetups } from "../lib/needleSetup";
import { SATIN_SPACING, SATIN_WIDTH } from "../lib/stitchLimits";
import { useStore } from "../store";
import { useScrollHint } from "../lib/useScrollHint";
import type { DesignObject, Fabric, StitchType, Tool } from "../types";
import { stitchesPerObject } from "../lib/planPerObject";
import { Btn, Num, placeNear, Row, Seg, SelectBox, TextInput, Toggle, trapTab, useDismiss } from "./ui";

export { FABRICS } from "../lib/materials";

/** The machine the design is set to: opens Machine settings. */
function MachineChip() {
  const setDialog = useStore((s) => s.setDialog);
  const profile = useStore((s) => s.doc.machine.profile);
  const setups = useMachineSetups();
  const setup = setups.find((s) => s.id === profile) ?? setupOfDesign(profile);
  return (
    <Btn
      variant="secondary"
      size="small"
      className="max-w-52 justify-start gap-1.5"
      title={`Machine: ${setup.name} — choose the machine, its hoops and needle colours`}
      aria-label={`Machine settings: ${setup.name}`}
      onClick={() => setDialog("needles")}
    >
      <Cog width={14} height={14} />
      <span className="truncate">{setup.name}</span>
    </Btn>
  );
}

export function TitleBar() {
  const doc = useStore((s) => s.doc);
  const saved = useStore((s) => s.saved);
  const commit = useStore((s) => s.commit);
  const setDialog = useStore((s) => s.setDialog);
  const tabCount = useStore((s) => s.tabs.length);
  useMachineSetups();
  const setup = setupOfDesign(doc.machine.profile);
  const hoops = setup.hoops;
  const hoopIdx = hoops.findIndex((h) => sameHoop(h, doc.hoop));
  // a title-bar edit settles on blur, so its recent row is updated once, not per key
  const nameAtFocus = useRef(doc.name);
  const tabAtFocus = useRef(useStore.getState().activeTab);
  return (
    <div className="col-start-1 row-start-2 mb-2 flex min-h-[calc(var(--sp-unit)*14.5)] items-center gap-2 overflow-hidden border border-[var(--chrome-border)] bg-[var(--chrome-2)] px-3.5 pl-4 text-[var(--chrome-fg)] shadow-[var(--shadow-md)]">
      <Btn variant="subtle" size="small" iconOnly className="text-[var(--chrome-muted)] hover:bg-[var(--chrome-hover)] hover:text-[var(--chrome-fg)]" title="Start screen — recent designs" aria-label="Start screen" onClick={() => useStore.getState().showStart()}>
        <House width={15} height={15} />
      </Btn>
      <TextInput
        className="w-40 max-w-[calc(var(--sp-unit)*75)] border border-transparent bg-transparent px-2.5 py-1.5 font-semibold text-[var(--chrome-fg)] [font-family:var(--display)] hover:border-[var(--chrome-border)] hover:bg-[var(--chrome-soft)] focus:border-[var(--select)] focus:bg-[var(--chrome-soft)] focus:shadow-[0_0_0_3px_var(--select-soft)]"
        value={doc.name}
        onChange={(e) => useStore.getState().liveUpdate((d) => ({ ...d, name: e.target.value }))}
        onFocus={() => {
          const s = useStore.getState();
          nameAtFocus.current = s.doc.name;
          tabAtFocus.current = s.activeTab;
        }}
        onBlur={() => {
          const s = useStore.getState();
          if (s.activeTab === tabAtFocus.current) s.renameTab(s.activeTab, s.doc.name, nameAtFocus.current);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
        spellCheck={false}
        aria-label="Design name"
        title="Design name — used as the default file name when saving and exporting"
      />
      {tabCount < 2 && (
        <Btn variant="subtle" size="small" iconOnly className="text-[var(--chrome-muted)] hover:bg-[var(--chrome-hover)] hover:text-[var(--chrome-fg)]" title="New design (Ctrl+T)" aria-label="New design" onClick={() => newDocument()}>
          <FilePlus width={14} height={14} />
        </Btn>
      )}
      <span
        className={`inline-flex min-h-[calc(var(--sp-unit)*6.5)] flex-none items-center gap-1 border border-[var(--chrome-border)] bg-[var(--chrome-soft)] px-2.5 text-[length:var(--fs-xs)] font-medium ${
          saved ? "text-[var(--chrome-muted)] [&>svg]:text-[var(--success-bright)]" : "text-[var(--warning-bright)] [&>svg]:text-[var(--warning-bright)]"
        }`}
        title={saved ? "All changes saved" : "Unsaved changes — press Ctrl+S / ⌘S to save"}
      >
        {saved ? <CircleCheck width={13} height={13} /> : <Circle width={11} height={11} />}
        {saved ? "Saved" : "Edited"}
      </span>
      <label
        className="inline-flex flex-none items-center gap-1 text-[var(--chrome-muted)] [&>svg]:text-[var(--chrome-muted)]"
        title="Fabric preset — tunes stitch density and underlay for this fabric; calibrate it with a sewn swatch to set pull compensation"
      >
        <FabricIcon width={14} height={14} />
        <SelectBox
          aria-label="Fabric preset"
          title="Fabric preset — tunes stitch density and underlay for this fabric; calibrate it with a sewn swatch to set pull compensation"
          value={doc.fabric}
          onChange={(e) => useStore.getState().setFabric(e.target.value as Fabric)}
        >
          {FABRICS.map((f) => (
            <option key={f.id} value={f.id}>
              {f.label}
            </option>
          ))}
        </SelectBox>
      </label>
      <label
        className="inline-flex flex-none items-center gap-1 text-[var(--chrome-muted)] [&>svg]:text-[var(--chrome-muted)]"
        title={`Hoop: ${doc.hoop.name} (${doc.hoop.width} × ${doc.hoop.height} mm) — your design must fit inside this sewing area`}
      >
        <Hoop width={14} height={14} />
        <SelectBox
          aria-label="Hoop"
          title={`Hoop: ${doc.hoop.name} (${doc.hoop.width} × ${doc.hoop.height} mm) — your design must fit inside this sewing area`}
          value={hoopIdx >= 0 ? String(hoopIdx) : "custom"}
          onChange={(e) => {
            if (e.target.value === "fit") return fitHoopToDesign();
            if (e.target.value === "needles") return setDialog("needles");
            const h = hoops[+e.target.value];
            if (h) {
              commit((d) => ({ ...d, hoop: hoopCopy(h) }));
              // the next new design starts in this hoop too, as it does when
              // the hoop is chosen in Machine settings
              rememberHoop(h);
            }
          }}
        >
          {hoopIdx < 0 && <option value="custom">{`Custom ${doc.hoop.width} × ${doc.hoop.height} mm`}</option>}
          <optgroup label={`On ${setup.name}`}>
            {hoops.map((h, i) => (
              <option key={i} value={String(i)}>
                {h.name}
              </option>
            ))}
          </optgroup>
          <optgroup label="Custom">
            <option value="fit" disabled={!doc.objects.length}>
              Fit to the design
            </option>
            <option value="needles">Machine settings…</option>
          </optgroup>
        </SelectBox>
      </label>
      <MachineChip />
      <div className="flex-1" />
      <OptimizeButton />
      <Btn
        variant="primary"
        size="small"
        className="h-8 px-3.5 text-[length:var(--fs-lg)]"
        icon={<FileDown width={14} height={14} />}
        onClick={() => setDialog("export")}
        title="Run pre-flight checks and export a stitch file for your embroidery machine"
      >
        Export
      </Btn>
    </div>
  );
}

const TYPES: { id: StitchType; icon: React.ReactNode; title: string; tip: string }[] = [
  {
    id: "running",
    icon: <StitchRunning width={14} height={14} />,
    title: "Running stitch",
    tip: "Line stitch — crisp single or triple running stitch for outlines and fine details",
  },
  {
    id: "satin",
    icon: <StitchSatin width={14} height={14} />,
    title: "Satin column",
    tip: "Satin column — tight side-to-side stitches for smooth, shiny borders and lettering",
  },
  { id: "fill", icon: <StitchFill width={14} height={14} />, title: "Fill", tip: "Fill — rows of stitches to cover solid areas" },
];

const contextBarClass =
  "flex min-h-11 w-max min-w-full flex-[1_0_auto] items-center gap-2.5 overflow-visible px-3.5 text-[length:var(--fs-md)] text-[var(--muted)]";
const contextNameClass =
  "flex min-w-0 max-w-[calc(var(--sp-unit)*55)] items-center gap-2 text-xs font-semibold text-[var(--text)] max-[480px]:max-w-[calc(var(--sp-unit)*30)] [&>svg]:shrink-0 [&>svg]:text-[var(--accent-text)]";
const contextSepClass = "h-5 w-px bg-[var(--border)]";

export function ContextBar() {
  const ref = useScrollHint<HTMLDivElement>(undefined, "x");
  return (
    <div
      className="col-start-1 row-start-4 mb-2 flex min-w-0 overflow-x-auto overflow-y-hidden overscroll-x-contain rounded-[var(--r-xl)] border border-[var(--border)] bg-[var(--bg-3)] shadow-[var(--shadow-sm)]"
      data-ctx-scroll=""
      ref={ref}
    >
      <ContextBody />
    </div>
  );
}

function ContextBody() {
  const doc = useStore((s) => s.doc);
  const selection = useStore((s) => s.selection);
  const updateStitch = useStore((s) => s.updateStitch);
  const textGroup = useSelectedTextGroup();
  const tool = useStore((s) => s.tool);
  // the stitch count follows the plan as it is recomputed
  useStore((s) => s.plan);
  if (tool === "pen" || tool === "curve" || tool === "freehand" || tool === "satin") return <ToolOptionsBar tool={tool} />;
  if (tool === "gradient") return <GradientToolBar />;
  if (tool === "node") return <NodeToolBar />;
  if (tool === "builder") return <BuilderToolBar />;
  if (tool === "guides") return <GuidesToolBar />;
  if (tool === "rect") return <ShapeToolBar />;
  if (textGroup) return <TextBar group={textGroup} />;
  const sel = doc.objects.filter((o) => selection.includes(o.id));
  if (!sel.length)
    return (
      <div className={contextBarClass}>
        <span className="min-w-0 flex-1 truncate text-xs text-[var(--muted)] [font-family:var(--font)]">Select an object on the canvas to edit its stitch settings</span>
      </div>
    );
  if (sel.length > 1)
    return (
      <div className={contextBarClass}>
        <span className={contextNameClass}>
          <Layers3 width={14} height={14} />
          <span className="truncate">{sel.length} objects selected</span>
        </span>
        <div className={contextSepClass} />
        <ArrangeButtons count={sel.length} />
        <div className={contextSepClass} />
        {sel.some((o) => o.text) && sel.some((o) => !o.text) && (
          <>
            <Btn
              size="small"
              title="Curve the selected lettering so it follows along the selected line"
              onClick={() => {
                void textOnPath().then((err) => err && useStore.getState().toast(err, "error"));
              }}
            >
              Text on path
            </Btn>
            <div className={contextSepClass} />
          </>
        )}
        {sel.some((o) => o.stitch.type === "satin") && sel.every((o) => o.stitch.type === "satin" || o.stitch.type === "running") && <AutoSatinBar />}
        {sel.every((o) => o.stitch.type === "running") && (
          <>
            <Btn
              size="small"
              icon={<Route width={13} height={13} />}
              title="Join the selected lines into as few continuous paths as possible, retracing already-sewn lines to avoid jump stitches"
              onClick={() => {
                const err = autoRouteSelection();
                if (err) useStore.getState().toast(err, "error");
              }}
            >
              Auto-route
            </Btn>
            <Btn
              size="small"
              variant="subtle"
              title="Out-and-back (redwork): sews every line twice in one continuous path without jumps, ending where it started"
              onClick={() => {
                const err = autoRouteSelection(true);
                if (err) useStore.getState().toast(err, "error");
              }}
            >
              Out &amp; back
            </Btn>
            <div className={contextSepClass} />
          </>
        )}
        <ConvertMenuButton objects={sel} />
        <div className="flex items-center gap-1" role="group" aria-label="Stitch type">
          {TYPES.map((t) => (
            <Btn
              key={t.id}
              variant={sel.every((o) => o.stitch.type === t.id) ? "primary" : "subtle"}
              size="small"
              iconOnly
              title={`Switch all selected objects to ${t.title.toLowerCase()}`}
              onClick={() => {
                useStore.getState().checkpoint();
                for (const o of sel) useStore.getState().updateStitch(o.id, { type: t.id }, true);
              }}
            >
              {t.icon}
            </Btn>
          ))}
        </div>
      </div>
    );
  const o = sel[0];
  const st = o.stitch;
  const thread = doc.threads.find((t) => t.id === o.thread);
  return (
    <div className={contextBarClass}>
      <span className={contextNameClass}>
        <span className="size-3.5 shrink-0 border border-[var(--swatch-edge)]" style={{ background: thread?.color}} />
        <span className="truncate">{o.name}</span>
      </span>
      <div className="flex items-center gap-1" role="group" aria-label="Stitch type">
        {TYPES.map((t) => (
          <Btn
            key={t.id}
            variant={st.type === t.id ? "primary" : "subtle"}
            size="small"
            iconOnly
            title={t.tip}
            onClick={() => updateStitch(o.id, { type: t.id })}
          >
            {t.icon}
          </Btn>
        ))}
      </div>
      {(st.type === "fill" || st.type === "satin" || st.type === "running") && <StitchOptionsButton o={o} />}
      {!o.text && st.type !== "manual" && !(st.type === "satin" && st.multi) && (
        <Btn
          size="small"
          icon={<PatchBorder width={13} height={13} />}
          title="Make this shape thicker: add a satin border on its edge, then set the thickness and relief"
          onClick={() => openOutline(THICKNESS_PRESET)}
        >
          Thickness
        </Btn>
      )}
      <ConvertMenuButton objects={sel} />
      <div className="flex-1" />
      <span className="text-[length:var(--fs-xs)] whitespace-nowrap text-[var(--muted)] tabular-nums" title="Stitches generated for this object">
        {statFor(o.id)}
      </span>
    </div>
  );
}

function stitchTypeLabel(t: StitchType): string {
  return TYPES.find((x) => x.id === t)?.title ?? "Stitch";
}

const shortNum = (v: number, digits = 2) => (Number.isFinite(v) ? String(+v.toFixed(digits)) : "—");

function stitchSummary(st: DesignObject["stitch"]): string {
  if (st.type === "fill") return `${shortNum(st.angle, 1)}° · ${shortNum(st.rowSpacing)} mm`;
  if (st.type === "satin") return st.multi ? `${shortNum(st.width)} mm thick` : `${shortNum(st.spacing)} mm`;
  if (st.type === "running") return `${shortNum(st.length, 2)} mm`;
  return "Options";
}

/** Where the popover sits under its trigger, in both the first paint and a resize. */
function stitchPopPos(el: HTMLElement, anchor: DOMRect) {
  const p = placeNear(anchor, 292, { height: el.offsetHeight, flip: false });
  return { left: p.left, top: p.top };
}

/** The selected object's numeric stitch settings, in one popover instead of a
 *  strip that scrolls (and clips its last field) when the window is narrow. */
function StitchOptionsButton({ o }: { o: DesignObject }) {
  const trigger = useRef<HTMLButtonElement | null>(null);
  const [anchor, setAnchor] = useState<DOMRect | null>(null);
  const close = useCallback((focus = false) => {
    // Commit an edit the pointer or Escape is dismissing: the input's blur
    // handler runs before the panel unmounts, so the value is not silently lost.
    const active = document.activeElement as HTMLElement | null;
    if (active?.closest("[data-stitch-pop]")) active.blur();
    setAnchor(null);
    if (focus) trigger.current?.focus();
  }, []);
  useDismiss(!!anchor, close, [trigger, "[data-stitch-pop]"], { escape: false });
  // the strip can scroll under the panel: follow the trigger instead of leaving
  // the menu floating over a different control
  useEffect(() => {
    if (!anchor) return;
    const scroller = trigger.current?.closest("[data-ctx-scroll]");
    if (!scroller) return;
    const onScroll = () => {
      if (trigger.current) setAnchor(trigger.current.getBoundingClientRect());
    };
    scroller.addEventListener("scroll", onScroll, { passive: true });
    return () => scroller.removeEventListener("scroll", onScroll);
  }, [anchor]);
  const label = stitchTypeLabel(o.stitch.type);
  const summary = stitchSummary(o.stitch);
  return (
    <>
      <Btn
        size="small"
        className="flex-none gap-1 text-xs text-[var(--text)] tabular-nums"
        aria-haspopup="dialog"
        aria-expanded={!!anchor}
        aria-controls={anchor ? "stitch-options-pop" : undefined}
        aria-label={`${label} options — ${summary}`}
        title={`${label} options — ${
          o.stitch.type === "fill"
            ? "angle, row spacing and underlay"
            : o.stitch.type === "satin"
              ? o.paths.length === 1
                ? "width, spacing, pull compensation and sewing direction"
                : "thickness, spacing, pull compensation and sewing direction"
              : "stitch length and passes"
        }`}
        onClick={(e) => {
          trigger.current = e.currentTarget;
          setAnchor(anchor ? null : e.currentTarget.getBoundingClientRect());
        }}
      >
        <SlidersHorizontal width={13} height={13} />
        <span className="min-w-[calc(var(--sp-unit)*13.5)] text-left max-[360px]:hidden">{summary}</span>
        <ChevronDown width={11} height={11} />
      </Btn>
      {anchor && <StitchOptionsPopover o={o} label={label} anchor={anchor} onClose={close} />}
    </>
  );
}

function StitchOptionsPopover({ o, label, anchor, onClose }: { o: DesignObject; label: string; anchor: DOMRect; onClose: (focus?: boolean) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const updateStitch = useStore((s) => s.updateStitch);
  const st = o.stitch;
  const [pos, setPos] = useState({ left: anchor.left, top: anchor.bottom + 4 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (el) setPos(stitchPopPos(el, anchor));
  }, [anchor]);
  // keep the panel beside its button when the window changes size under it. The
  // timeout lets the browser settle the new layout before it is measured again.
  useEffect(() => {
    let timer = 0;
    const place = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const el = ref.current;
        if (el) setPos(stitchPopPos(el, anchor));
      }, 0);
    };
    window.addEventListener("resize", place);
    window.visualViewport?.addEventListener("resize", place);
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(place) : null;
    observer?.observe(document.documentElement);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("resize", place);
      window.visualViewport?.removeEventListener("resize", place);
      observer?.disconnect();
    };
  }, [anchor]);
  useEffect(() => {
    const first = ref.current?.querySelector<HTMLInputElement>("input") ?? ref.current?.querySelector<HTMLButtonElement>("button");
    first?.focus({ preventScroll: true });
  }, []);
  // Escape closes the panel even if the focus has moved outside it, and must not
  // reach the app shortcut that clears the selection.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      onClose(true);
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [onClose]);
  return createPortal(
    <div
      ref={ref}
      id="stitch-options-pop"
      className="fixed z-[60] max-h-[calc(100vh-16px)] w-[calc(var(--sp-unit)*73)] overflow-y-auto rounded-[var(--r-xl)] border border-[var(--border)] bg-[var(--overlay)] p-3 text-[var(--overlay-foreground)] shadow-[var(--shadow-lg)]"
      data-stitch-pop=""
      role="dialog"
      aria-label={`${label} options`}
      style={{ left: `clamp(8px, ${pos.left}px, calc(100vw - 300px))`, top: pos.top}}
      onKeyDown={(e) => {
        if (e.key === "Tab") trapTab(e, ref.current);
      }}
    >
      <div className="flex items-center justify-between gap-2 font-semibold text-[var(--text)]">
        <span>{label} options</span>
        <Btn variant="subtle" size="small" iconOnly className="size-7 p-0" aria-label="Close stitch options" title="Close (Esc)" onClick={() => onClose(true)}>
          <X width={13} height={13} />
        </Btn>
      </div>
      {st.type === "fill" && (
        <>
          <Row label="Fill angle" title="Direction of the stitch rows — changes how light reflects off the thread. Press [ or ] to nudge the angle">
            <Num value={st.angle} onChange={(v) => updateStitch(o.id, { angle: normAngle(v) })} unit="°" step={5} digits={1} />
          </Row>
          <Row label="Row spacing" title="Distance between fill rows — smaller is denser and covers more fabric; larger is lighter">
            <Num value={st.rowSpacing} onChange={(v) => updateStitch(o.id, { rowSpacing: v })} unit="mm" step={0.05} min={0.1} />
          </Row>
          <Row
            label="Underlay"
            title={
              st.underlayAuto
                ? "Underlay is automatic — foundation stitches chosen for this shape and fabric to prevent shifting"
                : "Underlay — foundation stitches sewn first beneath the fill to steady the fabric"
            }
          >
            <Toggle
              on={!!(st.underlay || st.underlayAuto)}
              onChange={(on) => updateStitch(o.id, on ? { underlay: true } : { underlay: false, underlayAuto: false })}
            />
          </Row>
        </>
      )}
      {st.type === "satin" && (
        <>
          {satinBandsPerOutline(o) && (
            <Row
              label={st.multi || o.paths.length > 1 ? "Thickness" : "Column width"}
              title={
                st.multi || o.paths.length > 1
                  ? "Thickness of this satin border — the width of the column. Keep under ~8 mm so stitches don't snag. Press [ or ] to nudge it"
                  : "Satin column width — keep under ~8 mm so stitches don't snag. Press [ or ] to nudge the width"
              }
            >
              <Num
                value={st.width}
                onChange={(v) => updateStitch(o.id, { width: v })}
                unit="mm"
                step={SATIN_WIDTH.step}
                min={SATIN_WIDTH.min}
                max={SATIN_WIDTH.max}
              />
            </Row>
          )}
          <Row label="Spacing" title="Zig-zag spacing — smaller packs stitches tighter for fuller shine; larger is lighter">
            <Num value={st.spacing} onChange={(v) => updateStitch(o.id, { spacing: v })} unit="mm" step={0.05} min={SATIN_SPACING.min} />
          </Row>
          <Row label="Pull compensation" title="Widens the column slightly so thread tension doesn't pull it narrower than drawn">
            <Num value={st.pullComp} onChange={(v) => updateStitch(o.id, { pullComp: v })} unit="mm" step={0.05} />
          </Row>
          <Row label="Reverse direction" title="Stitch from the other end to shorten jump threads">
            <Toggle on={!!st.reverse} onChange={(on) => updateStitch(o.id, { reverse: on })} />
          </Row>
        </>
      )}
      {st.type === "running" && (
        <>
          <Row label="Stitch length" title="Shorter follows tight curves smoothly; longer sews faster">
            <Num value={st.length} onChange={(v) => updateStitch(o.id, { length: v })} unit="mm" step={0.1} min={0.5} max={6} />
          </Row>
          <Row label="Passes" title="Number of thread passes along the line">
            <Seg
              label="Running stitch passes"
              value={st.beanRepeats >= 4 ? 4 : st.beanRepeats >= 2 ? 2 : 0}
              options={[
                [0, "Run", "Single running stitch — crisp, fine outline"],
                [2, "Triple", "Triple stitch — three passes per step for a bold, hand-stitched look"],
                [4, "Heavy", "Heavy stitch — five passes per step for an extra-bold line"],
              ]}
              onChange={(v) => updateStitch(o.id, { beanRepeats: v })}
            />
          </Row>
        </>
      )}
    </div>,
    document.body,
  );
}

function statFor(id: string) {
  const s = useStore.getState();
  const idx = s.doc.objects.findIndex((o) => o.id === id);
  const plan = s.plan;
  if (!plan || idx < 0) return "";
  return `${(stitchesPerObject(plan)[idx] ?? 0).toLocaleString()} stitches`;
}

const RAIL: ({ tool: Tool; title: string } | "-")[] = [
  { tool: "select", title: "Select (V) — move, resize, rotate and skew objects" },
  { tool: "pan", title: "Pan (H or hold Space) — move around the canvas" },
  { tool: "ruler", title: "Ruler (M) — drag to measure distance and angle in mm" },
  { tool: "node", title: "Edit nodes (A) — move, add, delete or smooth shape points" },
  "-",
  { tool: "pen", title: "Pen (P) — click for corners, drag for curves; click the first point to close" },
  { tool: "curve", title: "Curvature (U) — click points and the path curves smoothly through them; double-click a point for a corner" },
  { tool: "freehand", title: "Freehand (F) — sketch by hand with automatic curve smoothing" },
  { tool: "satin", title: "Satin column (S) — draw borders and strokes; scroll or press [ ] for width, Enter to finish" },
  {
    tool: "guides",
    title:
      "Stitch direction (D) — drag across a satin column to steer its stitch angle; drag an end to turn it; select a line and press Delete (or Alt-click) to remove it",
  },
  { tool: "rect", title: "Shape (R) — rectangles, polygons, stars, hearts, arrows and more" },
  { tool: "ellipse", title: "Ellipse (E) — draw ellipses (hold Shift for a circle)" },
  "-",
  { tool: "text", title: "Lettering (T) — click to place text in stitched embroidery fonts or regular fonts" },
  { tool: "gradient", title: "Gradient (G) — drag across a fill for colour gradients, shading or two-colour blends" },
  { tool: "builder", title: "Shape builder (B) — drag across overlapping shapes to merge regions, or hold Alt to delete" },
];

const railButtonClass = "size-9 flex-none rounded-[var(--r-md)]";

function RailButton({ tool, title, on, onClick }: { tool: Tool; title: string; on: boolean; onClick: () => void }) {
  const Icon = TOOL_ICONS[tool];
  return (
    <Btn
      variant={on ? "primary" : "subtle"}
      size="small"
      iconOnly
      className={`${railButtonClass} ${on ? "text-[var(--accent-fg)]" : "text-[var(--muted)]"}`}
      title={title}
      aria-label={title.split(" — ")[0]}
      aria-pressed={on}
      onClick={onClick}
    >
      <Icon width={17} height={17} />
    </Btn>
  );
}

export function ToolRail() {
  const tool = useStore((s) => s.tool);
  const setTool = useStore((s) => s.setTool);
  const setDialog = useStore((s) => s.setDialog);
  const attachRail = useScrollHint<HTMLElement>();
  return (
    <nav
      className="my-0.5 flex w-[calc(var(--sp-unit)*11.5)] shrink-0 flex-col items-center justify-self-center gap-1 overflow-y-auto rounded-[var(--r-2xl)] border border-[var(--border)] bg-[var(--bg-3)] px-0 py-2 shadow-[var(--shadow-sm)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      aria-label="Tools"
      ref={attachRail}
    >
      {RAIL.map((t, i) =>
        t === "-" ? (
          <div className="my-1 w-[calc(var(--sp-unit)*5.5)] border-t border-[var(--border)]" key={i} />
        ) : (
          <RailButton key={t.tool} tool={t.tool} title={t.title} on={tool === t.tool} onClick={() => setTool(t.tool)} />
        ),
      )}
      <div className="my-1 w-[calc(var(--sp-unit)*5.5)] border-t border-[var(--border)]" />
      <Btn variant="subtle" size="small" iconOnly className={`${railButtonClass} text-[var(--muted)]`} aria-label="Import" title="Import SVG artwork, an embroidery file or a picture" onClick={() => void importFile()}>
        <Import width={17} height={17} />
      </Btn>
      <Btn
        variant="subtle"
        size="small"
        iconOnly
        className={`${railButtonClass} text-[var(--muted)]`}
        aria-label="Auto-digitize"
        title="Auto-digitize a picture into embroidery stitches"
        onClick={() => setDialog("digitize")}
      >
        <Digitize width={17} height={17} />
      </Btn>
      <Btn
        variant="subtle"
        size="small"
        iconOnly
        className={`${railButtonClass} text-[var(--muted)]`}
        aria-label="Machine settings"
        title="Machine settings — your machine, its hoops and the colour in each needle"
        onClick={() => setDialog("needles")}
      >
        <Cog width={17} height={17} />
      </Btn>
    </nav>
  );
}

/** Auto-route satin columns: the quick button (the options are in Path ▸ Route). */
function AutoSatinBar() {
  return (
    <>
      <Btn
        size="small"
        title="Plan one continuous sewing order through the selected satin columns, hiding connecting travel lines underneath instead of leaving jumps (include running lines to guide where it travels)"
        onClick={() => {
          const err = autoRouteSatins();
          if (err) useStore.getState().toast(err, "error");
        }}
      >
        <Route width={13} height={13} /> Auto-route satins
      </Btn>
      <Btn
        variant="subtle"
        size="small"
        iconOnly
        aria-label="Auto-route options"
        title="Auto-route options — trims, keeping stitch order and keeping originals"
        onClick={() => openRoute("satin")}
      >
        <SlidersHorizontal width={14} height={14} />
      </Btn>
      <div className={contextSepClass} />
    </>
  );
}
