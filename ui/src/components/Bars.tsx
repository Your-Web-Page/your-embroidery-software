import { useRef } from "react";
import { Button as FluentButton } from "@fluentui/react-components";
import { House, MoveHorizontal, Route, SlidersHorizontal } from "lucide-react";
import {
  Digitize,
  Fabric as FabricIcon,
  Hoop,
  PullCompensation,
  RowSpacing,
  Spool,
  StitchAngle,
  StitchFill,
  StitchLength,
  StitchRunning,
  StitchSatin,
  Underlay,
} from "../icons/stitch";
import { TOOL_ICONS } from "../icons/toolIcons";
import { autoRouteSatins, autoRouteSelection } from "../lib/autoRoute";
import { openRoute } from "./RouteDialog";
import { textOnPath } from "../lib/textOps";
import { GradientToolBar, ShapeToolBar } from "./ToolOptions";
import { ArrangeButtons } from "./ArrangeTools";
import { BuilderToolBar, GuidesToolBar, NodeToolBar, ToolOptionsBar } from "./ToolOptions";
import { TextBar, useSelectedTextGroup } from "./Lettering";
import { ConvertMenuButton } from "./ConvertTools";
import { SplitToolBar } from "./SplitTool";
import { ArrowLeftRight, Circle, CircleCheck, Import, Layers3, Plus } from "lucide-react";
import { fitHoopToDesign, importFile, newDesign } from "../lib/actions";
import { OptimizeButton } from "./OptimizeMenu";
import { normAngle } from "../lib/geometry";
import { FABRICS } from "../lib/materials";
import { HOOPS, hoopIndex, hoopOf, type HoopPreset } from "../lib/hoops";
import { useHoopList } from "../lib/useHoops";
import { useStore } from "../store";
import { useScrollHint } from "../lib/useScrollHint";
import type { Fabric, StitchType, Tool } from "../types";
import { stitchesPerObject } from "../lib/planPerObject";
import { Btn, Num, SelectBox } from "./ui";

/** Hoop presets grouped by brand (option values are indices into the list). */
export function HoopOptions({ hoops = HOOPS }: { hoops?: HoopPreset[] }) {
  const groups = [...new Set(hoops.map((h) => h.brand))];
  return (
    <>
      {groups.map((g) => (
        <optgroup key={g} label={g}>
          {hoops.map((h, i) =>
            h.brand === g ? (
              <option key={h.name} value={i} title={`${h.width} × ${h.height} mm (width × height)`}>
                {h.name}
              </option>
            ) : null,
          )}
        </optgroup>
      ))}
    </>
  );
}

export { FABRICS } from "../lib/materials";

export function TitleBar() {
  const doc = useStore((s) => s.doc);
  const saved = useStore((s) => s.saved);
  const commit = useStore((s) => s.commit);
  const setDialog = useStore((s) => s.setDialog);
  const tabCount = useStore((s) => s.tabs.length);
  const hoops = useHoopList();
  const hoopIdx = hoopIndex(doc.hoop);
  // a title-bar edit settles on blur, so its recent row is updated once, not per key
  const nameAtFocus = useRef(doc.name);
  const tabAtFocus = useRef(useStore.getState().activeTab);
  return (
    <div className="titlebar">
      <button className="icon-btn home-btn" title="Start screen — recent designs" aria-label="Start screen" onClick={() => useStore.getState().showStart()}>
        <House size={15} />
      </button>
      <input
        className="docname"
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
        <button className="icon-btn" title="New design (Ctrl+T)" aria-label="New design" onClick={() => useStore.getState().newTab(newDesign())}>
          <Plus size={14} />
        </button>
      )}
      <span className={`saved ${saved ? "" : "dirty"}`} title={saved ? "All changes saved" : "Unsaved changes — press Ctrl+S / ⌘S to save"}>
        {saved ? <CircleCheck size={13} /> : <Circle size={11} />}
        {saved ? "Saved" : "Edited"}
      </span>
      <label
        className="sel-icon"
        title="Fabric preset — tunes stitch density and underlay for this fabric; calibrate it with a sewn swatch to set pull compensation"
      >
        <FabricIcon size={14} />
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
        className="sel-icon hoop"
        title={`Hoop: ${doc.hoop.name} (${doc.hoop.width} × ${doc.hoop.height} mm) — your design must fit inside this sewing area`}
      >
        <Hoop size={14} />
        <SelectBox
          aria-label="Hoop"
          title={`Hoop: ${doc.hoop.name} (${doc.hoop.width} × ${doc.hoop.height} mm) — your design must fit inside this sewing area`}
          value={String(hoopIdx >= 0 ? hoopIdx : "custom")}
          onChange={(e) => {
            if (e.target.value === "fit") return fitHoopToDesign();
            if (e.target.value === "manage") return setDialog("hoops");
            const h = hoops[+e.target.value];
            if (h) commit((d) => ({ ...d, hoop: hoopOf(h) }));
          }}
        >
          {hoopIdx < 0 && <option value="custom">{`Custom ${doc.hoop.width} × ${doc.hoop.height} mm`}</option>}
          <HoopOptions hoops={hoops} />
          <optgroup label="Custom">
            <option value="fit" disabled={!doc.objects.length}>
              Fit to the design
            </option>
            <option value="manage">Manage hoops…</option>
          </optgroup>
        </SelectBox>
      </label>
      <div className="spacer" />
      <OptimizeButton />
      <FluentButton
        appearance="primary"
        size="small"
        onClick={() => setDialog("export")}
        title="Run pre-flight checks and export a stitch file for your embroidery machine"
      >
        Export
      </FluentButton>
    </div>
  );
}

const TYPES: { id: StitchType; icon: React.ReactNode; title: string; tip: string }[] = [
  {
    id: "running",
    icon: <StitchRunning size={14} />,
    title: "Running stitch",
    tip: "Line stitch — crisp single or triple running stitch for outlines and fine details",
  },
  {
    id: "satin",
    icon: <StitchSatin size={14} />,
    title: "Satin column",
    tip: "Satin column — tight side-to-side stitches for smooth, shiny borders and lettering",
  },
  { id: "fill", icon: <StitchFill size={14} />, title: "Fill", tip: "Fill — rows of stitches to cover solid areas" },
];

export function ContextBar() {
  const ref = useScrollHint<HTMLDivElement>(undefined, "x");
  return (
    <div className="ctx-scroll" ref={ref}>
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
  if (tool === "pen" || tool === "freehand" || tool === "satin") return <ToolOptionsBar tool={tool} />;
  if (tool === "curve") return <ToolOptionsBar tool="pen" />;
  if (tool === "gradient") return <GradientToolBar />;
  if (tool === "node") return <NodeToolBar />;
  if (tool === "builder") return <BuilderToolBar />;
  if (tool === "guides") return <GuidesToolBar />;
  if (tool === "split") return <SplitToolBar />;
  if (tool === "rect") return <ShapeToolBar />;
  if (textGroup) return <TextBar group={textGroup} />;
  const sel = doc.objects.filter((o) => selection.includes(o.id));
  if (!sel.length)
    return (
      <div className="contextbar">
        <span className="ctx-help">Select an object on the canvas to edit its stitch settings</span>
      </div>
    );
  if (sel.length > 1)
    return (
      <div className="contextbar">
        <span className="obj-name">
          <Layers3 size={14} />
          <span>{sel.length} objects selected</span>
        </span>
        <div className="vsep" />
        <ArrangeButtons count={sel.length} />
        <div className="vsep" />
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
            <div className="vsep" />
          </>
        )}
        {sel.some((o) => o.stitch.type === "satin") && sel.every((o) => o.stitch.type === "satin" || o.stitch.type === "running") && <AutoSatinBar />}
        {sel.every((o) => o.stitch.type === "running") && (
          <>
            <Btn
              size="small"
              icon={<Route size={13} />}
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
            <div className="vsep" />
          </>
        )}
        <ConvertMenuButton objects={sel} />
        <div className="seg" role="group" aria-label="Stitch type">
          {TYPES.map((t) => (
            <button
              key={t.id}
              title={`Switch all selected objects to ${t.title.toLowerCase()}`}
              className={sel.every((o) => o.stitch.type === t.id) ? "on" : ""}
              onClick={() => {
                useStore.getState().checkpoint();
                for (const o of sel) useStore.getState().updateStitch(o.id, { type: t.id }, true);
              }}
            >
              {t.icon}
            </button>
          ))}
        </div>
      </div>
    );
  const o = sel[0];
  const st = o.stitch;
  const thread = doc.threads.find((t) => t.id === o.thread);
  return (
    <div className="contextbar">
      <span className="obj-name">
        <span className="swatch" style={{ background: thread?.color }} />
        <span>{o.name}</span>
      </span>
      <div className="seg" role="group" aria-label="Stitch type">
        {TYPES.map((t) => (
          <button key={t.id} title={t.tip} className={st.type === t.id ? "on" : ""} onClick={() => updateStitch(o.id, { type: t.id })}>
            {t.icon}
          </button>
        ))}
      </div>
      {st.type === "fill" && (
        <>
          <label className="ctx-field" title="Fill angle — direction of the stitch rows (changes how light reflects off the thread; press [ or ] to nudge)">
            <StitchAngle size={13} />
            <span className="sr-only">Fill angle</span>
            <Num value={st.angle} onChange={(v) => updateStitch(o.id, { angle: normAngle(v) })} unit="°" step={5} digits={1} />
          </label>
          <label className="ctx-field" title="Row spacing — distance between fill rows (smaller is denser and covers more fabric; larger is lighter)">
            <RowSpacing size={13} />
            <span className="sr-only">Row spacing</span>
            <Num value={st.rowSpacing} onChange={(v) => updateStitch(o.id, { rowSpacing: v })} unit="mm" step={0.05} min={0.1} />
          </label>
          <div className="vsep" />
          <div
            className="seg"
            title={
              st.underlayAuto
                ? "Underlay is automatic — foundation stitches chosen for this shape and fabric to prevent shifting"
                : "Underlay — foundation stitches sewn first beneath the fill to steady the fabric"
            }
          >
            <button
              className={st.underlay || st.underlayAuto ? "on" : ""}
              onClick={() => updateStitch(o.id, st.underlay || st.underlayAuto ? { underlay: false, underlayAuto: false } : { underlay: true })}
            >
              <Underlay size={13} /> Underlay
            </button>
          </div>
        </>
      )}
      {st.type === "satin" && (
        <>
          {o.paths.length === 1 && (
            <label className="ctx-field" title="Satin column width — press [ or ] to nudge (keep under ~8 mm so stitches don't snag)">
              <MoveHorizontal size={13} />
              <span className="sr-only">Column width</span>
              <Num value={st.width} onChange={(v) => updateStitch(o.id, { width: v })} unit="mm" step={0.2} min={0.5} max={12} />
            </label>
          )}
          <label className="ctx-field" title="Zig-zag spacing — smaller packs stitches tighter for fuller shine; larger is lighter">
            <RowSpacing size={13} />
            <span className="sr-only">Zig-zag spacing</span>
            <Num value={st.spacing} onChange={(v) => updateStitch(o.id, { spacing: v })} unit="mm" step={0.05} min={0.1} />
          </label>
          <label className="ctx-field" title="Pull compensation — widens the column slightly so thread tension doesn't pull it narrower than drawn">
            <PullCompensation size={13} />
            <span className="sr-only">Pull compensation</span>
            <Num value={st.pullComp} onChange={(v) => updateStitch(o.id, { pullComp: v })} unit="mm" step={0.05} />
          </label>
          <button
            className={`icon-btn ${st.reverse ? "on" : ""}`}
            title={
              st.reverse
                ? "Sewing direction reversed — click to stitch from the original start"
                : "Reverse sewing direction — stitch from the other end to shorten jump threads"
            }
            aria-pressed={!!st.reverse}
            onClick={() => updateStitch(o.id, { reverse: !st.reverse })}
          >
            <ArrowLeftRight size={14} />
          </button>
        </>
      )}
      {st.type === "running" && (
        <>
          <label className="ctx-field" title="Stitch length — shorter follows tight curves smoothly, longer sews faster">
            <StitchLength size={13} />
            <span className="sr-only">Stitch length</span>
            <Num value={st.length} onChange={(v) => updateStitch(o.id, { length: v })} unit="mm" step={0.1} min={0.5} max={6} />
          </label>
          <div className="seg" title="Number of thread passes along the line">
            <button
              className={st.beanRepeats < 2 ? "on" : ""}
              title="Single running stitch — crisp, fine outline"
              onClick={() => updateStitch(o.id, { beanRepeats: 0 })}
            >
              Run
            </button>
            <button
              className={st.beanRepeats >= 2 && st.beanRepeats < 4 ? "on" : ""}
              title="Triple stitch — three passes per step for a bold, hand-stitched look"
              onClick={() => updateStitch(o.id, { beanRepeats: 2 })}
            >
              Triple
            </button>
            <button
              className={st.beanRepeats >= 4 ? "on" : ""}
              title="Heavy stitch — five passes per step for an extra-bold line"
              onClick={() => updateStitch(o.id, { beanRepeats: 4 })}
            >
              Heavy
            </button>
          </div>
        </>
      )}
      <ConvertMenuButton objects={sel} />
      <div className="spacer" />
      <span className="stat" title="Stitches generated for this object">
        {statFor(o.id)}
      </span>
    </div>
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
  { tool: "cut", title: "Cutter (C) — click a line to split it, or drag across a fill to cut it in two where the line crosses it" },
  {
    tool: "split",
    title: "Split into satins (K) — drag cut lines across a fill and Alt-drag direction lines; Enter turns each part into a satin sewn that way",
  },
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

function RailButton({ tool, title, on, onClick }: { tool: Tool; title: string; on: boolean; onClick: () => void }) {
  const Icon = TOOL_ICONS[tool];
  return (
    <button className={`icon-btn ${on ? "on" : ""}`} title={title} aria-label={title.split(" — ")[0]} aria-pressed={on} onClick={onClick}>
      <Icon size={17} />
    </button>
  );
}

export function ToolRail() {
  const tool = useStore((s) => s.tool);
  const setTool = useStore((s) => s.setTool);
  const setDialog = useStore((s) => s.setDialog);
  const attachRail = useScrollHint<HTMLElement>();
  return (
    <nav className="toolrail" aria-label="Tools" ref={attachRail}>
      {RAIL.map((t, i) =>
        t === "-" ? (
          <div className="grp-sep" key={i} />
        ) : (
          <RailButton key={t.tool} tool={t.tool} title={t.title} on={tool === t.tool} onClick={() => setTool(t.tool)} />
        ),
      )}
      <div className="grp-sep" />
      <button className="icon-btn" aria-label="Import" title="Import SVG artwork, an embroidery file or a picture" onClick={() => void importFile()}>
        <Import size={17} />
      </button>
      <button className="icon-btn" aria-label="Auto-digitize" title="Auto-digitize a picture into embroidery stitches" onClick={() => setDialog("digitize")}>
        <Digitize size={17} />
      </button>
      <button
        className="icon-btn"
        aria-label="Thread colours"
        title="Thread colours — match spools, manage My threads and merge similar colours"
        onClick={() => setDialog("threads")}
      >
        <Spool size={17} />
      </button>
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
        <Route size={13} /> Auto-route satins
      </Btn>
      <button
        className="icon-btn"
        aria-label="Auto-route options"
        title="Auto-route options — trims, keeping stitch order and keeping originals"
        onClick={() => openRoute("satin")}
      >
        <SlidersHorizontal size={14} />
      </button>
      <div className="vsep" />
    </>
  );
}
