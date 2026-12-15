// Test swatches: copy the selected object into a grid with one stitch setting
// stepped from copy to copy, each copy named after its value — sew once, pick
// the best.

import { useMemo, useState } from "react";
import { objectBoundsCached, transformObject, translateMat, uid } from "../lib/geometry";
import { useStore } from "../store";
import type { DesignObject } from "../types";
import { Dialog, Num, Row, Btn, SelectBox } from "./ui";

/**
 * Numeric stitch settings worth stepping, by stitch type. `scale`: shown
 * (and stepped) as the stored value times this (fractions as %).
 */
interface Param {
  key: string;
  label: string;
  step: number;
  unit: string;
  scale?: number;
  min?: number;
  desc: string;
}
const PARAMS: Record<string, Param[]> = {
  running: [
    {
      key: "length",
      label: "Stitch length",
      step: 0.5,
      unit: "mm",
      min: 0.5,
      desc: "Length of each running stitch — shorter hugs tight curves cleanly, longer sews faster with a softer look.",
    },
    {
      key: "beanRepeats",
      label: "Bean repeats",
      step: 2,
      unit: "",
      min: 0,
      desc: "Extra back-and-forth passes per step for bold lines (0 = single line, 2 = triple stitch, 4 = heavy five-pass line).",
    },
  ],
  satin: [
    {
      key: "spacing",
      label: "Spacing (density)",
      step: 0.05,
      unit: "mm",
      min: 0.1,
      desc: "Distance between zigzag rows — smaller is denser and covers more fabric, larger is lighter and softer.",
    },
    {
      key: "pullComp",
      label: "Pull compensation",
      step: 0.1,
      unit: "mm",
      min: -2,
      desc: "Stitches the column slightly wider to counter thread tension pulling the fabric inwards.",
    },
    {
      key: "width",
      label: "Width",
      step: 0.5,
      unit: "mm",
      min: 0.5,
      desc: "Width of the satin column in millimetres — over ~7 mm stitches may snag unless split.",
    },
    {
      key: "shortStitchInset",
      label: "Short stitch",
      step: 10,
      unit: "%",
      scale: 100,
      min: 0,
      desc: "How far alternating stitches pull back on tight inside curves to avoid bunching (0% = off, 50% = half width).",
    },
  ],
  fill: [
    {
      key: "rowSpacing",
      label: "Row spacing (density)",
      step: 0.05,
      unit: "mm",
      min: 0.1,
      desc: "Distance between fill rows — smaller is denser and covers more fabric, larger is lighter with fewer stitches.",
    },
    {
      key: "pullComp",
      label: "Pull compensation",
      step: 0.1,
      unit: "mm",
      min: -2,
      desc: "Stitches the shape slightly wider to counter thread tension pulling the fabric inwards.",
    },
    {
      key: "angle",
      label: "Angle",
      step: 15,
      unit: "°",
      min: -180,
      desc: "Direction of the stitch rows in degrees — changes how light catches the thread sheen and how the fabric pulls.",
    },
    {
      key: "maxStitchLength",
      label: "Stitch length",
      step: 0.5,
      unit: "mm",
      min: 0.5,
      desc: "Maximum length of individual fill stitches — shorter is tighter and flatter, longer adds sheen.",
    },
    {
      key: "underlaySpacing",
      label: "Underlay spacing",
      step: 0.25,
      unit: "mm",
      min: 0.2,
      desc: "Spacing between foundation underlay rows sewn first — smaller adds stability on stretchy or textured fabric.",
    },
  ],
};

const fmtVal = (v: number, unit: string) => (!unit ? `${v}` : unit === "°" || unit === "%" ? `${v}${unit}` : `${v} ${unit}`);

export function TestSwatchesDialog({ onClose }: { onClose: () => void }) {
  const doc = useStore((s) => s.doc);
  const selection = useStore((s) => s.selection);
  const o = doc.objects.find((x) => selection.includes(x.id));
  // the width only shapes a satin drawn as one centre line (or several, each
  // its own column); two rails set it themselves
  const singleLine =
    !!o && o.stitch.type === "satin" && (o.paths.filter((sp) => sp.nodes.length >= 2).length === 1 || !!(o.stitch as { multi?: boolean }).multi);
  const params = o ? (PARAMS[o.stitch.type] ?? []).filter((x) => x.key !== "width" || singleLine) : [];
  const [key, setKey] = useState(params[0]?.key ?? "");
  const p = params.find((x) => x.key === key) ?? params[0];
  const scale = p?.scale ?? 1;
  const cur = o && p ? +(Number((o.stitch as unknown as Record<string, unknown>)[p.key] ?? 0) * scale).toFixed(4) : 0;
  const [start, setStart] = useState<number | null>(null);
  const [inc, setInc] = useState<number | null>(null);
  const [cols, setCols] = useState(3);
  const [rows, setRows] = useState(2);
  const [gap, setGap] = useState(5);
  const from = start ?? cur;
  const step = inc ?? p?.step ?? 0.1;
  const values = useMemo(
    () =>
      Array.from({ length: cols * rows }, (_, i) => {
        const raw = +(from + i * step).toFixed(4);
        return p?.min != null ? Math.max(p.min, raw) : raw;
      }),
    [from, step, cols, rows, p?.min],
  );
  const bounds = o ? objectBoundsCached(o) : null;
  const gridW = bounds ? cols * bounds.w + Math.max(0, cols - 1) * gap : 0;
  const gridH = bounds ? rows * bounds.h + Math.max(0, rows - 1) * gap : 0;
  const tooBig = bounds ? gridW > doc.hoop.width + 0.05 || gridH > doc.hoop.height + 0.05 : false;
  const make = () => {
    if (!o || !p || !bounds) return;
    const copies: DesignObject[] = values.map((v, i) => {
      const dx = (i % cols) * (bounds.w + gap);
      const dy = Math.floor(i / cols) * (bounds.h + gap);
      const moved = transformObject(o, translateMat(dx, dy));
      return {
        ...moved,
        id: uid(),
        name: `${o.name} · ${p.label.toLowerCase()} ${fmtVal(v, p.unit)}`,
        stitch: { ...o.stitch, [p.key]: +(v / scale).toFixed(6) } as DesignObject["stitch"],
      };
    });
    const s = useStore.getState();
    // the swatches take the original's place in the sewing order
    s.commit((d) => ({ ...d, objects: d.objects.flatMap((x) => (x.id === o.id ? copies : [x])) }));
    s.select(copies.map((c) => c.id));
    s.toast(`${copies.length} swatches: ${p.label.toLowerCase()} ${values[0]}–${fmtVal(values[values.length - 1], p.unit)}`, "success");
    onClose();
  };
  const makeTitle = !o
    ? "Select a running stitch, satin or fill object on the canvas first"
    : !p
      ? `Objects with ${o.stitch.type} stitches don't support test swatches — select a running stitch, satin or fill`
      : `Replaces “${o.name}” with ${cols * rows} test swatches (Undo restores the original)`;
  return (
    <Dialog
      title="Test swatches"
      onClose={onClose}
      footer={
        <>
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn variant="primary" disabled={!o || !p} title={makeTitle} onClick={make}>
            Make {cols * rows} swatch{cols * rows === 1 ? "" : "es"}
          </Btn>
        </>
      }
    >
      {!o ? (
        <p className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">
          Select a running stitch, satin or fill object on the canvas to build a grid of test swatches.
        </p>
      ) : !p ? (
        <p className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">
          “{o.name}” uses {o.stitch.type} stitches, which don't support automatic test swatches. Select a running stitch, satin or fill object instead.
        </p>
      ) : (
        <>
          <p className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">
            Copies “{o.name}” into a grid, stepping one setting from copy to copy and naming each swatch after its value — sew once and keep the best. Replaces
            the selected object (Undo restores it).
          </p>
          <Row label="Setting" title="Which stitch parameter to step across the test swatches">
            <SelectBox value={p.key} onChange={(e) => (setKey(e.target.value), setStart(null), setInc(null))}>
              {params.map((x) => (
                <option key={x.key} value={x.key}>
                  {x.label}
                </option>
              ))}
            </SelectBox>
          </Row>
          <p
            className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]"
            style={{ margin: "var(--sp-0-5) 0 var(--sp-1)" }}
          >
            {p.desc}
          </p>
          <Row label="From · Step" title="Starting value for the first swatch and the step added for each following swatch">
            <span className="flex min-w-0 flex-nowrap items-center gap-x-[var(--sp-1-5)]">
              <span className="whitespace-nowrap text-[length:var(--fs-sm)] tabular-nums text-[var(--muted)]">From</span>
              <div className="w-[calc(var(--sp-unit)*20)]" title={`Starting ${p.label.toLowerCase()} for the first swatch`}>
                <Num label="From" value={from} step={p.step} min={p.min} unit={p.unit} onChange={setStart} />
              </div>
              <span className="whitespace-nowrap text-[length:var(--fs-sm)] tabular-nums text-[var(--muted)]">Step</span>
              <div
                className="w-[calc(var(--sp-unit)*20)]"
                title={`Amount added to ${p.label.toLowerCase()} between swatches (use a negative step to count down)`}
              >
                <Num label="Step" value={step} step={p.step / 2} unit={p.unit} onChange={setInc} />
              </div>
            </span>
          </Row>
          <Row label="Columns × Rows" title="Number of swatches across (columns) and down (rows)">
            <span className="flex min-w-0 flex-nowrap items-center gap-x-[var(--sp-1-5)]">
              <div className="w-[calc(var(--sp-unit)*14)]" title="Number of swatches across (columns)">
                <Num label="Columns" value={cols} step={1} min={1} max={10} digits={0} onChange={(v) => setCols(Math.max(1, Math.round(v)))} />
              </div>
              <span className="whitespace-nowrap text-[length:var(--fs-sm)] tabular-nums text-[var(--muted)]">×</span>
              <div className="w-[calc(var(--sp-unit)*14)]" title="Number of swatches down (rows)">
                <Num label="Rows" value={rows} step={1} min={1} max={10} digits={0} onChange={(v) => setRows(Math.max(1, Math.round(v)))} />
              </div>
            </span>
          </Row>
          <Row label="Gap" title="Empty space left between neighbouring swatches in millimetres">
            <div className="w-[calc(var(--sp-unit)*20)]">
              <Num label="Gap" value={gap} step={1} min={0} max={50} unit="mm" onChange={setGap} />
            </div>
          </Row>
          <p className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">
            Values: {values.slice(0, 8).join(", ")}
            {values.length > 8 ? "…" : ""}
            {p.unit && (p.unit === "°" || p.unit === "%" ? p.unit : ` ${p.unit}`)}
          </p>
          {bounds && (
            <p
              className={`px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] ${tooBig ? "text-[var(--warning-text)]" : "text-[var(--muted)]"}`}
            >
              Grid size: {gridW.toFixed(1)} × {gridH.toFixed(1)} mm
              {tooBig
                ? ` — exceeds the ${doc.hoop.width.toFixed(0)} × ${doc.hoop.height.toFixed(0)} mm hoop. Reduce columns, rows or gap, or pick a larger hoop.`
                : ` (fits inside the ${doc.hoop.width.toFixed(0)} × ${doc.hoop.height.toFixed(0)} mm hoop).`}
            </p>
          )}
        </>
      )}
    </Dialog>
  );
}
