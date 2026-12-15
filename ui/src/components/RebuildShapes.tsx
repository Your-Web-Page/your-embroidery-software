// Rebuild shapes from stitches: the stitches of the selected objects —
// typically the colour blocks of an imported stitch file — are thickened until
// neighbouring rows merge, shrunk back, cleaned of small bits and smoothed
// into editable paths that can be stitched again as fills or outlines.

import { useEffect, useMemo, useRef, useState } from "react";
import { engine } from "../engine/client";
import { defaultStitch, pathsToPath2D, uid } from "../lib/geometry";
import { useStore } from "../store";
import { FLAG, type DesignObject, type StitchParams, type SubPath } from "../types";
import { Dialog, Num, Row, Seg, Toggle, Btn } from "./ui";
import { loadMerged, safeSetItem } from "../lib/storage";
import { planBounds } from "../lib/planBounds";
import { keepPinsOn } from "../lib/pins";
import { cssToken } from "../lib/cssToken";

/** Rebuild outline options (mm, threshold mm²). */
interface OutlineParams {
  buffer: number;
  inset: number;
  smoothness: number;
  threshold: number;
}

const PRESETS: { id: string; label: string; hint: string; p: OutlineParams }[] = [
  {
    id: "fill",
    label: "Filled areas",
    hint: "Merges solid fill and satin rows (up to 0.6 mm apart) into clean closed shapes",
    p: { buffer: 0.3, inset: 0.3, smoothness: 0.3, threshold: 10 },
  },
  {
    id: "open",
    label: "Open fills",
    hint: "Bridges wider gaps in light or open fills (rows up to 1.2 mm apart)",
    p: { buffer: 0.6, inset: 0.6, smoothness: 0.4, threshold: 10 },
  },
  {
    id: "loops",
    label: "Closed lines",
    hint: "Traces only closed stitch loops (running-stitch outlines) without merging neighbouring rows",
    p: { buffer: 0.001, inset: 0, smoothness: 0.3, threshold: 10 },
  },
];
const KEY = "yes.rebuild";

export function RebuildShapesDialog({ onClose }: { onClose: () => void }) {
  const doc = useStore((s) => s.doc);
  const selection = useStore((s) => s.selection);
  const objects = useMemo(() => doc.objects.filter((o) => selection.includes(o.id) && o.stitch.type !== "none"), [doc.objects, selection]);
  const [p, setP] = useState<OutlineParams>(() => loadMerged(KEY, PRESETS[0].p));
  const [keep, setKeep] = useState(false);
  const [as, setAs] = useState<"fill" | "running">("fill");
  const [result, setResult] = useState<{ id: string; paths: SubPath[] }[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLCanvasElement>(null);
  const plan = useStore((s) => s.plan);

  useEffect(() => {
    if (!objects.length) {
      setResult(null);
      setError(null);
      setBusy(false);
      return;
    }
    let live = true;
    setBusy(true);
    setError(null);
    const t = setTimeout(() => {
      engine
        .stitchOutline(
          doc,
          objects.map((o) => o.id),
          p,
        )
        .then((r) => {
          if (!live) return;
          setResult(r);
          setError(null);
        })
        .catch(() => {
          if (!live) return;
          setResult(null);
          setError("Could not trace shapes — try adjusting the settings or re-selecting objects");
        })
        .finally(() => live && setBusy(false));
    }, 200);
    return () => {
      live = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc, selection.join(","), p.buffer, p.inset, p.smoothness, p.threshold]);

  // preview: the stitches faint, the rebuilt shapes on top
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const W = 520;
    const H = 380;
    const dpr = window.devicePixelRatio || 1;
    c.width = W * dpr;
    c.height = H * dpr;
    c.style.width = `${W}px`;
    c.style.height = `${H}px`;
    const ctx = c.getContext("2d")!;
    ctx.clearRect(0, 0, c.width, c.height);
    const idx = new Set(objects.map((o) => doc.objects.indexOf(o)));
    const b = plan && planBounds(plan, (i) => idx.has(plan.objects[i]));
    if (!b || (!(b.w > 0) && !(b.h > 0))) return;
    const [x0, y0, x1, y1] = [b.x, b.y, b.x + b.w, b.y + b.h];
    const s = Math.min((W - 24) / Math.max(1, x1 - x0), (H - 24) / Math.max(1, y1 - y0));
    ctx.setTransform(s * dpr, 0, 0, s * dpr, dpr * ((W - (x1 - x0) * s) / 2 - x0 * s), dpr * ((H - (y1 - y0) * s) / 2 - y0 * s));
    const color = (o: DesignObject) => doc.threads.find((t) => t.id === o.thread)?.color ?? "#333";
    // stitches
    if (plan) {
      ctx.lineWidth = 0.15;
      ctx.globalAlpha = 0.35;
      let pen = false;
      ctx.beginPath();
      for (let i = 0; i < plan.flags.length; i++) {
        const f = plan.flags[i];
        if (!idx.has(plan.objects[i]) || f & FLAG.COMMANDS) {
          pen = false;
          continue;
        }
        const x = plan.coords[2 * i];
        const y = plan.coords[2 * i + 1];
        if (pen) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
        pen = true;
      }
      ctx.strokeStyle = cssToken("--muted", "#888");
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    for (const r of result ?? []) {
      const o = objects.find((x) => x.id === r.id);
      if (!o || !r.paths.length) continue;
      const path = pathsToPath2D(r.paths);
      ctx.fillStyle = color(o);
      ctx.globalAlpha = 0.45;
      ctx.fill(path, "evenodd");
      ctx.globalAlpha = 1;
      ctx.strokeStyle = color(o);
      ctx.lineWidth = 1.5 / s;
      ctx.stroke(path);
    }
  }, [result, plan, doc, objects]);

  const shapes = (result ?? []).reduce((n, r) => n + r.paths.length, 0);
  const empty = (result ?? []).filter((r) => !r.paths.length).length;
  const set = (q: Partial<OutlineParams>) => {
    const next = { ...p, ...q };
    setP(next);
    safeSetItem(KEY, JSON.stringify(next));
  };
  const apply = () => {
    if (!result) return;
    const s = useStore.getState();
    const stitch = (o: DesignObject): StitchParams =>
      as === "fill" ? (o.stitch.type === "fill" ? o.stitch : defaultStitch("fill")) : defaultStitch("running");
    const made: string[] = [];
    s.commit((d) => {
      const out: DesignObject[] = [];
      for (const o of d.objects) {
        const r = result.find((x) => x.id === o.id);
        if (!r || !r.paths.length) {
          out.push(o);
          continue;
        }
        const rebuilt = keepPinsOn(o, { ...o, paths: r.paths, stitch: stitch(o) });
        if (keep) {
          const id = uid();
          out.push(o, { ...rebuilt, id, name: `${o.name} (shape)` });
          made.push(id);
        } else {
          out.push(rebuilt);
          made.push(o.id);
        }
      }
      return { ...d, objects: out };
    });
    s.select(made);
    s.toast(`Rebuilt ${shapes} shape${shapes === 1 ? "" : "s"} from ${made.length} object${made.length === 1 ? "" : "s"}`, "success");
    onClose();
  };

  return (
    <Dialog
      wide
      live
      title="Rebuild shapes from stitches"
      onClose={onClose}
      footer={
        <>
          <span className={`whitespace-nowrap text-[length:var(--fs-sm)] tabular-nums ${error ? "text-[var(--warning-text)]" : "text-[var(--muted)]"}`}>
            {busy
              ? "Tracing shapes…"
              : error
                ? error
                : result
                  ? `${shapes} shape${shapes === 1 ? "" : "s"}${empty ? ` · ${empty} object${empty === 1 ? "" : "s"} gave none — try a larger buffer` : ""}`
                  : ""}
          </span>
          <div className="flex-1" />
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn
            variant="primary"
            disabled={!shapes || busy}
            title={
              !objects.length
                ? "Select stitched objects first"
                : !shapes
                  ? "No shapes found — try adjusting Buffer or Threshold"
                  : keep
                    ? "Add rebuilt shapes to the design"
                    : "Replace the selected objects with the rebuilt shapes"
            }
            onClick={apply}
          >
            {keep ? "Add shapes" : "Replace with shapes"}
          </Btn>
        </>
      }
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4 max-[900px]:grid-cols-1 [&>*]:min-w-0">
        <div>
          <p className="my-1 mx-0.5 text-[length:var(--fs-sm)] leading-normal text-[var(--muted)]" style={{ marginTop: "0"}}>
            Turns individual stitches back into editable shapes — ideal for an imported stitch file (DST, PES, JEF…) so you can resize it cleanly, adjust
            density or choose new fills.
          </p>
          {!objects.length && (
            <p className="mx-0.5 my-1 text-[length:var(--fs-sm)] leading-normal text-[var(--warning-text)]">Select the objects to rebuild first (for example, the colour blocks of an imported stitch file — DST, PES, JEF…).</p>
          )}
          <div className="mb-2 flex flex-wrap gap-1">
            {PRESETS.map((x) => (
              <Btn
                key={x.id}
                type="button"
                size="small"
                variant={x.p.buffer === p.buffer && x.p.inset === p.inset ? "primary" : "secondary"}
                title={x.hint}
                onClick={() => set(x.p)}
              >
                {x.label}
              </Btn>
            ))}
          </div>
          <Row
            label="Buffer"
            title="Expands each stitch line outwards by this distance — set to at least half the row spacing to merge neighbouring fill rows into one solid shape"
          >
            <Num value={p.buffer} unit="mm" step={0.05} min={0.001} max={2} digits={3} onChange={(v) => set({ buffer: v })} />
          </Row>
          <Row label="Inset" title="Shrinks the merged outline back inwards — usually set equal to Buffer so the rebuilt shape keeps its original size">
            <Num value={p.inset} unit="mm" step={0.05} min={0} max={5} digits={3} onChange={(v) => set({ inset: v })} />
          </Row>
          <Row
            label="Smoothness"
            title="How far the rebuilt outline may simplify away from individual stitch points — higher gives cleaner, rounder curves with fewer nodes"
          >
            <Num value={p.smoothness} unit="mm" step={0.05} min={0.01} max={5} onChange={(v) => set({ smoothness: v })} />
          </Row>
          <Row label="Threshold" title="Drops tiny stray shapes and holes smaller than this area so thread knots or trim stubs don't become objects">
            <Num value={p.threshold} unit="mm²" step={1} min={0} max={100} onChange={(v) => set({ threshold: v })} />
          </Row>
          <Row label="Stitch as" title="Choose how the rebuilt shapes will be stitched">
            <Seg
              value={as}
              options={
                [
                  ["fill", "Fill", "Stitch rebuilt shapes as fills (existing fills keep their current settings)"],
                  ["running", "Outline", "Stitch rebuilt shapes as single running-stitch outlines"],
                ] as const
              }
              onChange={(v) => setAs(v)}
            />
          </Row>
          <Row label="Keep original" title="Add the rebuilt shapes alongside the original stitched objects instead of replacing them">
            <Toggle on={keep} onChange={setKeep} />
          </Row>
        </div>
        <div className="max-w-full overflow-auto rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg)] p-2 [&_canvas]:block [&_canvas]:max-w-full">
          <canvas ref={ref} />
        </div>
      </div>
    </Dialog>
  );
}
