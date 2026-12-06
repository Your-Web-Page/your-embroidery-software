// Export dialog building blocks: frame out on stops, repeats (grid of copies),
// picture options (PNG realistic / simple) with a live preview, and the file list of a ZIP.

import { FileArchive, Image as ImageIcon } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { engine } from "../engine/client";
import { isPicture, targetFileName, type PictureSettings } from "../lib/exportFiles";
import { defaultDesignOptions } from "../lib/geometry";
import { pictureSize, renderPicture } from "../lib/planImage";
import { useStore } from "../store";
import type { ExportOptions, PlanData } from "../types";
import { Num } from "./ui";
import { AnchorGrid } from "./AnchorGrid";
import "../output.css";

/** Where the frame moves before every stop so the user can place appliqué fabric or foam. */
export function StopPositionChoice({ stops }: { stops: number }) {
  const at = useStore((s) => s.doc.options?.stopPosition);
  const hoop = useStore((s) => s.doc.hoop);
  const commit = useStore((s) => s.commit);
  const set = (p: [number, number] | undefined) => commit((d) => ({ ...d, options: { ...(d.options ?? defaultDesignOptions()), stopPosition: p } }));
  // the nine places in the hoop the frame may be sent to
  const hoopBox = useMemo(() => ({ x: 0, y: 0, w: hoop.width, h: hoop.height }), [hoop.width, hoop.height]);
  return (
    <>
      <h4 title="The end point: before every stop, move the hoop so this spot of the hoop is under the needle (your machine's laser) — then place appliqué fabric or foam — and return to stitch">
        End point — frame out on stops
      </h4>
      <div className="seg seg-full">
        <button className={!at ? "on" : ""} onClick={() => set(undefined)} title="Keep the hoop in place when a stop happens">
          Stay
        </button>
        <button
          className={at ? "on" : ""}
          onClick={() => set(at ?? [+(hoop.width / 2).toFixed(1), 0])}
          title="Move the needle to this hoop coordinate before every stop — top centre by default, bringing the hoop towards you"
        >
          Move to point
        </button>
      </div>
      <div className="xp-origin-row">
        <AnchorGrid value={at} box={hoopBox} onPick={set} label="Stop position in the hoop" />
        {at && (
          <div className="xp-origin">
            <label className="ctx-field" title="Horizontal stop position in hoop coordinates (mm from left edge)">
              X <Num value={at[0]} unit="mm" step={1} onChange={(v) => set([v, at[1]])} />
            </label>
            <label className="ctx-field" title="Vertical stop position in hoop coordinates (mm from top edge)">
              Y <Num value={at[1]} unit="mm" step={1} onChange={(v) => set([at[0], v])} />
            </label>
          </div>
        )}
      </div>
      {at && (
        <p className="hint">
          {stops
            ? `${stops} stop${stops === 1 ? "" : "s"}: the needle moves to ${at[0].toFixed(0)}, ${at[1].toFixed(0)} mm (hoop coordinates) before each.`
            : "The design has no stops yet (Stop after, appliqué) — nothing changes."}
        </p>
      )}
      {!at && <p className="hint">Click a place in the hoop to move the frame there before every stop (top centre by default brings the hoop towards you).</p>}
    </>
  );
}

/** Repeat the design in a grid inside one stitch file. */
export function RepeatOptions({ opts, set, width, height }: { opts: ExportOptions; set: (o: ExportOptions) => void; width: number; height: number }) {
  const xr = opts.xRepeats ?? 1;
  const yr = opts.yRepeats ?? 1;
  const on = xr > 1 || yr > 1;
  const overlaps = (Math.abs(opts.xSpacing ?? 100) < width && xr > 1) || (Math.abs(opts.ySpacing ?? 100) < height && yr > 1);
  return (
    <>
      <h4 title="Repeat the design side by side and below each other in one stitch file — ideal for sewing multiple patches or labels in one hooping">
        Repeats
      </h4>
      <div className="xp-repeat">
        <label className="ctx-field" title="Number of copies across (columns)">
          ↔ <Num value={xr} step={1} min={1} max={20} digits={0} onChange={(v) => set({ ...opts, xRepeats: Math.round(v) })} />
        </label>
        <label className="ctx-field" title="Horizontal pitch: distance from one copy to the next, left edge to left edge">
          Step <Num value={opts.xSpacing ?? 100} unit="mm" step={1} min={-1000} max={1000} onChange={(v) => set({ ...opts, xSpacing: v })} />
        </label>
        <label className="ctx-field" title="Number of copies down (rows)">
          ↕ <Num value={yr} step={1} min={1} max={20} digits={0} onChange={(v) => set({ ...opts, yRepeats: Math.round(v) })} />
        </label>
        <label className="ctx-field" title="Vertical pitch: distance from one copy to the next, top edge to top edge">
          Step <Num value={opts.ySpacing ?? 100} unit="mm" step={1} min={-1000} max={1000} onChange={(v) => set({ ...opts, ySpacing: v })} />
        </label>
      </div>
      <p className="hint">
        {on ? (
          <>
            {xr * yr} copies · each colour sews all copies before the next colour
            {" · "}
            <button className="link" onClick={() => set({ ...opts, xRepeats: 1, yRepeats: 1 })}>
              Reset
            </button>
          </>
        ) : (
          "1 × 1: exports the design once."
        )}
      </p>
      {overlaps && <p className="hint warn">Copies overlap — increase the step distance above the design size.</p>}
    </>
  );
}

/** PNG picture options (DPI, simple line width) and background. */
export function PictureOptionsPanel({ kinds, pics, set }: { kinds: string[]; pics: PictureSettings; set: (p: PictureSettings) => void }) {
  const realistic = kinds.includes("png_realistic");
  const simple = kinds.includes("png_simple");
  const dpis: [number, string][] = [
    [150, "150"],
    [300, "300"],
    [600, "600"],
  ];
  const dpiRow = (value: number, put: (v: number) => void, label: string) => (
    <label
      className="xp-dpi"
      title="Resolution in pixels per inch (100–2000 dpi) — 300 dpi prints sharp at actual size; 150 dpi is plenty for screens and email"
    >
      <span>{label}</span>
      <div className="seg">
        {dpis.map(([v, l]) => (
          <button key={v} className={value === v ? "on" : ""} onClick={() => put(v)}>
            {l}
          </button>
        ))}
      </div>
      <Num value={value} unit="dpi" step={50} min={100} max={2000} digits={0} onChange={put} />
    </label>
  );
  return (
    <>
      <h4>Picture</h4>
      {realistic && dpiRow(pics.dpiRealistic, (v) => set({ ...pics, dpiRealistic: v }), simple ? "Realistic" : "Resolution")}
      {simple && dpiRow(pics.dpiSimple, (v) => set({ ...pics, dpiSimple: v }), realistic ? "Simple" : "Resolution")}
      {simple && (
        <label className="xp-dpi" title="Thickness of the stitch lines in the simple picture (default 0.3 mm)">
          <span>Line width</span>
          <Num value={pics.lineWidth} unit="mm" step={0.05} min={0.01} max={5} onChange={(v) => set({ ...pics, lineWidth: v })} />
        </label>
      )}
      <div className="seg seg-full" title="Background behind the stitches">
        {(
          [
            ["transparent", "Transparent", "No background — easy to place over mock-ups or product photos"],
            ["white", "White", "Solid white background"],
            ["fabric", "Fabric", "Uses the current fabric colour from Realistic view"],
          ] as const
        ).map(([v, l, t]) => (
          <button key={v} className={pics.background === v ? "on" : ""} title={t} onClick={() => set({ ...pics, background: v })}>
            {l}
          </button>
        ))}
      </div>
    </>
  );
}

/** A live preview of the picture and its size in pixels. */
export function PicturePreview({ kind, pics, opts }: { kind: string; pics: PictureSettings; opts: ExportOptions }) {
  const doc = useStore((s) => s.doc);
  const fabricColor = useStore((s) => s.fabricColor);
  const ref = useRef<HTMLDivElement>(null);
  const [plan, setPlan] = useState<PlanData | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let live = true;
    setLoading(true);
    const t = setTimeout(() => {
      engine
        .exportPlan(doc, opts)
        .then((p) => {
          if (!live) return;
          setPlan(p);
          setLoading(false);
        })
        .catch(() => {
          if (!live) return;
          setPlan(null);
          setLoading(false);
        });
    }, 150);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [doc, opts]);
  const realistic = kind === "png_realistic";
  const dpi = realistic ? pics.dpiRealistic : pics.dpiSimple;
  const size = useMemo(() => (plan ? pictureSize(plan, { dpi }) : null), [plan, dpi]);
  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    if (!plan || !size) {
      box.replaceChildren();
      return;
    }
    // the preview at about the box size, line width to scale
    const f = Math.min(1, 560 / Math.max(size.w, size.h));
    const c = renderPicture(plan, {
      kind: realistic ? "realistic" : "simple",
      dpi: dpi * f,
      lineWidth: pics.lineWidth,
      background: pics.background,
      fabricColor,
      threadWeight: doc.options?.threadWeight,
    });
    c.className = "xp-pic-canvas";
    box.replaceChildren(c);
  }, [plan, kind, dpi, pics.lineWidth, pics.background, fabricColor, doc.options?.threadWeight, realistic, size]);
  return (
    <div className="xp-pic">
      <div className={`xp-pic-box ${pics.background === "transparent" ? "checker" : ""}`} ref={ref} />
      <p className="hint">
        <ImageIcon size={12} />{" "}
        {loading
          ? "Rendering preview…"
          : size
            ? `${size.w.toLocaleString()} × ${size.h.toLocaleString()} px at ${dpi} dpi`
            : "Nothing to preview — the design has no stitches yet."}
        {size && Math.max(size.w, size.h) > 16000 && " — scaled down to 16,000 px"}
      </p>
    </div>
  );
}

/** What the ZIP will hold. */
export function ZipFileList({ targets, name, onRemove }: { targets: string[]; name: string; onRemove: (t: string) => void }) {
  return (
    <div className="xp-zip">
      <div className="exp-colours-head">
        <b>
          <FileArchive size={14} /> {name}.zip
        </b>
        <span className="stat">
          {targets.length
            ? `${targets.length} file${targets.length === 1 ? "" : "s"} — pick formats on the left`
            : "No files yet — pick the formats to include on the left"}
        </span>
      </div>
      <div className="xp-zip-list">
        {targets.map((t) => (
          <div key={t} className="xp-zip-file">
            <span>{targetFileName(t, name, true)}</span>
            <span className="stat">
              {isPicture(t) ? "picture" : t === "threadlist" ? "thread list" : t === "svg" ? "Ink/Stitch SVG" : t === "yes" ? "project" : "stitch file"}
            </span>
            <button className="mini" title="Remove from ZIP" aria-label={`Remove ${targetFileName(t, name, true)} from ZIP`} onClick={() => onRemove(t)}>
              ×
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
