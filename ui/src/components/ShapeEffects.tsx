// Shape effects (Path ▸ Effects): round corners, pucker &
// bloat, zig zag, roughen, twist, warp, simplify, smooth, add anchor points.
// Live preview on the real stitches; Apply commits one undo step, Cancel
// restores the shapes.

import { useEffect, useMemo, useRef, useState } from "react";
import { syncGradientGeometry } from "../lib/gradient";
import { nodeCount, simplifyForStitching } from "../lib/stitchSimplify";
import { flattenSubPath } from "../lib/bezier";
import { objectBounds, unionBoxes } from "../lib/geometry";
import { applyEffect, DEFAULT_EFFECTS, WARPS, type Box, type EffectId, type EffectParams, type WarpStyle } from "../lib/shapeOps";
import { useStore } from "../store";
import type { DesignObject, StitchDocument, SubPath } from "../types";
import { Dialog, Row, Seg, Slider, Toggle, Btn } from "./ui";
import { safeSetItem, storedItem } from "../lib/storage";

const KEY = "yes.effects";
let pending: EffectId | null = null;

/** Open the effects dialog on one effect. */
export function openEffect(id: EffectId) {
  pending = id;
  useStore.getState().setDialog("effects");
}

export const EFFECTS: { id: EffectId; label: string; title: string }[] = [
  { id: "corners", label: "Round corners", title: "Round, scalloped (inverted) or flat bevelled (chamfered) corners" },
  { id: "pucker", label: "Pucker & bloat", title: "Push curves out into puffs (bloat), or pull them inwards into points (pucker)" },
  { id: "zigzag", label: "Zig-zag", title: "Add regular sharp or wavy ridges along the path" },
  { id: "roughen", label: "Roughen", title: "Add random jagged or wobbly edges for a hand-drawn look" },
  { id: "twist", label: "Twist", title: "Swirl the shape more at the centre than at the outer edges" },
  { id: "warp", label: "Warp", title: "Bend the shape into an arc, arch, bulge, flag, wave, fish, rise, inflate or squeeze" },
  {
    id: "simplify",
    label: "Simplify",
    title: "Fit clean curves with fewer anchor points while keeping straight lines and crisp corners — tidies up traced or imported paths",
  },
  { id: "smooth", label: "Smooth", title: "Turn sharp corners into flowing curves" },
  { id: "anchors", label: "Add anchors", title: "Split every segment in half to add anchor points for finer editing or distortion" },
];

const CORNER_STYLES: { id: "round" | "inverted" | "chamfer"; label: string; title: string }[] = [
  { id: "round", label: "Round", title: "Smooth circular curve at each corner" },
  { id: "inverted", label: "Inverted", title: "Inward-curving scalloped notch at each corner" },
  { id: "chamfer", label: "Chamfer", title: "Flat bevelled corner cut straight across the tip" },
];

const WARP_TITLES: Record<WarpStyle, string> = {
  arc: "Arc — bends the shape like a fan, curving one side more than the other",
  arch: "Arch — curves the whole shape smoothly into an arch",
  bulge: "Bulge — swells the middle outwards (or pinches it inwards with negative bend)",
  flag: "Flag — ripples the shape in an S-wave like a waving banner",
  wave: "Wave — pinches and swells in an alternating wave along the shape",
  fish: "Fish — flares one end wide while tapering the other",
  rise: "Rise — lifts one side smoothly upwards like a ribbon",
  inflate: "Inflate — puffs the centre outwards in all directions like a pillow",
  squeeze: "Squeeze — pulls the middle inwards into a waist",
};

function loadParams(): EffectParams {
  try {
    const raw = JSON.parse(storedItem(KEY) ?? "{}");
    const out = { ...DEFAULT_EFFECTS } as EffectParams;
    for (const k of Object.keys(DEFAULT_EFFECTS) as EffectId[]) (out as unknown as Record<string, unknown>)[k] = { ...DEFAULT_EFFECTS[k], ...(raw[k] ?? {}) };
    return out;
  } catch {
    return DEFAULT_EFFECTS;
  }
}

/** Sample shape for the effect thumbnails: a rounded-ish square with a notch. */
const SAMPLE: SubPath = {
  closed: true,
  nodes: [{ p: [4, 4] }, { p: [20, 4] }, { p: [28, 4] }, { p: [28, 20] }, { p: [16, 28] }, { p: [4, 20] }],
};
const SAMPLE_BOX: Box = { x: 4, y: 4, w: 24, h: 24 };

function thumbPath<K extends EffectId>(id: K, p: EffectParams[K]): string {
  // scale size-like parameters to the 32-unit thumbnail
  const q = { ...p } as Record<string, unknown>;
  if (id === "corners") q.radius = Math.min(8, (p as EffectParams["corners"]).radius * 1.2);
  if (id === "zigzag") q.size = Math.min(3, (p as EffectParams["zigzag"]).size);
  if (id === "roughen") q.size = Math.min(2.5, (p as EffectParams["roughen"]).size * 1.2);
  const [sp] = applyEffect([SAMPLE], id, q as EffectParams[K], SAMPLE_BOX);
  const pts = flattenSubPath(sp, 0.4);
  return pts.map((v, i) => `${i ? "L" : "M"}${v[0].toFixed(2)} ${v[1].toFixed(2)}`).join("") + (sp.closed ? "Z" : "");
}

function NodesPreview({ id, p }: { id: EffectId; p: EffectParams[EffectId] }) {
  const [sp] = applyEffect([SAMPLE], id, p as never, SAMPLE_BOX);
  return (
    <>
      {sp.nodes.map((n, i) => (
        <rect key={i} x={n.p[0] - 0.8} y={n.p[1] - 0.8} width={1.6} height={1.6} fill="var(--select)" />
      ))}
    </>
  );
}

export function ShapeEffectsDialog({ onClose }: { onClose: () => void }) {
  const [id, setId] = useState<EffectId>(pending ?? (storedItem(KEY + ".last") as EffectId) ?? "corners");
  const [params, setParams] = useState<EffectParams>(loadParams);
  const [preview, setPreview] = useState(true);
  // the shapes as they were when the dialog opened
  const orig = useMemo(() => {
    const s = useStore.getState();
    return s.doc.objects.filter((o) => s.selection.includes(o.id) && !o.text && o.paths.some((sp) => sp.nodes.length >= 2));
  }, []);
  const skipped = useMemo(() => {
    const s = useStore.getState();
    return s.doc.objects.filter((o) => s.selection.includes(o.id) && o.text).length;
  }, []);
  const box = useMemo<Box>(() => unionBoxes(orig.map(objectBounds)) ?? { x: 0, y: 0, w: 10, h: 10 }, [orig]);
  const applied = useRef(false);
  useEffect(() => {
    pending = null;
  }, []);

  const transform = (d: StitchDocument, withEffect: boolean): StitchDocument => {
    const map = new Map<string, DesignObject>(orig.map((o) => [o.id, withEffect ? { ...o, paths: applyEffect(o.paths, id, params[id] as never, box) } : o]));
    let next: StitchDocument = { ...d, objects: d.objects.map((o) => map.get(o.id) ?? o) };
    for (const o of map.values()) next = syncGradientGeometry(next, o);
    return next;
  };

  // live preview
  useEffect(() => {
    if (!orig.length) return;
    useStore.getState().liveUpdate((d) => transform(d, preview));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, params, preview]);
  // closing without Apply restores the shapes
  useEffect(
    () => () => {
      if (!applied.current && orig.length) useStore.getState().liveUpdate((d) => transform(d, false));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const set = <K extends EffectId>(k: K, patch: Partial<EffectParams[K]>) =>
    setParams((p) => {
      const next = { ...p, [k]: { ...p[k], ...patch } };
      safeSetItem(KEY, JSON.stringify(next));
      return next;
    });
  const choose = (k: EffectId) => {
    setId(k);
    safeSetItem(KEY + ".last", k);
  };
  const apply = () => {
    const s = useStore.getState();
    applied.current = true;
    s.liveUpdate((d) => transform(d, false));
    s.commit((d) => transform(d, true));
    onClose();
  };
  const nodesBefore = orig.reduce((a, o) => a + o.paths.reduce((b, sp) => b + sp.nodes.length, 0), 0);
  const nodesAfter = orig.reduce((a, o) => a + applyEffect(o.paths, id, params[id] as never, box).reduce((b, sp) => b + sp.nodes.length, 0), 0);
  const p = params;

  return (
    <Dialog
      live
      title="Shape effects"
      onClose={onClose}
      wide
      footer={
        <>
          <label className="inline-flex items-center gap-[var(--sp-1-5)] text-[length:var(--fs-md)]" title="Preview the effect live on the canvas before applying">
            <Toggle on={preview} onChange={setPreview} /> Preview
          </label>
          <span className="whitespace-nowrap text-[length:var(--fs-sm)] tabular-nums text-[var(--muted)]">
            {orig.length} object{orig.length === 1 ? "" : "s"} · {nodesBefore} → {nodesAfter} anchor points
          </span>
          <div className="flex-1" />
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn
            variant="primary"
            disabled={!orig.length}
            title={!orig.length ? "Select one or more shapes first" : "Apply effect to selected shapes (one undo step)"}
            onClick={apply}
          >
            Apply
          </Btn>
        </>
      }
    >
      {!orig.length ? (
        <p className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]">Select one or more shapes first{skipped ? " (lettering is edited in the lettering panel)" : ""}.</p>
      ) : (
        <div className="grid grid-cols-[300px_minmax(0,1fr)] gap-4 max-[760px]:grid-cols-1">
          <div className="grid grid-cols-3 content-start gap-[var(--sp-1-5)]">
            {EFFECTS.map((e) => (
              <Btn
                key={e.id}
                variant={id === e.id ? "primary" : "secondary"}
                size="large"
                className="h-auto flex-col gap-2 p-3"
                aria-pressed={id === e.id}
                title={e.title}
                onClick={() => choose(e.id)}
              >
                <svg viewBox="0 0 32 32">
                  <path d={thumbPath(e.id, params[e.id] as never)} />
                  {id === e.id && <NodesPreview id={e.id} p={params[e.id]} />}
                </svg>
                <span>{e.label}</span>
              </Btn>
            ))}
          </div>
          <div className="min-w-0">
            <h3>{EFFECTS.find((e) => e.id === id)?.label}</h3>
            <p className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]">{EFFECTS.find((e) => e.id === id)?.title}.</p>
            {id === "corners" && (
              <>
                <Row label="Style" title="Corner shape applied at sharp bends">
                  <Seg
                    value={p.corners.style}
                    options={CORNER_STYLES.map((cs) => [cs.id, cs.label, cs.title] as const)}
                    onChange={(style) => set("corners", { style })}
                  />
                </Row>
                <Row label="Radius" title="Size of the rounded, scalloped or bevelled corner cut">
                  <Slider min={0} max={30} step={0.1} unit="mm" value={p.corners.radius} onChange={(v) => set("corners", { radius: v })} />
                </Row>
                <Row label="Only corners over" title="Corners turning less sharply than this stay untouched">
                  <Slider min={1} max={170} step={1} digits={0} unit="°" value={p.corners.minTurn} onChange={(v) => set("corners", { minTurn: v })} />
                </Row>
                <p className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]">Tip: with the Node tool (A), drag individual corner widgets to round a single corner.</p>
              </>
            )}
            {id === "pucker" && (
              <>
                <Row label="Amount" title="Negative pulls points inwards (star-like pucker); positive pushes curves outwards (puffy bloat)">
                  <Slider min={-100} max={100} step={1} digits={0} unit="%" value={p.pucker.amount} onChange={(v) => set("pucker", { amount: v })} />
                </Row>
                <Row label="Extra points" title="Anchor points inserted per segment first — adds more petals or spikes">
                  <Slider min={0} max={6} step={1} digits={0} value={p.pucker.detail} onChange={(v) => set("pucker", { detail: Math.round(v) })} />
                </Row>
              </>
            )}
            {id === "zigzag" && (
              <>
                <Row label="Size" title="Height of each ridge extending outwards from the path">
                  <Slider min={0.1} max={10} step={0.1} unit="mm" value={p.zigzag.size} onChange={(v) => set("zigzag", { size: v })} />
                </Row>
                <Row label="Ridges / segment" title="Number of peaks and valleys placed along each path segment">
                  <Slider min={1} max={40} step={1} digits={0} value={p.zigzag.ridges} onChange={(v) => set("zigzag", { ridges: Math.round(v) })} />
                </Row>
                <Row label="Points" title="Choose wavy rounded peaks or crisp pointed zig-zag teeth">
                  <Seg
                    value={!!p.zigzag.smooth}
                    options={
                      [
                        [true, "Smooth", "Smooth, wavy ridges"],
                        [false, "Corner", "Sharp, pointed zig-zag corners"],
                      ] as const
                    }
                    onChange={(v) => set("zigzag", { smooth: v })}
                  />
                </Row>
              </>
            )}
            {id === "roughen" && (
              <>
                <Row label="Size" title="Maximum random displacement distance from the original edge">
                  <Slider min={0.1} max={6} step={0.1} unit="mm" value={p.roughen.size} onChange={(v) => set("roughen", { size: v })} />
                </Row>
                <Row label="Detail" title="Number of roughened points added per centimetre of path">
                  <Slider min={0.5} max={20} step={0.5} unit="/cm" value={p.roughen.detail} onChange={(v) => set("roughen", { detail: v })} />
                </Row>
                <Row label="Points" title="Choose soft wobbly curves or sharp jagged edges">
                  <Seg
                    value={!!p.roughen.smooth}
                    options={
                      [
                        [true, "Smooth", "Soft, wobbly hand-drawn curves"],
                        [false, "Corner", "Sharp, jagged torn corners"],
                      ] as const
                    }
                    onChange={(v) => set("roughen", { smooth: v })}
                  />
                </Row>
                <Row label="Variation" title="Generate a different random edge pattern using the same size and detail">
                  <Btn size="small" title="Pick a new random edge variation" onClick={() => set("roughen", { seed: (p.roughen.seed % 9973) + 1 })}>
                    Shuffle
                  </Btn>
                </Row>
              </>
            )}
            {id === "twist" && (
              <Row label="Angle" title="How far the centre twists relative to the outer edges — positive twists clockwise, negative counter-clockwise">
                <Slider min={-360} max={360} step={1} digits={0} unit="°" value={p.twist.angle} onChange={(v) => set("twist", { angle: v })} />
              </Row>
            )}
            {id === "warp" && (
              <>
                <div className="mb-2 grid grid-cols-5 gap-1">
                  {WARPS.map((w) => (
                    <Btn
                      key={w.id}
                      variant={p.warp.style === w.id ? "primary" : "secondary"}
                      size="large"
                      className="h-auto flex-col gap-2 p-3"
                      aria-pressed={p.warp.style === w.id}
                      title={WARP_TITLES[w.id]}
                      onClick={() => set("warp", { style: w.id })}
                    >
                      <svg viewBox="0 0 32 32">
                        <path d={thumbPath("warp", { ...p.warp, style: w.id, bend: 50 })} />
                      </svg>
                      <span>{w.label}</span>
                    </Btn>
                  ))}
                </div>
                <Row label="Bend" title="Strength and direction of the warp — negative bends in the opposite direction">
                  <Slider min={-100} max={100} step={1} digits={0} unit="%" value={p.warp.bend} onChange={(v) => set("warp", { bend: v })} />
                </Row>
                <Row label="Direction" title="Axis the warp bends along">
                  <Seg
                    value={!!p.warp.vertical}
                    options={
                      [
                        [false, "Horizontal", "Bend across the width of the shape"],
                        [true, "Vertical", "Bend along the height of the shape"],
                      ] as const
                    }
                    onChange={(v) => set("warp", { vertical: v })}
                  />
                </Row>
              </>
            )}
            {id === "simplify" && (
              <>
                <Row label="Tolerance" title="How far the simplified curve may stray from the original path — higher removes more points">
                  <Slider min={0.02} max={3} step={0.02} unit="mm" value={p.simplify.tolerance} onChange={(v) => set("simplify", { tolerance: v })} />
                </Row>
                <Row label="Corner angle" title="Turns sharper than this stay crisp corners instead of being rounded">
                  <Slider min={10} max={170} step={1} digits={0} unit="°" value={p.simplify.corner} onChange={(v) => set("simplify", { corner: v })} />
                </Row>
                <Row label="Straight lines" title="Keep flat stretches as straight segments (ideal for logos and lettering)">
                  <Toggle on={p.simplify.lines ?? true} onChange={(v) => set("simplify", { lines: v })} />
                </Row>
              </>
            )}
            {id === "smooth" && (
              <>
                <Row label="Tension" title="How tightly smoothed curves hug the original path — lower is softer, higher is tighter">
                  <Slider min={0.2} max={1.6} step={0.05} value={p.smooth.tension} onChange={(v) => set("smooth", { tension: v })} />
                </Row>
                <Row label="Keep corners over" title="Corners turning more sharply than this stay sharp (180° smooths all corners)">
                  <Slider min={10} max={180} step={1} digits={0} unit="°" value={p.smooth.keep} onChange={(v) => set("smooth", { keep: v })} />
                </Row>
              </>
            )}
            {id === "anchors" && (
              <Row label="Times" title="Each pass splits every path segment in half, doubling the anchor points">
                <Slider min={1} max={4} step={1} digits={0} value={p.anchors.times} onChange={(v) => set("anchors", { times: Math.round(v) })} />
              </Row>
            )}
            {skipped > 0 && (
              <p className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]">
                {skipped} lettering object{skipped === 1 ? "" : "s"} left out — lettering stays editable text.
              </p>
            )}
          </div>
        </div>
      )}
    </Dialog>
  );
}

/** Run a path operation on every selected shape (one undo step). */
export function pathCommand(fn: (sp: SubPath) => SubPath, label: string) {
  const s = useStore.getState();
  const ids = new Set(s.doc.objects.filter((o) => s.selection.includes(o.id) && !o.text).map((o) => o.id));
  if (!ids.size) return s.toast("Select one or more shapes first");
  s.commit((d) => {
    let next: StitchDocument = {
      ...d,
      objects: d.objects.map((o) => (ids.has(o.id) ? { ...o, paths: o.paths.map((sp) => (sp.nodes.length >= 2 ? fn(sp) : sp)) } : o)),
    };
    for (const o of next.objects) if (ids.has(o.id)) next = syncGradientGeometry(next, o);
    return next;
  });
  s.toast(`${label}: ${ids.size} object${ids.size === 1 ? "" : "s"}`);
}

/**
 * Simplify for stitching on the selection (or on `ids`), one undo step,
 * saying how many nodes went. Lettering is left alone (its glyphs are drawn
 * for stitching already).
 */
export function simplifySelectionForStitching(ids?: string[]) {
  const s = useStore.getState();
  const pick = new Set(ids ?? s.selection);
  const objs = s.doc.objects.filter((o) => pick.has(o.id) && !o.text && !o.locked);
  if (!objs.length) return s.toast("Select one or more shapes first");
  const before = objs.reduce((n, o) => n + nodeCount(o.paths), 0);
  const done = new Map(objs.map((o) => [o.id, o.paths.map((sp) => (sp.nodes.length >= 3 ? simplifyForStitching(sp) : sp))]));
  const after = [...done.values()].reduce((n, p) => n + nodeCount(p), 0);
  if (after === before) return s.toast("Already clean — no nodes could be removed");
  s.commit((d) => {
    let next: StitchDocument = { ...d, objects: d.objects.map((o) => (done.has(o.id) ? { ...o, paths: done.get(o.id)! } : o)) };
    for (const o of next.objects) if (done.has(o.id)) next = syncGradientGeometry(next, o);
    return next;
  });
  s.toast(`Simplified for stitching: ${before - after} node${before - after === 1 ? "" : "s"} removed (${before} → ${after})`, "success");
}

/** Guided fill: the selected open line becomes the guide of the selected fill (and is removed). */
export function lineAsFillGuide() {
  const s = useStore.getState();
  const sel = s.doc.objects.filter((o) => s.selection.includes(o.id));
  const fill = sel.find((o) => o.stitch.type === "fill" && !o.stitch.gradient && o.paths.some((sp) => sp.closed));
  const line = sel.find((o) => o !== fill && o.paths.some((sp) => !sp.closed && sp.nodes.length >= 2));
  if (!fill || !line) return s.toast("Select a fill shape and an open line together (Shift-click)");
  const guide = line.paths.find((sp) => !sp.closed && sp.nodes.length >= 2)!;
  s.commit((d) => ({
    ...d,
    objects: d.objects
      .filter((o) => o.id !== line.id)
      .map((o) => (o.id === fill.id && o.stitch.type === "fill" ? { ...o, stitch: { ...o.stitch, method: "guided" as const, guide } } : o)),
  }));
  s.select([fill.id]);
  s.toast("Guided fill applied — the open line became the fill's guide (Undo restores it)", "success");
}
