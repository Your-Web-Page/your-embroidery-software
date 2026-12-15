// Context bar while a drawing tool is active: what the tool will create and
// how it behaves.

import { ArrowsExpandHorizontal as MoveHorizontal, ChevronDown, CircleDashed, CircleMinus, Cubes3Overlap, Link as Link2, MathIntersectionShape, MathUnionShape as Combine, NodesUp, ObjectsAlignCenterHorizontal as AlignHorizontalJustifyCenter, ObjectsAlignCenterVertical as AlignVerticalJustifyCenter, Pencil as PenTool, PencilToLine as PenLine, Pulse, Scissors, Shapes3 as Shapes, Sliders, SquareLineHorizontal, TrashBin as Trash2, VectorSquare as Spline } from "@gravity-ui/icons";
import { Label, Separator } from "@heroui/react";
import { useState } from "react";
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

const barClass = "flex min-h-11 w-max min-w-full flex-[1_0_auto] items-center gap-2.5 overflow-visible px-3.5 text-sm text-muted";
const nameClass =
  "flex min-w-0 max-w-56 items-center gap-2 text-xs font-semibold text-foreground max-[480px]:max-w-32 [&>svg]:shrink-0 [&>svg]:text-accent";
const helpClass = "min-w-0 flex-1 truncate text-xs text-muted";
const fieldClass = "inline-flex items-center gap-1.5 text-xs text-muted [&>svg]:shrink-0";
const groupClass = "inline-flex items-center gap-[inherit] whitespace-nowrap";
const labelClass = "ml-1 text-xs text-muted";
const titleClass =
  "inline-flex flex-none items-center gap-1.5 font-semibold text-foreground whitespace-nowrap [&>svg]:shrink-0 [&>svg]:text-muted";
const sepClass = "h-5 w-px bg-border";
const valClass = "min-w-8 text-right text-foreground tabular-nums";

function HelpLine({ text }: { text: string }) {
  return (
    <span className={helpClass} title={text}>
      {text}
    </span>
  );
}

export function ToolOptionsBar({ tool }: { tool: DrawTool }) {
  const opts = useStore((s) => s.toolOptions);
  const set = useStore((s) => s.setToolOptions);
  if (tool === "pen" || tool === "curve")
    return (
      <div className={barClass}>
        <span className={nameClass}>
          {tool === "curve" ? <Spline width={14} height={14} /> : <PenTool width={14} height={14} />}
          <span className="truncate">{tool === "curve" ? "Curvature" : "Pen"}</span>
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
        <div className={fieldClass} data-tip="Running stitch length — shorter follows tight curves better, longer sews faster">
          <StitchLength width={13} height={13} />
          <div className="w-24">
            <Num label="Stitch length" value={opts.pen.length} unit="mm" step={0.1} min={0.5} max={8} onChange={(v) => set("pen", { length: v })} />
          </div>
        </div>
        <span className={groupClass}>
          <span className={labelClass}>Closed shapes</span>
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
      <div className={barClass}>
        <span className={nameClass}>
          <PenLine width={14} height={14} />
          <span className="truncate">Freehand</span>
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
          <div className={fieldClass} data-tip="Satin column width — keep under ~8 mm so stitches don't snag">
            <MoveHorizontal width={13} height={13} />
            <div className="w-24">
              <Num label="Column width" value={opts.freehand.width} unit="mm" step={0.1} min={0.5} max={12} onChange={(v) => set("freehand", { width: v })} />
            </div>
          </div>
        )}
        <div className={fieldClass} data-tip="Stroke smoothing — higher values steady hand wobble and produce cleaner curves">
          <Label>Smoothing</Label>
          <RangeSlider
            className="w-24"
            aria-label="Freehand smoothing"
            min={0}
            max={1}
            step={0.05}
            value={opts.freehand.smoothing}
            onChange={(_, d) => set("freehand", { smoothing: d.value })}
          />
          <span className={valClass}>{Math.round(opts.freehand.smoothing * 100)}%</span>
        </div>
        <div className={fieldClass} data-tip="Sharp-corner angle — turns sharper than this stay corners instead of rounding out">
          <Label>Corners</Label>
          <div className="w-20">
            <Num label="Corners" value={opts.freehand.corners ?? 65} unit="°" step={5} min={10} max={170} digits={0} onChange={(v) => set("freehand", { corners: v })} />
          </div>
        </div>
        <CheckBox
          label="Straight lines"
          title="Turn nearly straight parts of your sketch into crisp straight lines"
          checked={opts.freehand.lines ?? true}
          onChange={(_, d) => set("freehand", { lines: !!d.checked })}
        />
        <span className={groupClass}>
          <span className={labelClass}>Closed shapes</span>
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
    <div className={barClass}>
      <span className={nameClass}>
        <StitchSatin width={14} height={14} />
        <span className="truncate">Satin column</span>
      </span>
      <div className={fieldClass} data-tip="Width for the next point you place (adjust on the fly with scroll wheel or [ ])">
        <MoveHorizontal width={13} height={13} />
        <div className="w-24">
          <Num label="Width of the next point" value={opts.satin.width} unit="mm" step={0.1} min={0.3} max={15} onChange={(v) => set("satin", { width: v })} />
        </div>
      </div>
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
    <div className={barClass}>
      <span className={nameClass}>
        <GradientTool width={14} height={14} />
        <span className="truncate">Gradient</span>
      </span>
      {modeSeg}
      {sg ? (
        <>
          <GradientBarCompact group={sg.group} />
          <HelpLine text={help} />
        </>
      ) : (
        <>
          <span className={groupClass}>
            <span className={labelClass}>New</span>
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
    <div className={barClass}>
      <span className={nameClass}>
        <Shapes width={14} height={14} />
        <span className="truncate">Shape</span>
      </span>
      <span className={groupClass}>
        <span className={labelClass}>Shape</span>
        <Btn size="small" title="Pick the shape to draw — then drag on the canvas to place it" aria-haspopup="dialog" onClick={() => setPicking(true)}>
          <ShapeGlyph kind={o.kind} size={14} />
          {SHAPE_KINDS.find((s) => s.kind === o.kind)?.name ?? "Shape"}
          <ChevronDown width={12} height={12} />
        </Btn>
      </span>
      {counted && (
        <div
          className={fieldClass}
          data-tip={
            o.kind === "star"
              ? "Number of star points"
              : o.kind === "gear"
                ? "Number of gear teeth"
                : o.kind === "flower"
                  ? "Number of petals"
                  : "Number of polygon sides"
          }
        >
          <Label>{o.kind === "star" ? "Points" : o.kind === "gear" ? "Teeth" : o.kind === "flower" ? "Petals" : "Sides"}</Label>
          <div className="w-16">
            <Num value={o.sides} min={3} max={40} step={1} digits={0} onChange={(v) => up({ sides: Math.round(v) })} />
          </div>
        </div>
      )}
      {o.kind === "star" && (
        <div className={fieldClass} data-tip="How deep the star's valleys dip inwards — smaller values make sharper spikes">
          <Label>Inner</Label>
          <div className="w-20">
            <Num value={Math.round(o.inner * 100)} min={5} max={95} step={5} digits={0} unit="%" onChange={(v) => up({ inner: v / 100 })} />
          </div>
        </div>
      )}
      <div className={fieldClass} data-tip="Corner rounding radius — 0 mm leaves crisp sharp corners">
        <Label>Corners</Label>
        <div className="w-24">
          <Num value={o.radius} min={0} max={50} step={0.5} unit="mm" onChange={(v) => up({ radius: Math.max(0, v) })} />
        </div>
      </div>
      <HelpLine text="Drag to draw · Hold Shift for a square or regular shape · The new shape is selected when you release · Round corners later with Edit nodes (A) or Path ▸ Effects" />
      {picking && <ShapePickerDialog value={o.kind} onPick={(kind) => up({ kind })} onClose={() => setPicking(false)} />}
    </div>
  );
}

/** Node-type and boolean-operation glyphs from @gravity-ui/icons. */
function NodeIcon({ kind }: { kind: "corner" | "smooth" | "symmetric" | "line" | "curve" }) {
  const Icon = kind === "corner" ? Spline : kind === "smooth" ? Pulse : kind === "symmetric" ? Sliders : kind === "line" ? SquareLineHorizontal : NodesUp;
  return <Icon width={16} height={16} aria-hidden />;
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
      <Btn variant="subtle" size="small" iconOnly title={off ? (disabledTitle ?? "Select one or more points first") : title} onClick={onClick} disabled={off}>
        {children}
      </Btn>
    );
  };
  return (
    <div className={barClass}>
      <span className={nameClass}>
        <Spline width={14} height={14} />
        <span className="truncate">{n ? `${n} point${n > 1 ? "s" : ""}` : selection.length ? "Points" : "Edit nodes"}</span>
      </span>
      <div className={sepClass} />
      <B title="Corner point — sharp turn with independent handles (Shift+C)" onClick={() => nodeType("corner")}>
        <NodeIcon kind="corner" />
      </B>
      <B title="Smooth point — keeps handles in line for a flowing curve (Shift+S)" onClick={() => nodeType("smooth")}>
        <NodeIcon kind="smooth" />
      </B>
      <B title="Symmetric point — keeps both curve handles equal and mirrored (Shift+Y)" onClick={() => nodeType("symmetric")}>
        <NodeIcon kind="symmetric" />
      </B>
      <div className={sepClass} />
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
      <div className={sepClass} />
      <B title="Split the path apart at the selected points (Shift+B)" onClick={breakNodes}>
        <Scissors width={15} height={15} />
      </B>
      <B
        title="Join two selected end points into one continuous path (Shift+J)"
        disabled={n !== 2}
        disabledTitle="Select exactly 2 open end points to join them"
        onClick={joinSelected}
      >
        <Link2 width={15} height={15} />
      </B>
      <B title="Close an open path, or open a closed shape at the selected point" onClick={toggleClosedSelected}>
        <CircleDashed width={15} height={15} />
      </B>
      <div className={sepClass} />
      <B
        title="Align the selected points horizontally along one row"
        disabled={n < 2}
        disabledTitle="Select at least 2 points to align"
        onClick={() => alignSelected("h")}
      >
        <AlignVerticalJustifyCenter width={15} height={15} />
      </B>
      <B
        title="Align the selected points vertically along one column"
        disabled={n < 2}
        disabledTitle="Select at least 2 points to align"
        onClick={() => alignSelected("v")}
      >
        <AlignHorizontalJustifyCenter width={15} height={15} />
      </B>
      <div className={sepClass} />
      <B title="Delete selected points while preserving the curve (Del) · Shift+Del removes them directly" onClick={() => deleteNodes(true)}>
        <Trash2 width={15} height={15} />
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
    <div className={barClass}>
      <span className={nameClass}>
        <GradientTool width={14} height={14} />
        <span className="truncate">Gradient</span>
      </span>
      {modeSeg}
      <Separator orientation="vertical" className="h-5" />
      <div className={fieldClass} data-tip="How quickly the stitch spacing opens up from dense to light">
        <Label>Profile</Label>
        <SelectBox fullWidth={false} value={profile} onChange={(e) => change({ profile: e.target.value as typeof profile })}>
          {RAMP_PROFILES.map((p) => (
            <option key={p.id} value={p.id} title={p.hint}>
              {p.label}
            </option>
          ))}
        </SelectBox>
      </div>
      <div className={fieldClass} data-tip="Row spacing at the densest end — smaller means fuller coverage">
        <Label>Dense</Label>
        <div className="w-24">
          <Num value={dense} unit="mm" step={0.05} min={0.1} max={2} onChange={(v) => change({ dense: v })} />
        </div>
      </div>
      <div className={fieldClass} data-tip="Row spacing at the lightest end — larger lets more fabric or the second colour show">
        <Label>Open</Label>
        <div className="w-24">
          <Num value={sparse} unit="mm" step={0.1} min={0.3} max={8} onChange={(v) => change({ sparse: v })} />
        </div>
      </div>
      {o && <RowStylePicker objects={members} />}
      {o && (
        <Btn variant="subtle" size="small" title="Convert back to a plain even fill (a blend keeps its first colour)" onClick={() => removeRamp(o.id)}>
          <Trash2 width={13} height={13} /> Remove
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

function BoolIcon({ op }: { op: "unite" | "minusFront" | "intersect" | "exclude" | "divide" }) {
  const Icon = op === "unite" ? Combine : op === "minusFront" ? CircleMinus : op === "intersect" ? MathIntersectionShape : op === "exclude" ? Cubes3Overlap : Scissors;
  return <Icon width={16} height={16} aria-hidden />;
}

/** Stitch direction: the selected satin's guides — auto at corners, clear. */
export function GuidesToolBar() {
  return (
    <div className={barClass}>
      <span className={titleClass}>
        <StitchAngle width={13} height={13} /> Stitch direction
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
    <div className={barClass}>
      <span className={nameClass}>
        <Combine width={14} height={14} />
        <span className="truncate">{n ? `Shape builder · ${n} shape${n > 1 ? "s" : ""}` : "Shape builder"}</span>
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
      <div className={sepClass} />
      <Btn
        variant="subtle"
        size="small"
        iconOnly
        title={n < 1 ? "Select a shape first to divide its overlapping pieces" : "Divide — split every overlapping region into its own separate shape"}
        disabled={n < 1}
        onClick={() => void divideSelection()}
      >
        <BoolIcon op="divide" />
      </Btn>
      {ops.map(([op, title]) => (
        <Btn
          key={op}
          variant="subtle"
          size="small"
          iconOnly
          title={n < 2 ? "Select at least 2 overlapping shapes to combine them" : title}
          disabled={n < 2}
          onClick={() => void combineShapes(op)}
        >
          <BoolIcon op={op as "unite"} />
        </Btn>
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
