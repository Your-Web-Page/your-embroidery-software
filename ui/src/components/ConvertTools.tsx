// Shape conversions (Path menu · context bar "Convert"): fill → satin,
// fill → centre line, satin → centre line, centre line → rails, zig-zag line
// → satin, patterned satin, break apart, remove duplicated points. One live
// dialog in the style of Shape effects: pick a conversion, tune it while the
// result previews on the canvas, Apply commits one undo step.

import { ArrowRightArrowLeft as ArrowRightLeft, Boxes3, ChartLine, CheckDouble, ChevronDown, Link, PencilToLine, Route, Shapes4, Sparkles, SquareLineHorizontal } from "@gravity-ui/icons";
import { useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "../store";
import type { DesignObject, SubPath, Vec2 } from "../types";
import type { IconType } from "../icons/iconTypes";
import { flattenSubPath } from "../lib/bezier";
import { patternSatin, SATIN_PATTERNS, type SatinPattern, type ZigzagPattern } from "../lib/convert";
import { applies, applyPlan, DEFAULT_CONVERT, planConversion, UNDERLAYS, type ConvertId, type ConvertOptions, type ConvertPlan } from "../lib/convertActions";
import { Dialog, Num, placeNear, Row, Seg, Slider, Toggle, useDismiss, Btn } from "./ui";
import { safeSetItem, storedItem } from "../lib/storage";
import { defaultSatin } from "../lib/geometry";

// v2: a new fill → satin conversion starts from the fabric's pull compensation
const KEY = "yes.convert.v2";
let pending: ConvertId | null = null;

/** Open the Convert dialog on one conversion. */
export function openConvert(id: ConvertId) {
  pending = id;
  useStore.getState().setDialog("convert");
}

export const CONVERSIONS: { id: ConvertId; label: string; menu: string; title: string; icon: IconType }[] = [
  { id: "fillToSatin", label: "Fill → satin", menu: "Fill to satin…", title: "Turn a fill shape into satin columns using cross-lines (rungs) — the shape's outline becomes the two outer edges (rails)", icon: Shapes4 },
  { id: "fillToStroke", label: "Centre line", menu: "Fill to centre line…", title: "Trace the centre line of a fill shape as a running stitch or a satin column matching the shape's width", icon: PencilToLine },
  { id: "satinToStroke", label: "Satin → run", menu: "Satin to centre line…", title: "Extract a running stitch down the middle of a satin column", icon: Route },
  { id: "satinToRails", label: "Centre → rails", menu: "Satin centre line to rails…", title: "Convert a single-line satin (or plain line) into two editable outer edges (rails) with cross-lines (rungs)", icon: SquareLineHorizontal },
  { id: "zigzagToSatin", label: "Zig-zag → satin", menu: "Zig-zag line to satin…", title: "Convert a line drawn back and forth across a column into a two-rail satin stitch", icon: ChartLine },
  { id: "patternSatin", label: "Patterned satin", menu: "Patterned satin along a line…", title: "Build a decorative satin column along a line in pearls, diamonds, squares, triangles, waves or arches", icon: Sparkles },
  { id: "breakApart", label: "Break apart", menu: "Break apart fill…", title: "Repair a fill with crossing outlines or stray loops and split it into separate clean shapes", icon: Boxes3 },
  { id: "dedupe", label: "Duplicates", menu: "Remove duplicated points…", title: "Remove anchor points that repeat or sit almost on top of an earlier point along the path", icon: CheckDouble },
  { id: "connectLines", label: "Connect lines", menu: "Connect lines…", title: "Join loose line pieces into as few continuous lines as possible, so the machine sews them with fewer jumps and trims", icon: Link },
];

const NEEDS: Record<ConvertId, string> = {
  fillToSatin: "Select a closed fill shape together with open cross-lines (rungs) drawn across it",
  fillToStroke: "Select at least one closed fill shape",
  satinToStroke: "Select at least one satin column",
  satinToRails: "Select a single-line satin or a running-stitch line",
  zigzagToSatin: "Select an open line with at least 4 anchor points",
  patternSatin: "Select a running-stitch line or single-line satin",
  breakApart: "Select at least one closed fill shape",
  dedupe: "Select at least one non-text shape",
  connectLines: "Select at least two open running-stitch lines",
};

const PATTERN_TITLES: Record<SatinPattern, string> = {
  normal: "Plain — even-width satin column along the line",
  pearl: "Pearls — scalloped, bead-like bulges repeating along the column",
  diamond: "Diamonds — pointed diamond shapes repeating along the column",
  square: "Squares — stepped rectangular blocks repeating along the column",
  triangle: "Triangles — tapered saw-like wedges repeating along the column",
  wave: "Wave — smooth undulating swells repeating along the column",
  arch: "Arch — rounded arches along one side of the column",
};

function loadOptions(): ConvertOptions {
  try {
    const raw = JSON.parse(storedItem(KEY) ?? "{}");
    const out = { ...DEFAULT_CONVERT } as Record<string, unknown>;
    for (const k of Object.keys(DEFAULT_CONVERT)) out[k] = { ...(DEFAULT_CONVERT as unknown as Record<string, object>)[k], ...(raw[k] ?? {}) };
    return out as unknown as ConvertOptions;
  } catch {
    return DEFAULT_CONVERT;
  }
}

const outlineOf = (paths: SubPath[]) => {
  // a satin's rails as one closed outline for a thumbnail
  if (paths.length < 2) return "";
  const a = flattenSubPath(paths[0], 0.3);
  const b = flattenSubPath(paths[1], 0.3).reverse();
  return [...a, ...b].map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join("") + "Z";
};
const polyline = (pts: Vec2[]) => pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join("");

const ZIGZAGS: { id: ZigzagPattern; label: string; pts: Vec2[]; title: string }[] = [
  {
    id: "square",
    label: "Square",
    title: "Square — alternating rectangular steps along each edge (four points per stitch block)",
    pts: [
      [3, 22],
      [3, 10],
      [9, 10],
      [9, 22],
      [15, 22],
      [15, 10],
      [21, 10],
      [21, 22],
      [27, 22],
      [27, 10],
    ],
  },
  {
    id: "sawtooth",
    label: "Sawtooth",
    title: "Sawtooth — slanted strokes alternating point-by-point between the two edges",
    pts: [
      [3, 22],
      [6, 10],
      [10, 22],
      [13, 10],
      [17, 22],
      [20, 10],
      [24, 22],
      [27, 10],
    ],
  },
  {
    id: "zigzag",
    label: "Zig-zag",
    title: "Zig-zag — continuous V-shaped strokes where stitch direction follows the drawn line",
    pts: [
      [3, 22],
      [7, 10],
      [11, 22],
      [15, 10],
      [19, 22],
      [23, 10],
      [27, 22],
    ],
  },
];

export function ConvertDialog({ onClose }: { onClose: () => void }) {
  // the document and selection as they were when the dialog opened
  const base = useMemo(() => {
    const d = useStore.getState().doc;
    return { objects: d.objects, groupParents: d.groupParents, groupNames: d.groupNames };
  }, []);
  const sel = useMemo(() => {
    const s = useStore.getState();
    return s.doc.objects.filter((o) => s.selection.includes(o.id) && !o.locked);
  }, []);
  const first = CONVERSIONS.find((c) => applies(c.id, sel))?.id ?? "fillToSatin";
  const last = storedItem(KEY + ".last") as ConvertId | null;
  const [id, setId] = useState<ConvertId>(pending ?? (last && CONVERSIONS.some((c) => c.id === last) && applies(last, sel) ? last : first));
  const [opts, setOpts] = useState<ConvertOptions>(loadOptions);
  const [preview, setPreview] = useState(true);
  const [plan, setPlan] = useState<ConvertPlan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const applied = useRef(false);
  const run = useRef(0);
  useEffect(() => {
    pending = null;
  }, []);

  // the objects and their groups as they were (a preview may dissolve or add groups)
  const restore = () => useStore.getState().liveUpdate((d) => ({ ...d, ...base }));

  // compute the plan (debounced) and preview it on the canvas
  useEffect(() => {
    const ticket = ++run.current;
    setBusy(true);
    const t = setTimeout(async () => {
      let r: ConvertPlan | string;
      try {
        r = await planConversion(id, sel, opts);
      } catch (e) {
        r = String((e as Error)?.message ?? e);
      }
      if (ticket !== run.current) return;
      setBusy(false);
      if (typeof r === "string") {
        setPlan(null);
        setError(r);
        restore();
        return;
      }
      setPlan(r);
      setError(null);
      if (preview) useStore.getState().liveUpdate((d) => applyPlan({ ...d, ...base }, r as ConvertPlan));
      else restore();
    }, 120);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, opts, preview]);
  // closing without Apply restores the shapes
  useEffect(
    () => () => {
      // a plan still being worked out is dropped (it would land after the restore)
      run.current++;
      if (!applied.current) restore();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const set = <K extends keyof ConvertOptions>(k: K, patch: Partial<ConvertOptions[K]>) =>
    setOpts((p) => {
      const next = { ...p, [k]: { ...p[k], ...patch } };
      safeSetItem(KEY, JSON.stringify(next));
      return next;
    });
  const choose = (k: ConvertId) => {
    setId(k);
    safeSetItem(KEY + ".last", k);
  };
  const apply = () => {
    if (!plan) return;
    const s = useStore.getState();
    applied.current = true;
    restore();
    s.commit((d) => applyPlan(d, plan));
    s.select(plan.select);
    s.toast(plan.summary, "success");
    onClose();
  };
  const conv = CONVERSIONS.find((c) => c.id === id)!;
  const o = opts;
  const hasCutLines = sel.some((x) => !x.text && x.stitch.type !== "fill" && x.paths.some((sp) => !sp.closed && sp.nodes.length >= 2));
  const hasLines = sel.some((x) => !x.text && x.stitch.type !== "satin" && x.stitch.type !== "fill");

  return (
    <Dialog
      live
      title="Convert shapes"
      onClose={onClose}
      wide
      footer={
        <>
          <label className="inline-flex items-center gap-[var(--sp-1-5)] text-[length:var(--fs-md)]" title="Preview the converted result live on the canvas before applying">
            <Toggle on={preview} onChange={setPreview} /> Preview
          </label>
          <span className="whitespace-nowrap text-[length:var(--fs-sm)] tabular-nums text-[var(--muted)]">{busy ? "Working…" : error ? "" : plan?.summary}</span>
          <div className="flex-1" />
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn
            variant="primary"
            disabled={!plan || busy}
            title={!plan ? (error ?? "Select compatible objects first") : "Apply this conversion (one undo step)"}
            onClick={apply}
          >
            Apply
          </Btn>
        </>
      }
    >
      {!sel.length && (
        <p className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--accent-text)]" style={{ marginTop: "0"}}>
          Select one or more unlocked shapes first to preview and run a conversion.
        </p>
      )}
      <div className="grid grid-cols-[300px_minmax(0,1fr)] gap-4 max-[760px]:grid-cols-1">
        <div className="grid grid-cols-3 content-start gap-[var(--sp-1-5)]">
          {CONVERSIONS.map((c) => {
            const ok = applies(c.id, sel);
            return (
              <Btn
                key={c.id}
                variant={id === c.id ? "primary" : "secondary"}
                size="large"
                className={`h-auto flex-col gap-2 p-3${ok ? "" : " opacity-40"}`}
                aria-pressed={id === c.id}
                title={ok ? c.title : `${c.title}\nDoesn't apply to current selection — ${NEEDS[c.id]}`}
                onClick={() => choose(c.id)}
              >
                <c.icon width={52} height={52} aria-hidden />
                <span>{c.label}</span>
              </Btn>
            );
          })}
        </div>
        <div className="min-w-0">
          <h3>{conv.menu.replace("…", "")}</h3>
          <p className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]">{conv.title}.</p>
          {error && sel.length > 0 && <p className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--accent-text)]">{error}</p>}
          {id === "fillToSatin" && (
            <>
              <p className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]">
                Select a fill shape together with open lines drawn right across it (rungs): each rung crosses the outline twice to set stitch direction, while
                the outline becomes the two outer edges (rails). Where more than two paths meet, the satin stops.
              </p>
              <Row label="Start / end at rung" title="Leave out the rounded tips before the first rung and after the last rung (requires at least two rungs)">
                <Toggle on={o.fillToSatin.skipEndSection} onChange={(v) => set("fillToSatin", { skipEndSection: v })} />
              </Row>
              <Row label="Underlay" title="Foundation stitches sewn first beneath the satin to steady the fabric and stop it showing through">
                <Seg
                  value={o.fillToSatin.underlay}
                  options={UNDERLAYS.map(([k, label, , title]) => [k, label, title] as const)}
                  onChange={(underlay) => set("fillToSatin", { underlay })}
                />
              </Row>
              <Row label="Pull compensation" title="Stitches the satin columns slightly wider to counter thread tension pulling the fabric inwards">
                <Num
                  value={o.fillToSatin.pullComp ?? defaultSatin().pullComp}
                  unit="mm"
                  step={0.05}
                  min={-10}
                  max={10}
                  onChange={(v) => set("fillToSatin", { pullComp: v })}
                />
              </Row>
              <Row label="Keep" title="Choose what stays in the design alongside the new satin columns">
                <Seg
                  value={o.fillToSatin.keep}
                  options={
                    [
                      ["unused", "Unconverted parts", "Keep any parts of the fill that no rung crosses as a fill"],
                      ["none", "Nothing", "Remove both the original fills and the rung lines"],
                      ["fills", "Fills", "Keep the original fills and remove the rung lines"],
                      ["all", "All", "Keep both the original fills and the rung lines"],
                    ] as const
                  }
                  onChange={(k) => set("fillToSatin", { keep: k })}
                />
              </Row>
            </>
          )}
          {id === "fillToStroke" && (
            <>
              <Row label="Stitch as" title="Stitch the traced centre line as a running stitch or as a satin column matching the shape's width">
                <Seg
                  value={o.fillToStroke.output}
                  options={
                    [
                      ["running", "Running stitch", "Single running stitch down the middle of the shape"],
                      ["satin", "Satin", "Satin column whose width matches the original shape"],
                    ] as const
                  }
                  onChange={(v) => set("fillToStroke", { output: v })}
                />
              </Row>
              <Row
                label="Dead ends under"
                title="Trim short stray side-branches (spurs) shorter than this — setting it near the shape's stroke width cleans up corner spikes"
              >
                <Slider min={0} max={30} step={0.5} unit="mm" value={o.fillToStroke.deadEnd} onChange={(v) => set("fillToStroke", { deadEnd: v })} />
              </Row>
              <Row label="Keep original" title="Keep the original fill shape (and any cut lines) in the design">
                <Toggle on={o.fillToStroke.keepOriginal} onChange={(v) => set("fillToStroke", { keepOriginal: v })} />
              </Row>
              {hasCutLines && (
                <Row label="Close gaps at cuts" title="Reconnect centre lines across the gap where a cut line split the shape">
                  <Toggle on={o.fillToStroke.closeGaps} onChange={(v) => set("fillToStroke", { closeGaps: v })} />
                </Row>
              )}
              <p className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]">
                {hasCutLines
                  ? "The selected lines cut the shape apart first — use them to split crossings or set where lines end."
                  : "Tip: select open lines with the shape to cut it apart first where lines should end or cross."}
              </p>
            </>
          )}
          {id === "satinToStroke" && (
            <Row label="Keep satin" title="Keep the satin column as well — the running stitch is sewn underneath it first">
              <Toggle on={o.satinToStroke.keepSatin} onChange={(v) => set("satinToStroke", { keepSatin: v })} />
            </Row>
          )}
          {id === "satinToRails" && (
            <>
              <p className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]">
                Keeps the satin's width and settings, placing cross-lines (rungs) away from sharp corners. Edit the two outer edges (rails) and rungs with the
                Node tool (A).
              </p>
              {hasLines && (
                <Row label="Width of lines" title="Satin column width for selected running-stitch lines (existing satins keep their own width)">
                  <Num value={o.satinToRails.width} unit="mm" step={0.1} min={0.3} max={20} onChange={(v) => set("satinToRails", { width: v })} />
                </Row>
              )}
            </>
          )}
          {id === "zigzagToSatin" && (
            <>
              <div className="mb-2 grid grid-cols-5 gap-1">
                {ZIGZAGS.map((z) => (
                  <Btn
                    key={z.id}
                    variant={o.zigzagToSatin.pattern === z.id ? "primary" : "secondary"}
                    size="large"
                    className="h-auto flex-col gap-2 p-3"
                    aria-pressed={o.zigzagToSatin.pattern === z.id}
                    title={z.title}
                    onClick={() => set("zigzagToSatin", { pattern: z.id })}
                  >
                    <svg viewBox="0 0 30 32">
                      <path d={polyline(z.pts)} style={{ fill: "none"}} />
                    </svg>
                    <span>{z.label}</span>
                  </Btn>
                ))}
              </div>
              <Row label="Smoothing" title="Fit smooth curves along the two outer edges (rails) — double a point when drawing to keep a sharp corner">
                <Toggle on={o.zigzagToSatin.smoothing} onChange={(v) => set("zigzagToSatin", { smoothing: v })} />
              </Row>
              <Row label="Rungs" title="Add cross-lines (rungs) so the stitch direction follows your drawn strokes">
                <Toggle on={o.zigzagToSatin.rungs} onChange={(v) => set("zigzagToSatin", { rungs: v })} />
              </Row>
              {o.zigzagToSatin.rungs && o.zigzagToSatin.pattern !== "zigzag" && (
                <Row label="Fewer rungs" title="Keep only every second cross-line (rung) for simpler editing">
                  <Toggle on={o.zigzagToSatin.reduceRungs} onChange={(v) => set("zigzagToSatin", { reduceRungs: v })} />
                </Row>
              )}
            </>
          )}
          {id === "patternSatin" && (
            <>
              <div className="mb-2 grid grid-cols-5 gap-1">
                {SATIN_PATTERNS.map((p) => (
                  <Btn
                    key={p.id}
                    variant={o.patternSatin.pattern === p.id ? "primary" : "secondary"}
                    size="large"
                    className="h-auto flex-col gap-2 p-3"
                    aria-pressed={o.patternSatin.pattern === p.id}
                    title={PATTERN_TITLES[p.id]}
                    onClick={() => set("patternSatin", { pattern: p.id as SatinPattern })}
                  >
                    <svg viewBox="0 0 32 32">
                      <path
                        d={outlineOf(
                          patternSatin(
                            { closed: false, nodes: [{ p: [1, 16] }, { p: [31, 16] }] },
                            { pattern: p.id, minWidth: 5, maxWidth: 12, length: 10, stretched: true, rungs: false },
                          ) ?? [],
                        )}
                      />
                    </svg>
                    <span>{p.label}</span>
                  </Btn>
                ))}
              </div>
              <Row label="Min width" title="Narrowest width of the patterned satin column">
                <Slider min={0.5} max={20} step={0.1} unit="mm" value={o.patternSatin.minWidth} onChange={(v) => set("patternSatin", { minWidth: v })} />
              </Row>
              {o.patternSatin.pattern !== "normal" && (
                <Row label="Max width" title="Widest width of the patterned satin column">
                  <Slider min={0.5} max={30} step={0.1} unit="mm" value={o.patternSatin.maxWidth} onChange={(v) => set("patternSatin", { maxWidth: v })} />
                </Row>
              )}
              <Row label="Repeat length" title="Length of one full pattern repeat along the line">
                <Slider min={1} max={60} step={0.5} unit="mm" value={o.patternSatin.length} onChange={(v) => set("patternSatin", { length: v })} />
              </Row>
              <Row
                label="Stretch to fit"
                title="Stretch repeats slightly to fill the entire line — turn off for exact repeats with any remainder left unstitched"
              >
                <Toggle on={o.patternSatin.stretched} onChange={(v) => set("patternSatin", { stretched: v })} />
              </Row>
              <Row label="Rungs" title="Place a cross-line (rung) in each repeat so stitch angles follow the pattern shape">
                <Toggle on={o.patternSatin.rungs} onChange={(v) => set("patternSatin", { rungs: v })} />
              </Row>
            </>
          )}
          {id === "breakApart" && (
            <>
              <Row label="Method" title="Choose how overlapping paths are separated into shapes">
                <Seg
                  value={o.breakApart.method}
                  options={
                    [
                      ["simple", "Simple", "Treat every sub-path as its own shape; shapes inside others become holes"],
                      ["complex", "Complex", "Overlapping sub-paths cancel out where they cross"],
                    ] as const
                  }
                  onChange={(v) => set("breakApart", { method: v })}
                />
              </Row>
              <Row label="Remove smaller than" title="Drop tiny fragments and holes smaller than this area so they don't stitch as dense clumps">
                <Num value={o.breakApart.minArea} unit="mm²" step={0.5} min={0.05} max={100} onChange={(v) => set("breakApart", { minArea: v })} />
              </Row>
              <p className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]">A shape that is already one clean outline with holes is left as it is.</p>
            </>
          )}
          {id === "connectLines" && (
            <>
              <Row label="Join ends within" title="Line ends closer than this are snapped together at the point midway between them">
                <Num value={o.connectLines.join} unit="mm" step={0.1} min={0.01} max={5} digits={2} onChange={(v) => set("connectLines", { join: v })} />
              </Row>
              <Row label="Bridge gaps up to" title="Loose ends up to this far apart are joined by a short straight line of stitches — 0 never bridges a gap">
                <Num value={o.connectLines.bridge} unit="mm" step={0.5} min={0} max={50} digits={1} onChange={(v) => set("connectLines", { bridge: v })} />
              </Row>
              <Row
                label="Straight through"
                title="On: at crossings and branches, carry on along the straightest line so the stitching flows smoothly · Off: take any branch"
              >
                <Toggle on={o.connectLines.straight} onChange={(v) => set("connectLines", { straight: v })} />
              </Row>
              <Row label="Leave out doubled" title="Leave out pieces lying on top of another piece, so the same line isn't sewn twice">
                <Toggle on={o.connectLines.dropDoubled} onChange={(v) => set("connectLines", { dropDoubled: v })} />
              </Row>
              <p className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]">
                Lines of one colour and stitch are connected together. Each piece is sewn once: a network that branches needs a line per pair of loose ends.
              </p>
            </>
          )}
          {id === "dedupe" && (
            <>
              <Row label="Distance" title="Remove anchor points sitting closer than this to an earlier point — avoids stacked needle penetrations">
                <Num value={o.dedupe.distance} unit="mm" step={0.01} min={0} max={10} digits={3} onChange={(v) => set("dedupe", { distance: v })} />
              </Row>
              <Row
                label="Look back"
                title="How many earlier points along the path to check for duplicates (1 checks only immediate neighbours; higher catches loops that double back)"
              >
                <Num value={o.dedupe.window} step={1} min={1} max={5000} digits={0} onChange={(v) => set("dedupe", { window: Math.round(v) })} />
              </Row>
            </>
          )}
        </div>
      </div>
    </Dialog>
  );
}

/** Context bar: the conversions that apply to the selection. */
export function ConvertMenuButton({ objects }: { objects: DesignObject[] }) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const items = CONVERSIONS.filter((c) => applies(c.id, objects));
  useDismiss(!!at, () => setAt(null), ["[data-convert-menu]", "[data-convert-btn]"]);
  if (!items.length) return null;
  return (
    <>
      <Btn
        data-convert-btn
        variant="subtle"
        size="small"
        title="Convert the selection — fill ↔ satin, centre lines, editable rails, patterned satins or repair"
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const h = Math.min(items.length * 34 + 16, window.innerHeight - 8);
          const p = placeNear(r, 236, { height: h, margin: 4 });
          setAt(at ? null : { x: p.left, y: p.top });
        }}
      >
        <ArrowRightLeft width={13} height={13} /> Convert <ChevronDown width={11} height={11} />
      </Btn>
      {at && (
        <div data-convert-menu className="fixed z-[var(--z-menu)] min-w-[calc(var(--sp-unit)*59.5)] max-h-[calc(100vh-8px)] overflow-y-auto overscroll-contain rounded-[var(--r-lg)] border border-[var(--border)] bg-[var(--overlay)] p-[var(--sp-1-5)] text-[var(--overlay-foreground)] shadow-[var(--shadow-lg)]" style={{ left: at.x, top: at.y}}>
          {items.map((c) => (
            <Btn
              key={c.id}
              role="menuitem"
              variant="transparent"
              size="small"
              className="h-auto w-full justify-start gap-2 px-2 py-1.5"
              title={c.title}
              onClick={() => {
                setAt(null);
                openConvert(c.id);
              }}
            >
              <span className="inline-flex w-[calc(var(--sp-unit)*3.75)] shrink-0 justify-center" />
              {c.menu}
            </Btn>
          ))}
        </div>
      )}
    </>
  );
}
