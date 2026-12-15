// Fabric and thread of the design: the fabric preset with what its makers
// recommend underneath and on top, the thread weight, and the hoop's shape.

import { ArrowUturnCcwLeft as Undo2, Circle, ScalesBalanced as Ruler, Square, TriangleExclamation as TriangleAlert } from "@gravity-ui/icons";
import { calibratedDefaults, calibrationFor } from "../lib/calibration";
import {
  applyPresetToObjects,
  applyPullComp,
  FABRIC_PULL,
  PRESET_SETS,
  presetSetOf,
  presetSummary,
  presetUpdates,
  pullDefaults,
  pullUpdates,
  startingPull,
  type PresetSet,
} from "../lib/fabricPresets";
import { useMemo, useState } from "react";
import { Fabric, Knockdown } from "../icons/stitch";
import { defaultDesignOptions } from "../lib/geometry";
import { FABRICS, fabricInfo, fieldShape, fieldShapeRadius, THREAD_WEIGHTS, threadWeightInfo } from "../lib/materials";
import { PILE } from "../lib/underlay";
import { useStore } from "../store";
import type { ThreadWeight } from "../types";
import { Btn, Num, Row, Seg, SelectBox } from "./ui";

/** Square corners, curved corners or round ends of the design's hoop. */
export function HoopShapeRow() {
  const hoop = useStore((s) => s.doc.hoop);
  const commit = useStore((s) => s.commit);
  const kind = fieldShape(hoop);
  const round = Math.abs(hoop.width - hoop.height) < 0.01;
  // the field is a round rectangle: its corners are what the stitches stay inside
  const set = (radius: number) => commit((d) => ({ ...d, hoop: { ...d.hoop, radius, shape: undefined, name: "Custom" } }));
  return (
    <Row label="Corners" className="!grid-cols-[minmax(0,1fr)] !gap-1.5" title="The field's shape — a real frame's field is a rectangle with curved corners">
      <Seg
        value={kind}
        options={[
          [
            "square",
            <>
              <Square width={12} height={12} /> Square
            </>,
            "Square corners — stitches can fill the full width × height",
          ],
          ["rounded", "Rounded", "Rounded square — the corners of the field curve in, the way a frame's field reads"],
          [
            "oval",
            <>
              <Circle width={12} height={12} /> {round ? "Round" : "Oval"}
            </>,
            `Round ends (${round ? "round" : "oval"} field) — stitches stay inside the rounded field`,
          ],
        ]}
        onChange={(v) => (v === "square" ? set(0) : set(fieldShapeRadius(v, hoop.width, hoop.height)))}
      />
    </Row>
  );
}

/** Fabric preset, thread weight and the stabiliser / needle advice for both. */
export function MaterialSection() {
  const doc = useStore((s) => s.doc);
  const commit = useStore((s) => s.commit);
  const fabric = fabricInfo(doc.fabric);
  // re-read when the dialog closes (the calibration lives on the device, not in the design)
  useStore((s) => s.dialog);
  const calibrated = calibrationFor(doc.fabric);
  const weight = threadWeightInfo(doc.options?.threadWeight);
  const setWeight = (w: ThreadWeight) => commit((d) => ({ ...d, options: { ...(d.options ?? defaultDesignOptions()), threadWeight: w } }));
  const preset = presetSetOf(doc);
  const cal = calibratedDefaults(doc.fabric);
  const pulls = pullDefaults(doc, cal);
  const pull = pulls.satin;
  const fillPull = pulls.fill;
  const pullStart = startingPull(doc);
  const fabricSide = FABRIC_PULL[doc.fabric];
  const ownPull = typeof doc.options?.fabricPullComp === "number";
  // what Reset goes back to: the calibration's value, else the fabric's (or preset's)
  const resetPullTo = cal.satin?.pullComp ?? pullStart.satin;
  const pendingPull = pullUpdates(doc, cal).length;
  // after a change of preset or fabric: offer the new values to the objects already in the design
  const [offered, setOffered] = useState(false);
  const setPreset = (v: PresetSet | "none") => {
    commit((d) => {
      const { presetSet: _p, fabricPullComp: _c, ...rest } = d.options ?? defaultDesignOptions();
      void _p;
      void _c;
      return applyPullComp({ ...d, options: v === "none" ? rest : { ...rest, presetSet: v } }, calibratedDefaults(d.fabric));
    });
    setOffered(true);
  };
  // the design's own pull compensation: saved with it, put on its satins, appliqués and fills at once
  const setPull = (v: number) =>
    commit((d) => applyPullComp({ ...d, options: { ...(d.options ?? defaultDesignOptions()), fabricPullComp: v } }, calibratedDefaults(d.fabric)));
  const resetPull = () =>
    commit((d) => {
      if (!d.options || !("fabricPullComp" in d.options)) return d;
      const { fabricPullComp: _p, ...rest } = d.options;
      return applyPullComp({ ...d, options: rest }, calibratedDefaults(d.fabric));
    });
  const applyPull = () => {
    const s = useStore.getState();
    const n = pullUpdates(s.doc, calibratedDefaults(s.doc.fabric)).length;
    s.commit((d) => applyPullComp(d, calibratedDefaults(d.fabric)));
    s.toast(
      `Pull compensation set on ${satinsAndFills(n)}: ${pull.toFixed(2)} mm across satins and appliqués, ${fillPull.toFixed(2)} mm each side of fills`,
      "success",
    );
  };
  return (
    <>
      <Row label="Fabric" title="Sets stitch density, underlay and the starting pull compensation for the whole design">
        <div className="flex w-full min-w-0 items-center gap-1">
          <SelectBox
            value={doc.fabric}
            onChange={(e) => {
              useStore.getState().setFabric(e.target.value as never);
              if (preset) setOffered(true);
            }}
          >
            {FABRICS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </SelectBox>
          <Btn
            variant={calibrated ? "primary" : "transparent"}
            size="small"
            iconOnly
            className="size-7 min-w-7 shrink-0 p-0"
            aria-label="Calibrate fabric"
            title={
              calibrated
                ? `Calibrated on this device (${calibrated.date}) — new objects start from your measurements. Click to measure again.`
                : "Calibrate this fabric — sew a swatch and measure it so new objects start with the right pull compensation"
            }
            onClick={() => useStore.getState().setDialog("calibrate")}
          >
            <Ruler width={13} height={13} />
          </Btn>
        </div>
      </Row>
      <Row
        label="Pull comp."
        title={`Extra width sewn into satins, appliqué covers and fills so the thread's pull doesn't make them narrower than drawn. ${fabric.label}'s starting value is ${fabricSide.toFixed(2)} mm on each side (${(fabricSide * 2).toFixed(2)} mm across a satin; a fill gets ${fabricSide.toFixed(2)} mm each side).${preset ? ` The ${preset === "yes" ? "Yes" : "NOVAstitch"} preset uses its own pull compensation, shown above.` : ""} A fabric calibration is the starting point until you set this. Saved with the design`}
      >
        <div className="flex w-full flex-col items-stretch gap-1">
          <div className="flex w-full min-w-0 items-center gap-1">
            <Num value={pull} step={0.05} min={0} max={2} unit="mm" onChange={setPull} />
            {ownPull && (
              <Btn
                variant="transparent"
                size="small"
                iconOnly
                className="size-7 min-w-7 shrink-0 p-0"
                aria-label="Use the fabric's pull compensation"
                title={`Back to the starting value (${resetPullTo.toFixed(2)} mm)`}
                onClick={resetPull}
              >
                <Undo2 width={13} height={13} />
              </Btn>
            )}
          </div>
          {pendingPull > 0 && (
            <Btn
              variant="subtle"
              size="small"
              title={`Puts ${pull.toFixed(2)} mm across satins and appliqués and ${fillPull.toFixed(2)} mm on each side of fills on the ${pendingPull} ${pendingPull === 1 ? "object" : "objects"} that differ; values set by hand stay (Undo restores them)`}
              onClick={applyPull}
            >
              Use for all
            </Btn>
          )}
        </div>
      </Row>
      <Row
        label="Preset"
        title="Starting values for new satins, appliqués and fills on this fabric; the pull compensation above follows the fabric unless you set the design's own value"
      >
        <div className="flex w-full min-w-0 items-center gap-1">
          <SelectBox value={preset ?? "none"} onChange={(e) => setPreset(e.target.value as PresetSet | "none")}>
            {PRESET_SETS.map((p) => (
              <option key={p.id} value={p.id} title={p.hint}>
                {p.label}
              </option>
            ))}
          </SelectBox>
        </div>
      </Row>
      {offered && <PresetSuggestion onDone={() => setOffered(false)} />}
      <Row
        label="Thread"
        className="row-seg"
        title="Top thread weight — higher number = finer thread (40 wt is standard). Finer thread stitches denser; heavier thread stitches wider"
      >
        <Seg
          full
          value={weight.weight}
          options={THREAD_WEIGHTS.map((t) => [t.weight, t.weight, `${t.label} — ${t.spacing.toFixed(2)} mm satin spacing, needle ${t.needle}`] as const)}
          onChange={(v) => setWeight(v as ThreadWeight)}
        />
      </Row>
      <p className="mx-0 my-1 text-[length:var(--fs-sm)] leading-normal text-[var(--muted)]" style={{ margin: "var(--sp-0-5) 0 var(--sp-1)" }}>
        Higher number = finer thread · 40 wt is standard
      </p>
      <div className="my-1 mb-1.5 flex flex-col gap-2 rounded-[var(--r-md)] border border-[var(--border)] bg-[var(--bg-2)] px-2.5 py-2 text-[length:var(--fs-sm)]">
        <p className="m-0 flex items-center gap-1.5 text-[var(--muted)]">
          <Fabric width={12} height={12} /> {fabric.effect}
          {preset && ` · ${presetSummary(preset, doc.fabric)}`}
          {!preset && ` · ${pull.toFixed(2)} mm pull compensation`}
          {calibrated && !ownPull && " · calibrated pull compensation for new objects"}
          {weight.weight !== 40 && ` · spacing ×${(weight.spacing / 0.4).toFixed(2)} for ${weight.weight} wt`}
        </p>
        <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-2.5 gap-y-1 [&_dt]:whitespace-nowrap [&_dt]:text-[var(--muted)] [&_dd]:m-0 [&_dd]:leading-[var(--lh-ui)]">
          <dt title="Stabiliser hooped beneath the fabric to stop puckering and shifting">Backing</dt>
          <dd title="Stabiliser hooped beneath the fabric to stop puckering and shifting">{fabric.backing}</dd>
          <dt title="Water-soluble film laid on top of textured or pile fabric to keep stitches from sinking in">Topping</dt>
          <dd title="Water-soluble film laid on top of textured or pile fabric to keep stitches from sinking in">{fabric.topping}</dd>
          <dt title="Recommended embroidery needle point and size for this fabric and thread weight">Needle</dt>
          <dd title="Recommended embroidery needle point and size for this fabric and thread weight">
            {fabric.needle}
            {weight.weight !== 40 && (
              <span className="text-[var(--muted)]">
                {" "}
                · {weight.weight} wt thread: {weight.needle}
              </span>
            )}
          </dd>
          <dt title="Smallest readable lettering for this thread weight, measured by capital-letter height">Smallest text</dt>
          <dd title="Measured by capital-letter height — smaller letters close up or lose detail with this thread thickness">
            {weight.minText} mm capital height
            {doc.fabric === "cap" && weight.weight === 40 && <span className="text-[var(--muted)]"> · 6.4 mm on caps</span>}
          </dd>
        </dl>
        {fabric.confidence !== "agreed" && (
          <p
            className={`m-0 flex items-start gap-1.5 rounded-[var(--r-md)] px-2 py-1.5 leading-[var(--lh-ui)] text-[var(--text)] [&>svg]:mt-0.5 [&>svg]:flex-none ${fabric.confidence === "inferred" ? "bg-[var(--bg-3)] [&>svg]:text-[var(--muted)]" : "bg-[color-mix(in_srgb,var(--warning)_10%,transparent)] [&>svg]:text-[var(--warning-text)]"}`}
          >
            <TriangleAlert width={12} height={12} /> {fabric.note}
          </p>
        )}
      </div>
      {PILE.includes(doc.fabric) && <KnockdownSuggestion />}
    </>
  );
}

const satinsAndFills = (n: number) => `${n} ${n === 1 ? "satin, appliqué or fill" : "satins, appliqués and fills"}`;
const handValues = (n: number) => `${n} ${n === 1 ? "value" : "values"} you set by hand`;

/**
 * The satins and fills already in the design, given the preset's values (one
 * undo step). The values set by hand stay unless asked; when only those
 * differ, nothing is offered (their dots in the stitch settings show them).
 */
function PresetSuggestion({ onDone }: { onDone: () => void }) {
  const doc = useStore((s) => s.doc);
  const { changes, kept } = useMemo(() => presetUpdates(doc, calibratedDefaults(doc.fabric)), [doc]);
  const n = changes.size;
  if (!n) return null;
  const apply = (resetHandEdits: boolean) => {
    const s = useStore.getState();
    const cal = calibratedDefaults(s.doc.fabric);
    const updated = presetUpdates(s.doc, cal, { resetHandEdits }).changes.size;
    s.commit((d) => applyPresetToObjects(d, cal, { resetHandEdits }));
    s.toast(`Updated ${satinsAndFills(updated)} to the new values${kept && !resetHandEdits ? ` · kept ${handValues(kept)}` : ""}`, "success");
    onDone();
  };
  return (
    <div className="my-2 mb-1 flex flex-wrap items-center gap-x-2 gap-y-1.5 rounded-[var(--r-md)] bg-[color-mix(in_srgb,var(--accent)_8%,transparent)] px-2.5 py-2 text-[length:var(--fs-sm)] [&>span]:flex-[1_1_160px] [&_svg]:text-[var(--accent-text)]">
      <span>
        New objects start from these values. {satinsAndFills(n)} in this design {n === 1 ? "has" : "have"} others
        {kept ? ` — ${handValues(kept)} stay as they are.` : "."}
      </span>
      <Btn variant="primary" size="small" title={kept ? `Keeps the ${handValues(kept)}` : undefined} onClick={() => apply(false)}>
        {kept ? "Update, keep mine" : "Update them"}
      </Btn>
      {kept > 0 && (
        <Btn variant="subtle" size="small" title={`Also puts the new values on the ${handValues(kept)} (Undo restores them)`} onClick={() => apply(true)}>
          Update mine too
        </Btn>
      )}
    </div>
  );
}

/** Pile fabrics: offer the knockdown that keeps the embroidery on top of the loops. */
function KnockdownSuggestion() {
  const on = useStore((s) => !!s.doc.options?.knockdown);
  const fabricColor = useStore((s) => s.fabricColor);
  const commit = useStore((s) => s.commit);
  const turnOn = () =>
    commit((d) => ({ ...d, options: { ...(d.options ?? defaultDesignOptions()), knockdown: true, knockdownColor: d.options?.knockdownColor || fabricColor } }));
  return (
    <div
      className={`my-2 mb-1 flex flex-wrap items-center gap-x-2 gap-y-1.5 rounded-[var(--r-md)] px-2.5 py-2 text-[length:var(--fs-sm)] [&>span]:flex-[1_1_160px] ${on ? "bg-[color-mix(in_srgb,var(--success)_9%,transparent)] [&_svg]:text-[var(--success-text)]" : "bg-[color-mix(in_srgb,var(--accent)_8%,transparent)] [&_svg]:text-[var(--accent-text)]"}`}
    >
      <Knockdown width={12} height={12} />
      {on ? (
        <span>Knockdown is on — a light net flattens the pile first. Adjust in Design ▸ Stitch processing.</span>
      ) : (
        <>
          <span>Pile fabric — a light knockdown net sewn first keeps stitches from sinking into the loops.</span>
          <Btn
            variant="primary"
            size="small"
            title={"Stitches a light knockdown net first in the canvas fabric colour\nAdjust settings in Design ▸ Stitch processing"}
            onClick={turnOn}
          >
            Add knockdown
          </Btn>
        </>
      )}
    </div>
  );
}
