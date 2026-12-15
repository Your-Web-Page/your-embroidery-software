// Gradient editing: the stop bar (drag stops and midpoints, click to add),
// colours per stop, geometry, transition and dither with live previews.
// Mesh and freeform-point gradients get a 2D preview, colour chips, node
// colouring, mesh rows / columns and point spreads.

import { ArrowRightArrowLeft as ArrowLeftRight, TrashBin as Trash2 } from "@gravity-ui/icons";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { flattenSubPath } from "../lib/bezier";
import {
  colorNodes,
  commit2D,
  CURVES,
  DITHERS,
  ditherCells,
  ditherGrid,
  gradientBox,
  gradientLayers,
  is2D,
  meshResample,
  meshValid,
  removeGradient,
  removeNodes,
  reverseStops,
  setGradientKind,
  setStops,
  stopsOf,
  updateGradient,
  weightsAt,
  type GradientFill,
  type StopEdit,
  canFlow,
  flowSource,
  setFlowAcross,
  rowStyleOf,
  setRowStyle,
} from "../lib/gradient";
import { useStore } from "../store";
import type { DitherMethod, GradientKind, GradientParams, DesignObject } from "../types";
import { NeedleColourPicker } from "./NeedleColourPicker";
import { followPointer, Num, Row, Section, Seg, Slider, Btn, SelectBox } from "./ui";
import { cssToken } from "../lib/cssToken";

/** Paint a dithered preview of the gradient into a canvas. */
function paintDither(
  c: HTMLCanvasElement | null,
  g: Pick<GradientParams, "stops" | "curve" | "steps" | "dither">,
  colors: string[],
  cols: number,
  rows: number,
) {
  if (!c) return;
  const dpr = window.devicePixelRatio || 1;
  const w = c.clientWidth || 200;
  const h = c.clientHeight || 24;
  c.width = Math.round(w * dpr);
  c.height = Math.round(h * dpr);
  const ctx = c.getContext("2d")!;
  const grid = ditherGrid(g, cols, rows);
  const cw = c.width / cols;
  const rh = c.height / rows;
  for (let r = 0; r < rows; r++)
    for (let k = 0; k < cols; k++) {
      ctx.fillStyle = colors[grid[r * cols + k]] ?? cssToken("--preview-neutral", "#888");
      ctx.fillRect(Math.floor(k * cw), Math.floor(r * rh), Math.ceil(cw) + 1, Math.ceil(rh) + 1);
    }
}

/**
 * Paint a 2D gradient (any kind) over its shape: dithered cells clipped to
 * the outline, optionally with the mesh / points on top.
 */
function paintShape(
  c: HTMLCanvasElement | null,
  g: GradientParams,
  colors: string[],
  shape: { paths: Path2D; box: { x: number; y: number; w: number; h: number } },
  cell: number,
  marks?: { selected: number[] },
) {
  if (!c) return;
  const dpr = window.devicePixelRatio || 1;
  const W = c.clientWidth || 200;
  const H = c.clientHeight || 100;
  c.width = Math.round(W * dpr);
  c.height = Math.round(H * dpr);
  const ctx = c.getContext("2d")!;
  ctx.scale(dpr, dpr);
  const { box } = shape;
  const sc = Math.min(W / Math.max(box.w, 1e-6), H / Math.max(box.h, 1e-6)) * 0.94;
  const ox = (W - box.w * sc) / 2 - box.x * sc;
  const oy = (H - box.h * sc) / 2 - box.y * sc;
  const cols = Math.max(6, Math.round((box.w * sc) / cell));
  const rows = Math.max(3, Math.round((box.h * sc) / cell));
  const grid = ditherCells(
    (ci, ri) => weightsAt(g, [box.x + ((ci + 0.5) / cols) * box.w, box.y + ((ri + 0.5) / rows) * box.h]),
    Math.max(1, g.stops.length),
    g.dither,
    cols,
    rows,
  );
  ctx.save();
  ctx.setTransform(dpr * sc, 0, 0, dpr * sc, dpr * ox, dpr * oy);
  ctx.clip(shape.paths, "evenodd");
  const cw = box.w / cols;
  const rh = box.h / rows;
  for (let r = 0; r < rows; r++)
    for (let k = 0; k < cols; k++) {
      ctx.fillStyle = colors[grid[r * cols + k]] ?? cssToken("--preview-neutral", "#888");
      ctx.fillRect(box.x + k * cw, box.y + r * rh, cw * 1.04, rh * 1.04);
    }
  ctx.restore();
  ctx.save();
  ctx.setTransform(dpr * sc, 0, 0, dpr * sc, dpr * ox, dpr * oy);
  ctx.lineWidth = 1 / sc;
  ctx.strokeStyle = cssToken("--gradient-outline", "rgba(0,0,0,.35)");
  ctx.stroke(shape.paths);
  ctx.restore();
  if (!marks) return;
  const sel = new Set(marks.selected);
  const tp = (p: [number, number]) => [p[0] * sc + ox, p[1] * sc + oy];
  ctx.lineWidth = 1;
  if (g.kind === "mesh" && meshValid(g.mesh)) {
    const m = g.mesh;
    ctx.strokeStyle = cssToken("--gradient-outline-light", "rgba(255,255,255,.75)");
    ctx.beginPath();
    for (let r = 0; r < m.rows; r++)
      for (let k = 0; k < m.cols; k++) {
        const [x, y] = tp(m.nodes[r * m.cols + k].p);
        if (k) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      }
    for (let k = 0; k < m.cols; k++)
      for (let r = 0; r < m.rows; r++) {
        const [x, y] = tp(m.nodes[r * m.cols + k].p);
        if (r) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      }
    ctx.stroke();
  }
  const pts = g.kind === "mesh" ? (g.mesh?.nodes ?? []) : g.kind === "freeform" ? (g.points ?? []) : [];
  pts.forEach((q, i) => {
    const [x, y] = tp(q.p);
    ctx.beginPath();
    ctx.arc(x, y, sel.has(i) ? 4 : 3, 0, Math.PI * 2);
    ctx.fillStyle = colors[Math.min(colors.length - 1, q.c)] ?? cssToken("--preview-neutral", "#888");
    ctx.fill();
    ctx.strokeStyle = sel.has(i) ? cssToken("--mark-blue", "#3b82f6") : cssToken("--on-solid", "#fff");
    ctx.lineWidth = sel.has(i) ? 2 : 1.2;
    ctx.stroke();
  });
}

function useGradient(group: string) {
  const doc = useStore((s) => s.doc);
  const stops = stopsOf(doc, group);
  const first = doc.objects.find((o) => o.stitch.type === "fill" && o.stitch.gradient?.group === group);
  const g = first ? (first.stitch as GradientFill).gradient : null;
  const fill = first?.stitch as GradientFill | undefined;
  const colors = stops.map((s) => doc.threads.find((t) => t.id === s.thread)?.color ?? "#888");
  return { doc, stops, g, fill, colors, first };
}

/** Outline of the gradient's shape for previews. */
function useShape(group: string) {
  const doc = useStore((s) => s.doc);
  const layer = gradientLayers(doc, group)[0];
  if (!layer) return null;
  const paths = new Path2D();
  for (const sp of layer.paths) {
    if (!sp.closed) continue;
    const pts = flattenSubPath(sp, 0.5);
    pts.forEach((p, i) => (i ? paths.lineTo(p[0], p[1]) : paths.moveTo(p[0], p[1])));
    paths.closePath();
  }
  return { paths, box: gradientBox(group) };
}

/** The stop bar: drag stops / midpoints, click empty space to add a stop. */
export function GradientBar({ group, selected, onSelect }: { group: string; selected: number; onSelect: (i: number) => void }) {
  const { stops, g, colors } = useGradient(group);
  const ref = useRef<HTMLCanvasElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (g) paintDither(ref.current, { ...g, stops }, colors, 96, 10);
  });
  if (!g) return null;
  const posAt = (clientX: number) => {
    const r = bar.current!.getBoundingClientRect();
    return Math.min(1, Math.max(0, (clientX - r.left) / r.width));
  };
  const drag = (e: React.PointerEvent, apply: (pos: number) => StopEdit[]) => {
    e.preventDefault();
    e.stopPropagation();
    useStore.getState().checkpoint();
    followPointer(window, (ev) => setStops(group, apply(posAt(ev.clientX)), true));
  };
  const order = stops.map((_, i) => i).sort((a, b) => stops[a].pos - stops[b].pos);
  return (
    <div className="relative mx-2 my-1.5 h-11">
      <div
        className="absolute inset-x-0 bottom-3.5 top-0 cursor-copy overflow-hidden rounded-[var(--r-md)] border border-[var(--border-strong)]"
        ref={bar}
        title="Click anywhere along the bar to add a colour stop"
        onPointerDown={(e) => {
          if (e.target !== e.currentTarget && e.target !== ref.current) return;
          const pos = posAt(e.clientX);
          // new stop takes the colour of the nearest stop
          const near = stops.reduce((b, s, i) => (Math.abs(s.pos - pos) < Math.abs(stops[b].pos - pos) ? i : b), 0);
          const next = [...stops, { pos, mid: 0.5, thread: stops[near].thread }].sort((a, b) => a.pos - b.pos);
          setStops(group, next);
          onSelect(next.findIndex((s) => s.pos === pos));
        }}
      >
        <canvas ref={ref} className="block size-full [image-rendering:pixelated]" />
      </div>
      {stops.map((s, i) => (
        <Btn
          key={`s${i}`}
          variant="transparent"
          size="small"
          iconOnly
          className={`absolute bottom-0 -ml-[calc(var(--sp-unit)*1.75)] size-3.5 cursor-ew-resize rounded-[var(--r-full)] border-2 border-[var(--on-solid)] p-0 shadow-[0_0_0_1px_var(--ring-dark)]${i === selected ? " ring-2 ring-accent" : ""}`}
          style={{ left: `${s.pos * 100}%`, background: colors[i]}}
          title={`Colour stop ${i + 1} at ${Math.round(s.pos * 100)}% · drag to move`}
          aria-label={`Colour stop ${i + 1}`}
          aria-pressed={i === selected}
          onPointerDown={(e) => {
            onSelect(i);
            drag(e, (pos) => stops.map((x, k) => (k === i ? { ...x, pos } : x)));
          }}
        />
      ))}
      {order.slice(0, -1).map((a, k) => {
        const b = order[k + 1];
        const p = stops[a].pos + (stops[b].pos - stops[a].pos) * stops[a].mid;
        return (
          <Btn
            key={`m${a}`}
            variant="transparent"
            size="small"
            iconOnly
            className="absolute top-7 -ml-1 size-2 rotate-45 border border-[var(--muted)] bg-[var(--bg-3)] p-0"
            style={{ left: `${p * 100}%`}}
            title={`Midpoint ${Math.round(stops[a].mid * 100)}% · drag to shift where the two colours mix 50/50`}
            aria-label={`Midpoint ${a + 1}`}
            onPointerDown={(e) =>
              drag(e, (pos) => {
                const span = stops[b].pos - stops[a].pos || 1;
                const mid = Math.min(0.95, Math.max(0.05, (pos - stops[a].pos) / span));
                return stops.map((x, i) => (i === a ? { ...x, mid } : x));
              })
            }
          />
        );
      })}
    </div>
  );
}

function DitherCard({
  id,
  label,
  title,
  active,
  g,
  colors,
  shape,
  onClick,
}: {
  id: DitherMethod;
  label: string;
  title: string;
  active: boolean;
  g: GradientParams;
  colors: string[];
  shape: ReturnType<typeof useShape>;
  onClick: () => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (is2D(g.kind) && shape) paintShape(ref.current, { ...g, dither: id }, colors, shape, 2);
    else paintDither(ref.current, { ...g, dither: id }, colors, 40, 8);
  });
  return (
    <Btn
      variant={active ? "primary" : "secondary"}
      className={`flex h-auto flex-col items-center gap-1 rounded-[var(--r-md)] border p-1 text-[length:var(--fs-2xs)] ${active ? "border-[var(--select)] shadow-[0_0_0_1px_var(--select)]" : "border-[var(--border)] bg-[var(--bg-3)] text-[var(--text)]"}`}
      title={title}
      aria-pressed={active}
      onClick={onClick}
    >
      <canvas ref={ref} className={`w-full rounded-[var(--r-xs)] [image-rendering:pixelated] ${is2D(g.kind) ? "h-[calc(var(--sp-unit)*8.5)]" : "h-[var(--sp-4-5)]"}`} />
      <span>{label}</span>
    </Btn>
  );
}

const ICON: Record<GradientKind, ReactNode> = {
  linear: (
    <svg viewBox="0 0 24 16">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <rect key={i} x={i * 4} y={0} width={4} height={16} fill="currentColor" opacity={0.12 + i * 0.17} />
      ))}
    </svg>
  ),
  reflected: (
    <svg viewBox="0 0 24 16">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <rect key={i} x={i * 4} y={0} width={4} height={16} fill="currentColor" opacity={0.95 - Math.min(i, 5 - i) * 0.35} />
      ))}
    </svg>
  ),
  radial: (
    <svg viewBox="0 0 24 16">
      {[8, 6, 4, 2].map((r, i) => (
        <circle key={r} cx={12} cy={8} r={r} fill="currentColor" opacity={0.2 + i * 0.22} />
      ))}
    </svg>
  ),
  conic: (
    <svg viewBox="0 0 24 16">
      <circle cx={12} cy={8} r={7.5} fill="currentColor" opacity={0.2} />
      <path d="M12 8 L19.5 8 A7.5 7.5 0 0 1 12 15.5 Z" fill="currentColor" opacity={0.95} />
      <path d="M12 8 L12 15.5 A7.5 7.5 0 0 1 4.5 8 Z" fill="currentColor" opacity={0.6} />
    </svg>
  ),
  mesh: (
    <svg viewBox="0 0 24 16" fill="none" stroke="currentColor" strokeWidth={1}>
      <path d="M2 2 H22 M2 8 C8 5 15 11 22 8 M2 14 H22 M2 2 V14 M9 2 C11 6 7 10 9 14 M15 2 C13 6 17 10 15 14 M22 2 V14" />
      {[
        [9, 7.3],
        [15, 8.6],
      ].map(([x, y]) => (
        <rect key={x} x={x - 1.6} y={y - 1.6} width={3.2} height={3.2} transform={`rotate(45 ${x} ${y})`} fill="currentColor" stroke="none" />
      ))}
    </svg>
  ),
  freeform: (
    <svg viewBox="0 0 24 16">
      <circle cx={6} cy={10} r={5} fill="currentColor" opacity={0.25} />
      <circle cx={17} cy={6} r={5} fill="currentColor" opacity={0.25} />
      <circle cx={6} cy={10} r={2} fill="currentColor" />
      <circle cx={17} cy={6} r={2} fill="currentColor" />
      <circle cx={14} cy={13} r={1.5} fill="currentColor" opacity={0.7} />
    </svg>
  ),
};

export const KINDS: [GradientKind, string, string][] = [
  ["linear", "Linear", "Linear — blends colours in a straight line from start to end"],
  ["reflected", "Reflect", "Reflect — mirrors the gradient symmetrically outwards from the start"],
  ["radial", "Radial", "Radial — blends colours outwards in circles around the start point"],
  ["conic", "Conic", "Conic — sweeps colours around the start point like a colour wheel"],
  ["mesh", "Mesh", "Mesh — a warpable grid of colour nodes that blends smoothly across grid lines; click inside to add lines, drag nodes to warp"],
  ["freeform", "Points", "Points — freeform colour spots placed anywhere on the shape, each with its own reach"],
];

/** Gradient type picker with small previews. */
export function KindPicker({ value, onChange, compact }: { value: GradientKind; onChange: (k: GradientKind) => void; compact?: boolean }) {
  return (
    <div className={`grid grid-cols-6 gap-1 ${compact ? "m-0 inline-grid gap-0.5" : "my-0.5 mb-1.5 mt-0.5"}`}>
      {KINDS.map(([id, label, title]) => (
        <Btn
          key={id}
          variant={value === id ? "primary" : "secondary"}
          className={`flex h-auto flex-col items-center gap-1 rounded-[var(--r-md)] border text-[length:var(--fs-2xs)] ${compact ? "px-1 py-0.5 [&>svg]:h-3.5 [&>svg]:w-5" : "px-0.5 py-1 [&>svg]:h-4 [&>svg]:w-6"} ${value === id ? "border-[var(--select)] text-[var(--select)] shadow-[0_0_0_1px_var(--select)] [&>svg]:text-[var(--select)]" : "border-[var(--border)] bg-[var(--bg-3)] text-[var(--text)] [&>svg]:text-[var(--muted)]"}`}
          title={title}
          aria-pressed={value === id}
          onClick={() => onChange(id)}
        >
          {ICON[id]}
          {!compact && <span>{label}</span>}
        </Btn>
      ))}
    </div>
  );
}

/** Needle colours for stops or selected nodes. */
function ColourPick({ value, onPick, disabled }: { value?: string; onPick: (thread: string) => void; disabled?: boolean }) {
  return <NeedleColourPicker value={value} onPick={onPick} disabled={disabled} />;
}

/** Mesh / points editing: preview, colours, selected nodes. */
function Gradient2DEditor({ group }: { group: string }) {
  const { stops, g, colors } = useGradient(group);
  const shape = useShape(group);
  const sel = useStore((s) => s.gradNodes);
  const tool = useStore((s) => s.tool);
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (g && shape) paintShape(ref.current, g, colors, shape, 2.5, { selected: sel });
  });
  if (!g || !shape) return null;
  const nodes = g.kind === "mesh" ? (g.mesh?.nodes ?? []) : (g.points ?? []);
  const valid = sel.filter((i) => i < nodes.length);
  const selThread = valid.length ? stops[nodes[valid[0]].c]?.thread : undefined;
  const aspect = Math.min(1.1, Math.max(0.35, shape.box.h / Math.max(shape.box.w, 1e-6)));
  const isMesh = g.kind === "mesh";
  return (
    <>
      <canvas ref={ref} className="my-0.5 mb-1.5 block w-full rounded-[var(--r-md)] border border-[var(--border)] bg-[var(--bg-2)]" style={{ height: Math.round(220 * aspect)}} />
      <div className="mb-1.5 flex flex-wrap gap-1">
        {stops.map((_, i) => {
          const members = nodes.flatMap((n, k) => (n.c === i ? [k] : []));
          return (
            <Btn
              key={i}
              variant="transparent"
              className={`h-5 min-w-[calc(var(--sp-unit)*6.5)] rounded-[var(--r-full)] border border-[var(--swatch-edge)] px-1 text-[length:var(--fs-2xs)] font-semibold text-[var(--on-solid)] ${valid.length && valid.every((k) => nodes[k].c === i) ? "ring-2 ring-accent" : ""}`}
              style={{ background: colors[i]}}
              title={`Colour ${i + 1}: ${members.length} ${isMesh ? (members.length === 1 ? "node" : "nodes") : members.length === 1 ? "point" : "points"} · click to select them`}
              aria-label={`Colour ${i + 1}`}
              onClick={() => {
                const s = useStore.getState();
                s.set({ gradNodes: members });
                if (s.tool !== "gradient") s.setTool("gradient");
              }}
            >
              {members.length}
            </Btn>
          );
        })}
      </div>
      <div className="mx-0 mb-2 mt-1 flex flex-col gap-1">
        <span className="whitespace-nowrap text-sm tabular-nums text-[var(--muted)]">
          {valid.length
            ? `${valid.length} ${isMesh ? (valid.length === 1 ? "node" : "nodes") : valid.length === 1 ? "point" : "points"} selected`
            : `Select ${isMesh ? "nodes" : "points"} on the canvas to colour them`}
        </span>
        <ColourPick value={selThread} disabled={!valid.length} onPick={(t) => colorNodes(group, valid, t)} />
        <div className="flex items-center gap-1.5">
          {isMesh ? (
            <>
              <label className="inline-flex h-[calc(var(--sp-unit)*6.5)] items-center gap-1.5 rounded-[var(--r-sm)] border border-[var(--border)] bg-[var(--bg-3)] px-2 text-xs text-[var(--muted)]" title="Number of horizontal mesh rows (keeps the warp and resamples colours)">
                Rows
                <Num
                  value={g.mesh?.rows ?? 2}
                  step={1}
                  min={2}
                  max={16}
                  digits={0}
                  onChange={(v) => {
                    const m = meshResample(g, Math.round(v), g.mesh!.cols);
                    if (m) commit2D(group, { mesh: m });
                  }}
                />
              </label>
              <label className="inline-flex h-[calc(var(--sp-unit)*6.5)] items-center gap-1.5 rounded-[var(--r-sm)] border border-[var(--border)] bg-[var(--bg-3)] px-2 text-xs text-[var(--muted)]" title="Number of vertical mesh columns (keeps the warp and resamples colours)">
                Cols
                <Num
                  value={g.mesh?.cols ?? 2}
                  step={1}
                  min={2}
                  max={16}
                  digits={0}
                  onChange={(v) => {
                    const m = meshResample(g, g.mesh!.rows, Math.round(v));
                    if (m) commit2D(group, { mesh: m });
                  }}
                />
              </label>
            </>
          ) : (
            <label className="inline-flex h-[calc(var(--sp-unit)*6.5)] items-center gap-1.5 rounded-[var(--r-sm)] border border-[var(--border)] bg-[var(--bg-3)] px-2 text-xs text-[var(--muted)]" title="How far the colour of the selected points (or all points) reaches before blending into neighbours">
              Spread
              <Num
                value={
                  +(
                    valid.length ? g.points![valid[0]].spread : (g.points ?? []).reduce((a, q) => a + q.spread, 0) / Math.max(1, g.points?.length ?? 1)
                  ).toFixed(1)
                }
                unit="mm"
                step={1}
                min={0.5}
                max={500}
                onChange={(v) => {
                  const on = new Set(valid.length ? valid : nodes.map((_, i) => i));
                  updateGradient(group, { points: (g.points ?? []).map((q, i) => (on.has(i) ? { ...q, spread: Math.max(0.5, v) } : q)) });
                }}
              />
            </label>
          )}
          <Btn
            variant="subtle"
            size="small"
            disabled={!valid.length}
            title={
              !valid.length
                ? `Select ${isMesh ? "an inner mesh node" : "a colour point"} first`
                : isMesh
                  ? "Remove the mesh lines passing through the selected node"
                  : "Delete the selected colour points"
            }
            aria-label={isMesh ? "Remove mesh lines" : "Delete selected points"}
            onClick={() => {
              if (!removeNodes(group, valid))
                useStore.getState().toast(isMesh ? "The mesh border stays — select an inner node" : "A gradient keeps at least one colour point");
            }}
          >
            <Trash2 width={12} height={12} />
          </Btn>
        </div>
      </div>
      {tool !== "gradient" && (
        <Btn
          size="small"
          style={{ marginBottom: "var(--sp-1-5)"}}
          title="Switch to the Gradient tool (G) to move or add points directly on the canvas"
          onClick={() => useStore.getState().setTool("gradient")}
        >
          Edit {isMesh ? "mesh" : "points"} on canvas (G)
        </Btn>
      )}
    </>
  );
}

/** Full gradient editor for the Properties panel. */
export function GradientSection({ group }: { group: string }) {
  const { stops, g, fill, colors } = useGradient(group);
  const shape = useShape(group);
  const [sel, setSel] = useState(0);
  if (!g || !fill) return null;
  const s = Math.min(sel, stops.length - 1);
  const stop = stops[s];
  const up = (p: Parameters<typeof updateGradient>[1]) => updateGradient(group, p);
  const flat = !is2D(g.kind);
  // flow and curved rows always blend the colours by density; straight rows
  // can also alternate whole rows or dither cell by cell
  const straight = fill.method !== "flow" && fill.method !== "curved";
  const mix = straight ? (g.mix ?? "blend") : "blend";
  const blended = mix === "blend";
  return (
    <div className="mb-1.5 mt-0.5">
      <KindPicker value={g.kind} onChange={(k) => setGradientKind(group, k)} />
      <RowStylePicker objects={useStore.getState().doc.objects.filter((o) => o.stitch.type === "fill" && o.stitch.gradient?.group === group)} kind={g.kind} />
      {flat ? (
        <>
          <GradientBar group={group} selected={s} onSelect={setSel} />
          <div className="mx-0 mb-2 mt-1 flex flex-col gap-1">
            <span className="whitespace-nowrap text-sm tabular-nums text-[var(--muted)]">Stop {s + 1}</span>
            <ColourPick
              value={stop.thread}
              onPick={(t) =>
                setStops(
                  group,
                  stops.map((x, i) => (i === s ? { ...x, thread: t } : x)),
                )
              }
            />
            <div className="flex items-center gap-1.5">
              <label className="inline-flex h-[calc(var(--sp-unit)*6.5)] items-center gap-1.5 rounded-[var(--r-sm)] border border-[var(--border)] bg-[var(--bg-3)] px-2 text-xs text-[var(--muted)]" title="Position of this colour stop along the gradient">
                At
                <Num
                  value={Math.round(stop.pos * 100)}
                  unit="%"
                  step={5}
                  min={0}
                  max={100}
                  digits={0}
                  onChange={(v) =>
                    setStops(
                      group,
                      stops.map((x, i) => (i === s ? { ...x, pos: v / 100 } : x)),
                    )
                  }
                />
              </label>
              <Btn
                variant="subtle"
                size="small"
                title="Reverse the order of the gradient colours"
                aria-label="Reverse colours"
                onClick={() => setStops(group, reverseStops(stops))}
              >
                <ArrowLeftRight width={12} height={12} />
              </Btn>
              <Btn
                variant="subtle"
                size="small"
                disabled={stops.length <= 2}
                title={stops.length <= 2 ? "A gradient needs at least two colour stops" : "Delete this colour stop"}
                aria-label="Delete stop"
                onClick={() =>
                  setStops(
                    group,
                    stops.filter((_, i) => i !== s),
                  )
                }
              >
                <Trash2 width={12} height={12} />
              </Btn>
            </div>
          </div>
        </>
      ) : (
        <Gradient2DEditor group={group} />
      )}
      <Row
        label="Transition"
        title={
          g.kind === "mesh"
            ? "Controls how colours ease between nodes — Smooth blends smoothly across grid lines; the other curves blend within each grid square"
            : "Controls how quickly one colour fades into the next (linear, eased, or stepped bands)"
        }
      >
        <SelectBox aria-label="Transition" value={g.curve} onChange={(e) => up({ curve: e.target.value as GradientParams["curve"] })}>
          {CURVES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </SelectBox>
        {g.curve === "steps" && (
          <span title="Number of distinct colour bands across the gradient">
            <Num label="Colour bands" value={g.steps} step={1} min={2} max={12} digits={0} onChange={(v) => up({ steps: Math.round(v) })} />
          </span>
        )}
      </Row>
      {straight && (
        <div className="my-1.5 flex flex-wrap items-center gap-2">
          <span className="whitespace-nowrap text-sm tabular-nums text-[var(--muted)]">Mix</span>
          <Seg
            label="Mix"
            value={mix}
            options={
              [
                [
                  "blend",
                  "Blend",
                  "The colours share one set of rows, each sewn in one colour — a colour gets more rows where it is stronger, so the density stays even",
                ],
                ["rows", "Rows", "Every row is sewn in one colour, alternating rows across the transition with travel stitches hidden along the outline"],
                ["dither", "Dither", "Breaks rows into small colour cells for a crisp patterned mix — adds more jump stitches between cells"],
              ] as const
            }
            onChange={(v) => up({ mix: v })}
          />
        </div>
      )}
      {mix === "rows" ? (
        <p className="mx-0 my-1.5 rounded-[var(--r-md)] bg-[color-mix(in_srgb,var(--accent)_7%,transparent)] px-2.5 py-2 text-sm leading-normal text-[var(--muted)]">
          <b>Alternate rows.</b> Every row is sewn in one colour; through the transition the colours take turns, the runs of one colour getting shorter towards
          the next. Smoothest with the rows across the gradient{flat ? "" : " (2D gradients use each row's average colour)"}.
        </p>
      ) : blended ? (
        <p className="mx-0 my-1.5 rounded-[var(--r-md)] bg-[color-mix(in_srgb,var(--accent)_7%,transparent)] px-2.5 py-2 text-sm leading-normal text-[var(--muted)]">
          <b>Blended by rows.</b> The colours share one set of rows, each row sewn in one colour at a time, more of them where a colour is stronger, so the
          density stays even. {straight ? "Choose Rows or Dither for a crisper mix." : "Flow and curved rows always blend."}
        </p>
      ) : (
        <div className="mx-0 mb-2 mt-1.5 grid grid-cols-5 gap-1">
          {DITHERS.map((d) => (
            <DitherCard key={d.id} {...d} active={g.dither === d.id} g={{ ...g, stops }} colors={colors} shape={shape} onClick={() => up({ dither: d.id })} />
          ))}
        </div>
      )}
      <Section title="Stitching" defaultOpen={false}>
        {mix === "dither" && (
          <Row label="Cell length" title="Length of each dither cell along the stitch rows — shorter blends finer but adds more stitches and jumps">
            <Slider min={1} max={8} step={0.5} unit="mm" value={g.cell} onChange={(v) => up({ cell: v })} />
          </Row>
        )}
        <Row label="Row angle" title="Angle of the fill stitch rows — running rows perpendicular to the gradient gives the smoothest blend">
          <Slider min={-90} max={90} step={1} digits={0} unit="°" value={fill.angle} onChange={(v) => up({ angle: v })} />
        </Row>
        <Row label="Row spacing" title="Distance between fill rows — smaller is denser and covers more fabric; larger is lighter and uses fewer stitches">
          <Slider min={0.15} max={1} step={0.01} unit="mm" value={fill.rowSpacing} onChange={(v) => up({ rowSpacing: v })} />
        </Row>
        {g.dither === "noise" && mix === "dither" && (
          <Row label="Variation" title="Generate a different random dither speckle pattern">
            <Btn size="small" title="Pick a new random speckle variation" onClick={() => up({ seed: (g.seed % 9973) + 1 })}>
              Shuffle
            </Btn>
          </Row>
        )}
      </Section>
      <p className="px-0.5 py-2.5 text-sm leading-normal text-[var(--muted)]">
        {g.kind === "mesh"
          ? "Gradient tool (G): click inside the mesh to add a row and a column (on a line: just the crossing line), drag nodes to warp, Shift-click to select several, Alt-click a node to remove its lines."
          : g.kind === "freeform"
            ? "Gradient tool (G): click the shape to add a colour point, drag points to move them, drag the square on the ring to change the spread, Alt-click to delete."
            : "Drag the gradient on the canvas with the Gradient tool (G)."}{" "}
        Every colour is its own layer; together they keep an even density.
      </p>
      <Btn variant="subtle" size="small" title="Flatten back to a single-colour fill — keeps the shape" onClick={() => removeGradient(group)}>
        Remove gradient
      </Btn>
    </div>
  );
}

/** Compact controls for the context bar while the gradient tool is active. */
export function GradientBarCompact({ group }: { group: string }) {
  const { g, stops, fill } = useGradient(group);
  const [sel, setSel] = useState(0);
  const nodeSel = useStore((s) => s.gradNodes);
  const blended = fill?.method === "flow" || fill?.method === "curved" || (g?.mix ?? "blend") !== "dither";
  if (!g) return null;
  const nodes = g.kind === "mesh" ? (g.mesh?.nodes ?? []) : (g.points ?? []);
  const valid = nodeSel.filter((i) => i < nodes.length);
  return (
    <>
      {is2D(g.kind) ? (
        <div style={{ maxWidth: "calc(var(--sp-unit) * 65)", overflow: "hidden"}}>
          <ColourPick
            value={valid.length ? stops[nodes[valid[0]].c]?.thread : undefined}
            disabled={!valid.length}
            onPick={(t) => colorNodes(group, valid, t)}
          />
        </div>
      ) : (
        <div style={{ width: "calc(var(--sp-unit) * 55)"}}>
          <GradientBar group={group} selected={sel} onSelect={setSel} />
        </div>
      )}
      <KindPicker value={g.kind} compact onChange={(k) => setGradientKind(group, k)} />
      <SelectBox
        style={{ width: "calc(var(--sp-unit) * 24)"}}
        title="Transition curve — how quickly or smoothly colours fade between stops"
        value={g.curve}
        onChange={(e) => updateGradient(group, { curve: e.target.value as GradientParams["curve"] })}
      >
        {CURVES.map((c) => (
          <option key={c.id} value={c.id}>
            {c.label}
          </option>
        ))}
      </SelectBox>
      {!blended && (
        <SelectBox
          style={{ width: "calc(var(--sp-unit) * 26)"}}
          title="Dither pattern — how stitch cells mix colours across the transition"
          value={g.dither}
          onChange={(e) => updateGradient(group, { dither: e.target.value as DitherMethod })}
        >
          {DITHERS.map((d) => (
            <option key={d.id} value={d.id}>
              {d.label}
            </option>
          ))}
        </SelectBox>
      )}
    </>
  );
}

/** A gradient swatch with rows along or across its colour bands. */
function FlowDirIcon({ across }: { across: boolean }) {
  return (
    <svg width="18" height="12" viewBox="0 0 18 12" aria-hidden="true" className="flex-none opacity-85">
      <defs>
        <linearGradient id={`fdg${across ? 1 : 0}`} x1="0" x2="1">
          <stop offset="0" stopColor="currentColor" stopOpacity="0.15" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0.55" />
        </linearGradient>
      </defs>
      <rect x="0.5" y="0.5" width="17" height="11" rx="2.5" fill={`url(#fdg${across ? 1 : 0})`} />
      {across
        ? [3.5, 6, 8.5].map((y) => <path key={y} d={`M3 ${y} C7 ${y - 1.6}, 11 ${y + 1.6}, 15 ${y}`} stroke="currentColor" strokeWidth="1" fill="none" />)
        : [5, 9, 13].map((x) => <path key={x} d={`M${x} 2.5 C${x - 1.6} 5, ${x + 1.6} 7, ${x} 9.5`} stroke="currentColor" strokeWidth="1" fill="none" />)}
    </svg>
  );
}

/** Straight rows, curved rows (along the outline, the mesh or around the colour points) or flow (the gradient's colour bands, or the picture's flow). */
export function RowStylePicker({ objects, kind }: { objects: DesignObject[]; kind?: GradientKind }) {
  const style = rowStyleOf(objects);
  const flow = canFlow(objects);
  const curvedHint =
    kind === "mesh"
      ? "Rows follow the mesh — warp the grid and the stitches bend with it"
      : kind === "freeform"
        ? "Rows circle the colour points and follow the outline further out"
        : "Rows curve to follow the outline of the shape";
  const ids = objects.map((o) => o.id);
  const fromColours = flow && objects.every((o) => flowSource(o) === "colours");
  const across = objects[0]?.stitch.type === "fill" && !!objects[0].stitch.flowAcross;
  const flowHint = !flow
    ? "Requires a colour gradient, or a fill created by Auto-digitize with Flow fill (follows the picture's shading and contours)"
    : fromColours
      ? kind === "radial" || kind === "reflected"
        ? "Rows follow the colour bands — concentric rings around a radial gradient"
        : "Rows follow the gradient's colour bands wherever they bend"
      : "Rows follow the picture's shading and contours";
  return (
    <div className="my-1.5 flex flex-wrap items-center gap-2">
      <span className="whitespace-nowrap text-sm tabular-nums text-[var(--muted)]">Rows</span>
      <Seg
        value={style}
        onChange={(v) => {
          if (v === "flow" && !flow) return;
          setRowStyle(ids, v as Parameters<typeof setRowStyle>[1]);
        }}
        label="Rows"
        options={[
          ["tatami", "Straight", "Straight parallel rows (standard tatami fill)"],
          ["curved", "Curved", curvedHint],
          ["flow", "Flow", flowHint],
        ] as const}
      />
      {style === "flow" && fromColours && (
        <Seg
          value={across ? "across" : "along"}
          onChange={(v) => setFlowAcross(ids, v === "across")}
          label="Flow direction"
          options={[
            ["along", <><FlowDirIcon across={false} /> Along</>, "Rows run along the colour bands so each row keeps one shade"],
            ["across", <><FlowDirIcon across /> Across</>, "Rows run across the colour bands from one colour into the next"],
          ] as const}
        />
      )}
    </div>
  );
}
