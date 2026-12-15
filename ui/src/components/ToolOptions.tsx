// Context bar while a drawing tool is active: what the tool will create and
// how it behaves.

import {
  AlignHorizontalJustifyCenter,
  ChevronDown,
  Combine,
  AlignVerticalJustifyCenter,
  CircleDashed,
  Link2,
  PenLine,
  PenTool,
  Scissors,
  Shapes,
  Spline,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import { MoveHorizontal } from "lucide-react";
import { GradientTool, StitchAngle, StitchLength, StitchSatin } from "../icons/stitch";
import { alignSelected, breakNodes, deleteNodes, joinSelected, nodeType, segmentType, toggleClosedSelected } from "../lib/nodeActions";
import { combineShapes } from "../lib/arrange";
import { divideSelection, builderTargets } from "../lib/shapeBuilder";
import { SHAPE_KINDS } from "../lib/shapeOps";
import { ShapeGlyph } from "../icons/shapes";
import { ShapePickerDialog } from "./ShapePicker";
import { RAMP_PROFILES, rampMembers, rampOf, removeRamp, selectedRamp, updateRamp } from "../lib/ramp";
import { useStore } from "../store";
import { is2D, selectedGradient } from "../lib/gradient";
import { GradientBarCompact, KindPicker, RowStylePicker } from "./GradientPanel";
import { CheckBox, Num, RangeSlider, Seg, Btn, SelectBox } from "./ui";
import { GuideActions } from "./SatinGuides";

type DrawTool = "pen" | "curve" | "freehand" | "satin";

const isMac = typeof navigator !== "undefined" && navigator.platform.toLowerCase().includes("mac");
const modName = isMac ? "⌘" : "Ctrl";
const altName = isMac ? "⌥" : "Alt";

function HelpLine({ text }: { text: string }) {
  return (
    <span className="ctx-help" title={text}>
      {text}
    </span>
  );
}

export function ToolOptionsBar({ tool }: { tool: DrawTool }) {
  const opts = useStore((s) => s.toolOptions);
  const set = useStore((s) => s.setToolOptions);
  if (tool === "pen" || tool === "curve")
    return (
      <div className="contextbar">
        <span className="obj-name">
          {tool === "curve" ? <Spline size={14} /> : <PenTool size={14} />}
          <span>{tool === "curve" ? "Curvature" : "Pen"}</span>
        </span>
        <Seg
          label="Stitch"
          value={opts.pen.stitch}
          options={[
            ["running", "Run", "Single running stitch — crisp, lightweight outline"],
            ["triple", "Triple", "Triple stitch (three passes per step) — bold, hand-stitched look"],
          ]}
          onChange={(v) => set("pen", { stitch: v })}
        />
        <label className="ctx-field" title="Running stitch length — shorter follows tight curves better, longer sews faster">
          <StitchLength size={13} />
          <span className="sr-only">Stitch length</span>
          <Num value={opts.pen.length} unit="mm" step={0.1} min={0.5} max={8} onChange={(v) => set("pen", { length: v })} />
        </label>
        <span className="ctx-group">
          <span className="ctx-label">Closed shapes</span>
          <Seg
            label="Closed shapes"
            value={opts.pen.closed}
            options={[
              ["run", "Outline", "A closed path stays a stitched outline"],
              ["fill", "Fill", "A closed path becomes a filled area"],
            ]}
            onChange={(v) => set("pen", { closed: v })}
          />
        </span>
        <HelpLine
          text={
            tool === "curve"
              ? `Click points and the path curves smoothly through them · double-click a point for a corner · Enter or Esc finishes · Hold ${modName} to skip snapping`
              : `Click for corners · Drag for curves · ${altName}+drag breaks handles · Space moves point · Hold ${modName} to skip snapping · ${altName}-click deletes a point`
          }
        />
      </div>
    );
  if (tool === "freehand")
    return (
      <div className="contextbar">
        <span className="obj-name">
          <PenLine size={14} />
          <span>Freehand</span>
        </span>
        <Seg
          label="Output"
          value={opts.freehand.output}
          options={[
            ["running", "Run", "Single running stitch along your sketched line"],
            ["triple", "Triple", "Bold triple stitch (three passes per step) along your line"],
            ["satin", "Satin", "Smooth satin column following your sketched stroke"],
          ]}
          onChange={(v) => set("freehand", { output: v })}
        />
        {opts.freehand.output === "satin" && (
          <label className="ctx-field" title="Satin column width — keep under ~8 mm so stitches don't snag">
            <MoveHorizontal size={13} />
            <span className="sr-only">Column width</span>
            <Num value={opts.freehand.width} unit="mm" step={0.1} min={0.5} max={12} onChange={(v) => set("freehand", { width: v })} />
          </label>
        )}
        <label className="ctx-field ctx-slider" title="Stroke smoothing — higher values steady hand wobble and produce cleaner curves">
          Smoothing
          <RangeSlider
            aria-label="Freehand smoothing"
            min={0}
            max={1}
            step={0.05}
            value={opts.freehand.smoothing}
            onChange={(_, d) => set("freehand", { smoothing: d.value })}
          />
          <span className="ctx-val">{Math.round(opts.freehand.smoothing * 100)}%</span>
        </label>
        <label className="ctx-field" title="Sharp-corner angle — turns sharper than this stay corners instead of rounding out">
          Corners
          <Num value={opts.freehand.corners ?? 65} unit="°" step={5} min={10} max={170} digits={0} onChange={(v) => set("freehand", { corners: v })} />
        </label>
        <CheckBox
          label="Straight lines"
          title="Turn nearly straight parts of your sketch into crisp straight lines"
          checked={opts.freehand.lines ?? true}
          onChange={(_, d) => set("freehand", { lines: !!d.checked })}
        />
        <span className="ctx-group">
          <span className="ctx-label">Closed shapes</span>
          <Seg
            label="Closed shapes"
            value={opts.freehand.closed}
            options={[
              ["run", "Outline", "A stroke that loops back to its start stays an outline"],
              ["fill", "Fill", "A stroke that loops back to its start becomes a filled area"],
            ]}
            onChange={(v) => set("freehand", { closed: v })}
          />
        </span>
        <HelpLine text="Your sketch becomes a smooth, editable curve — refine points afterwards with Edit nodes (A)" />
      </div>
    );
  return (
    <div className="contextbar">
      <span className="obj-name">
        <StitchSatin size={14} />
        <span>Satin column</span>
      </span>
      <label className="ctx-field" title="Width for the next point you place (adjust on the fly with scroll wheel or [ ])">
        <MoveHorizontal size={13} />
        <span className="sr-only">Width of the next point</span>
        <Num value={opts.satin.width} unit="mm" step={0.1} min={0.3} max={15} onChange={(v) => set("satin", { width: v })} />
      </label>
      <Seg
        label="New satins"
        value={!!opts.satin.twoSides}
        options={
          [
            [
              false,
              "Centre line",
              "Draw one centre line — the column keeps an even width around it (varying the width point by point gives it two sides instead)",
            ],
            [true, "Two sides", "Draw both sides (rails) of the column, so you can shape each one separately with Edit nodes (A)"],
          ] as const
        }
        onChange={(v) => set("satin", { twoSides: v })}
      />
      <HelpLine
        text={`Drag for curves · Scroll over a point to change its width · Click a segment to add a point · ${altName}-click to delete · Click first point to close`}
      />
    </div>
  );
}

/** Context bar of the gradient tool. */
export function GradientToolBar() {
  useStore((s) => s.selection);
  useStore((s) => s.doc);
  const mode = useStore((s) => s.toolOptions.gradient.kind);
  const setOpts = useStore((s) => s.setToolOptions);
  const sg = selectedGradient();
  const kind = sg?.params.kind;
  const gmode = useStore((s) => s.toolOptions.gradient.mode) ?? "colour";
  const ramped = selectedRamp();
  const modeSeg = (
    <Seg
      label="Gradient type"
      value={gmode}
      options={
        [
          ["colour", "Colour", "Multi-colour gradient across a shape (linear, radial, mesh or freeform points)"],
          ["density", "Density", "Single-colour shading — rows transition from dense to open along your drag"],
          ["blend", "Blend", "Two-colour fade — the shape's colour opens up while a second needle colour fills in"],
        ] as const
      }
      onChange={(id) => setOpts("gradient", { mode: id })}
    />
  );
  if (ramped || gmode !== "colour") return <RampToolBar modeSeg={modeSeg} />;
  const help =
    kind === "mesh"
      ? `Click inside to split the mesh · Drag points to warp · Shift-click to select several · ${altName}-click / Del removes lines · Pick a needle to colour selected points`
      : kind === "freeform"
        ? `Click the shape to add a colour point · Drag points to move · Drag the outer ring to adjust its reach · ${altName}-click / Del removes it`
        : `Drag the ends to steer · Drag stops along the line · Click the line to add a stop · ${altName}-click a stop to remove it`;
  return (
    <div className="contextbar">
      <span className="obj-name">
        <GradientTool size={14} />
        <span>Gradient</span>
      </span>
      {modeSeg}
      {sg ? (
        <>
          <GradientBarCompact group={sg.group} />
          <HelpLine text={help} />
        </>
      ) : (
        <>
          <span className="ctx-group">
            <span className="ctx-label">New</span>
            <KindPicker value={mode} compact onChange={(k) => setOpts("gradient", { kind: k })} />
          </span>
          <HelpLine
            text={
              is2D(mode)
                ? mode === "mesh"
                  ? "Click a closed shape to create a colour mesh and add a point where you click"
                  : "Click a closed shape to start a freeform gradient with a colour point where you click"
                : "Select a closed shape, then drag across it to set the gradient direction (Shift: 45° steps)"
            }
          />
        </>
      )}
    </div>
  );
}

/** Context bar of the Shape tool: which shape, its sides or petals, corner radius. */
export function ShapeToolBar() {
  const o = useStore((s) => s.toolOptions.shape);
  const set = useStore((s) => s.setToolOptions);
  const up = (p: Partial<typeof o>) => set("shape", p);
  const [picking, setPicking] = useState(false);
  const counted = o.kind === "polygon" || o.kind === "star" || o.kind === "gear" || o.kind === "flower";
  return (
    <div className="contextbar">
      <span className="obj-name">
        <Shapes size={14} />
        <span>Shape</span>
      </span>
      <span className="ctx-group">
        <span className="ctx-label">Shape</span>
        <Btn size="small" title="Pick the shape to draw — then drag on the canvas to place it" aria-haspopup="dialog" onClick={() => setPicking(true)}>
          <ShapeGlyph kind={o.kind} size={14} />
          {SHAPE_KINDS.find((s) => s.kind === o.kind)?.name ?? "Shape"}
          <ChevronDown size={12} />
        </Btn>
      </span>
      {counted && (
        <label
          className="ctx-field"
          title={
            o.kind === "star"
              ? "Number of star points"
              : o.kind === "gear"
                ? "Number of gear teeth"
                : o.kind === "flower"
                  ? "Number of petals"
                  : "Number of polygon sides"
          }
        >
          {o.kind === "star" ? "Points" : o.kind === "gear" ? "Teeth" : o.kind === "flower" ? "Petals" : "Sides"}
          <Num value={o.sides} min={3} max={40} step={1} digits={0} onChange={(v) => up({ sides: Math.round(v) })} />
        </label>
      )}
      {o.kind === "star" && (
        <label className="ctx-field" title="How deep the star's valleys dip inwards — smaller values make sharper spikes">
          Inner
          <Num value={Math.round(o.inner * 100)} min={5} max={95} step={5} digits={0} unit="%" onChange={(v) => up({ inner: v / 100 })} />
        </label>
      )}
      <label className="ctx-field" title="Corner rounding radius — 0 mm leaves crisp sharp corners">
        Corners
        <Num value={o.radius} min={0} max={50} step={0.5} unit="mm" onChange={(v) => up({ radius: Math.max(0, v) })} />
      </label>
      <HelpLine text="Drag to draw · Hold Shift for a square or regular shape · The new shape is selected when you release · Round corners later with Edit nodes (A) or Path ▸ Effects" />
      {picking && <ShapePickerDialog value={o.kind} onPick={(kind) => up({ kind })} onClose={() => setPicking(false)} />}
    </div>
  );
}

/** Small node-type icons (lucide has none for these). */
function NodeIcon({ kind }: { kind: "corner" | "smooth" | "symmetric" | "line" | "curve" }) {
  const st = { fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
      {kind === "corner" && (
        <>
          <path d="M2 13 L8 4 L14 13" {...st} />
          <rect x="6" y="2" width="4" height="4" fill="currentColor" />
        </>
      )}
      {(kind === "smooth" || kind === "symmetric") && (
        <>
          <path d="M2 13 C4 4 12 4 14 13" {...st} />
          <path d={kind === "symmetric" ? "M3 6.3 H13" : "M5 6.3 H14.5"} {...st} strokeWidth={1} />
          <circle cx={kind === "symmetric" ? 8 : 9.5} cy="6.3" r="2" fill="currentColor" />
          <circle cx={kind === "symmetric" ? 3 : 5} cy="6.3" r="1.1" fill="currentColor" />
          <circle cx={kind === "symmetric" ? 13 : 14.5} cy="6.3" r="1.1" fill="currentColor" />
        </>
      )}
      {kind === "line" && (
        <>
          <path d="M3 12 L13 4" {...st} />
          <rect x="1.5" y="10.5" width="3" height="3" fill="currentColor" />
          <rect x="11.5" y="2.5" width="3" height="3" fill="currentColor" />
        </>
      )}
      {kind === "curve" && (
        <>
          <path d="M3 12 C3 4 13 12 13 4" {...st} />
          <rect x="1.5" y="10.5" width="3" height="3" fill="currentColor" />
          <rect x="11.5" y="2.5" width="3" height="3" fill="currentColor" />
        </>
      )}
    </svg>
  );
}

/** Node tool: what the selected points become. */
export function NodeToolBar() {
  const nodeSel = useStore((s) => s.nodeSel);
  const selection = useStore((s) => s.selection);
  const prefs = useStore((s) => s.prefs);
  const n = nodeSel.length;
  const none = !n;
  const B = ({
    title,
    disabledTitle,
    onClick,
    children,
    disabled,
  }: {
    title: string;
    disabledTitle?: string;
    onClick: () => void;
    children: React.ReactNode;
    disabled?: boolean;
  }) => {
    const off = disabled ?? none;
    return (
      <button className="icon-btn" title={off ? (disabledTitle ?? "Select one or more points first") : title} onClick={onClick} disabled={off}>
        {children}
      </button>
    );
  };
  return (
    <div className="contextbar">
      <span className="obj-name">
        <Spline size={14} />
        <span>{n ? `${n} point${n > 1 ? "s" : ""}` : selection.length ? "Points" : "Edit nodes"}</span>
      </span>
      <div className="vsep" />
      <B title="Corner point — sharp turn with independent handles (Shift+C)" onClick={() => nodeType("corner")}>
        <NodeIcon kind="corner" />
      </B>
      <B title="Smooth point — keeps handles in line for a flowing curve (Shift+S)" onClick={() => nodeType("smooth")}>
        <NodeIcon kind="smooth" />
      </B>
      <B title="Symmetric point — keeps both curve handles equal and mirrored (Shift+Y)" onClick={() => nodeType("symmetric")}>
        <NodeIcon kind="symmetric" />
      </B>
      <div className="vsep" />
      <B
        title="Straighten segments between the selected points (Shift+L)"
        disabled={n < 2}
        disabledTitle="Select at least 2 points to straighten the segment between them"
        onClick={() => segmentType("line")}
      >
        <NodeIcon kind="line" />
      </B>
      <B
        title="Curve segments between the selected points (Shift+U)"
        disabled={n < 2}
        disabledTitle="Select at least 2 points to curve the segment between them"
        onClick={() => segmentType("curve")}
      >
        <NodeIcon kind="curve" />
      </B>
      <div className="vsep" />
      <B title="Split the path apart at the selected points (Shift+B)" onClick={breakNodes}>
        <Scissors size={15} />
      </B>
      <B
        title="Join two selected end points into one continuous path (Shift+J)"
        disabled={n !== 2}
        disabledTitle="Select exactly 2 open end points to join them"
        onClick={joinSelected}
      >
        <Link2 size={15} />
      </B>
      <B title="Close an open path, or open a closed shape at the selected point" onClick={toggleClosedSelected}>
        <CircleDashed size={15} />
      </B>
      <div className="vsep" />
      <B
        title="Align the selected points horizontally along one row"
        disabled={n < 2}
        disabledTitle="Select at least 2 points to align"
        onClick={() => alignSelected("h")}
      >
        <AlignVerticalJustifyCenter size={15} />
      </B>
      <B
        title="Align the selected points vertically along one column"
        disabled={n < 2}
        disabledTitle="Select at least 2 points to align"
        onClick={() => alignSelected("v")}
      >
        <AlignHorizontalJustifyCenter size={15} />
      </B>
      <div className="vsep" />
      <B title="Delete selected points while preserving the curve (Del) · Shift+Del removes them directly" onClick={() => deleteNodes(true)}>
        <Trash2 size={15} />
      </B>
      <HelpLine
        text={
          n
            ? `Drag to move · Arrows nudge ${prefs.nodeNudge} mm (Shift: ${prefs.nodeNudgeBig} mm) · Shift+drag moves straight · Hold ${modName} to skip snapping`
            : `Click or drag a box to select points · Shift adds · ${modName}+A selects all · Click a path to add a point · ${altName}-click deletes`
        }
      />
    </div>
  );
}

/** Gradient tool, Density / Blend: the ramp of the selection and the defaults for new ones. */
function RampToolBar({ modeSeg }: { modeSeg: React.ReactNode }) {
  useStore((s) => s.doc);
  useStore((s) => s.selection);
  const opts = useStore((s) => s.toolOptions.gradient);
  const set = useStore((s) => s.setToolOptions);
  const o = selectedRamp();
  const r = rampOf(o);
  const members = o ? rampMembers(useStore.getState().doc, o.id) : [];
  const profile = r?.profile ?? opts.profile ?? "linear";
  const dense = r?.dense ?? opts.dense ?? 0.25;
  const sparse = r?.sparse ?? opts.sparse ?? 2;
  // edits go to the selected ramp (and are the defaults for the next one)
  const change = (patch: { profile?: typeof profile; dense?: number; sparse?: number }) => {
    set("gradient", patch);
    if (o) updateRamp(o.id, patch);
  };
  return (
    <div className="contextbar">
      <span className="obj-name">
        <GradientTool size={14} />
        <span>Gradient</span>
      </span>
      {modeSeg}
      <div className="vsep" />
      <label className="ctx-field" title="How quickly the stitch spacing opens up from dense to light">
        Profile
        <SelectBox value={profile} onChange={(e) => change({ profile: e.target.value as typeof profile })}>
          {RAMP_PROFILES.map((p) => (
            <option key={p.id} value={p.id} title={p.hint}>
              {p.label}
            </option>
          ))}
        </SelectBox>
      </label>
      <label className="ctx-field" title="Row spacing at the densest end — smaller means fuller coverage">
        Dense
        <Num value={dense} unit="mm" step={0.05} min={0.1} max={2} onChange={(v) => change({ dense: v })} />
      </label>
      <label className="ctx-field" title="Row spacing at the lightest end — larger lets more fabric or the second colour show">
        Open
        <Num value={sparse} unit="mm" step={0.1} min={0.3} max={8} onChange={(v) => change({ sparse: v })} />
      </label>
      {o && <RowStylePicker objects={members} />}
      {o && (
        <Btn variant="subtle" size="small" title="Convert back to a plain even fill (a blend keeps its first colour)" onClick={() => removeRamp(o.id)}>
          <Trash2 size={13} /> Remove
        </Btn>
      )}
      <HelpLine
        text={
          o
            ? `${members.length > 1 ? "Colour blend" : "Density gradient"} · Drag the filled dot (dense end) or open ring (light end) · Drag across again to change direction`
            : opts.mode === "blend"
              ? "Drag across a fill: its colour fades out while the active needle colour fades in"
              : "Drag across a fill: dense where you start, open where you end · Hold Shift for 45° steps"
        }
      />
    </div>
  );
}

/** Boolean icons: two overlapping squares, the result filled. */
function BoolIcon({ op }: { op: "unite" | "minusFront" | "intersect" | "exclude" | "divide" }) {
  const a = "M2 2 H10 V10 H2 Z";
  const b = "M6 6 H14 V14 H6 Z";
  const st = { stroke: "currentColor", strokeWidth: 1.2, fill: "none" };
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
      {op === "unite" && <path d="M2 2 H10 V6 H14 V14 H6 V10 H2 Z" fill="currentColor" />}
      {op === "minusFront" && <path d="M2 2 H10 V6 H6 V10 H2 Z" fill="currentColor" />}
      {op === "intersect" && <path d="M6 6 H10 V10 H6 Z" fill="currentColor" />}
      {op === "exclude" && <path d="M2 2 H10 V6 H6 V10 H2 Z M10 6 H14 V14 H6 V10 H10 Z" fill="currentColor" />}
      {op === "divide" && <path d="M2 2 H10 V10 H2 Z M6 6 H14 V14 H6 Z" fill="none" stroke="currentColor" strokeWidth="1.2" strokeDasharray="1.6 1" />}
      <path d={a} {...st} opacity={op === "divide" ? 0 : 0.6} />
      <path d={b} {...st} opacity={op === "divide" ? 0 : 0.6} />
    </svg>
  );
}

/** Stitch direction: the selected satin's guides — auto at corners, clear. */
export function GuidesToolBar() {
  return (
    <div className="contextbar">
      <span className="ctx-title">
        <StitchAngle size={13} /> Stitch direction
      </span>
      <GuideActions compact />
      <HelpLine
        text={`Drag across a satin column to steer its stitch angle · Drag an end to rotate · Click a line, then Delete (or ${altName}-click) to remove it · Shift: 15° steps`}
      />
    </div>
  );
}

/** Shape Builder: merge / delete mode, divide and the classic booleans. */
export function BuilderToolBar() {
  useStore((s) => s.selection);
  useStore((s) => s.doc);
  const mode = useStore((s) => s.toolOptions.builder.mode);
  const set = useStore((s) => s.setToolOptions);
  const n = builderTargets().length;
  const ops: [Parameters<typeof combineShapes>[0], string][] = [
    ["unite", "Unite — merge all selected shapes into one outline"],
    ["minusFront", "Minus front — cut the upper shapes out of the bottom shape"],
    ["intersect", "Intersect — keep only the overlapping area"],
    ["exclude", "Exclude — keep non-overlapping areas and punch holes where shapes overlap"],
  ];
  return (
    <div className="contextbar">
      <span className="obj-name">
        <Combine size={14} />
        <span>{n ? `Shape builder · ${n} shape${n > 1 ? "s" : ""}` : "Shape builder"}</span>
      </span>
      <Seg
        label="Drag across regions to"
        value={mode}
        options={
          [
            ["merge", "Merge", "Drag across overlapping regions to merge them into one shape"],
            ["delete", "Delete", `Drag across regions to remove them (or hold ${altName} in Merge mode)`],
          ] as const
        }
        onChange={(v) => set("builder", { mode: v })}
      />
      <div className="vsep" />
      <button
        className="icon-btn"
        title={n < 1 ? "Select a shape first to divide its overlapping pieces" : "Divide — split every overlapping region into its own separate shape"}
        disabled={n < 1}
        onClick={() => void divideSelection()}
      >
        <BoolIcon op="divide" />
      </button>
      {ops.map(([op, title]) => (
        <button
          key={op}
          className="icon-btn"
          title={n < 2 ? "Select at least 2 overlapping shapes to combine them" : title}
          disabled={n < 2}
          onClick={() => void combineShapes(op)}
        >
          <BoolIcon op={op as "unite"} />
        </button>
      ))}
      <HelpLine
        text={
          n
            ? `Drag across regions to merge · ${altName}+drag deletes · Click one region to separate it · Shift-click adds more shapes`
            : "Click a fill, then Shift-click overlapping fills to see editable regions"
        }
      />
    </div>
  );
}
