// Calibrate a fabric: sew a swatch without pull compensation, measure it, and
// save what new objects on that fabric start from (lib/calibration).

import { applyPresetToObjects, presetUpdates, startingPull } from "../lib/fabricPresets";
import { ArrowLeft, ArrowRight, Check, Download, Ruler, RotateCcw, TriangleAlert } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { DesignView } from "../canvas/DesignView";
import { engine } from "../engine/client";
import { Fabric as FabricIcon, StitchFill, StitchSatin } from "../icons/stitch";
import {
  BAR_L,
  BAR_W,
  DISC,
  LAYOUT,
  PIECES,
  calibrate,
  calibrationFor,
  fieldKey,
  parseMm,
  saveCalibration,
  swatchDocument,
  type Direction,
  type Measurements,
  type PieceId,
} from "../lib/calibration";
import { dstFileName, EXPORT_FORMAT, EXPORT_FORMAT_LABEL } from "../lib/exportPolicy";
import { FABRICS, fabricInfo } from "../lib/materials";
import { saveFile } from "../lib/platform";
import { useStore } from "../store";
import type { Fabric, PlanData } from "../types";
import { CheckBox, Dialog, Btn, SelectBox, TextInput } from "./ui";

type Step = 0 | 1 | 2;
const STEPS = ["Sew the swatch", "Measure it", "Save"];
const mm = (v: number, sign = false) => `${sign && v > 0 ? "+" : ""}${v.toFixed(2).replace(/\.?0+$/, "") || "0"} mm`;

export function CalibrateDialog({ onClose }: { onClose: () => void }) {
  const doc = useStore((s) => s.doc);
  const fabricColor = useStore((s) => s.fabricColor);
  const [fabric, setFabric] = useState<Fabric>(doc.fabric);
  // what new objects currently start from on this fabric, before a calibration
  const standard = startingPull({ fabric, options: doc.options });
  const saved = calibrationFor(fabric);
  const [step, setStep] = useState<Step>(0);
  const [raw, setRaw] = useState<Record<string, string>>({});
  const [focus, setFocus] = useState<{ id: PieceId; dir: Direction } | null>(null);
  const [applyHere, setApplyHere] = useState(false);
  const [, bump] = useState(0);

  // a fabric's saved measurements come back when it is picked again
  useEffect(() => {
    const m = calibrationFor(fabric)?.measured ?? {};
    setRaw(Object.fromEntries(Object.entries(m).map(([k, v]) => [k, String(v)])));
  }, [fabric]);

  const swatch = useMemo(() => swatchDocument(fabric, doc.machine, doc.options?.threadWeight), [fabric, doc.machine, doc.options?.threadWeight]);
  const [plan, setPlan] = useState<PlanData | null>(null);
  useEffect(() => {
    let live = true;
    engine
      .planDetached(swatch)
      .then((p) => live && setPlan(p))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [swatch]);

  const download = async () => {
    try {
      const bytes = await engine.exportDst(swatch);
      const path = await saveFile(dstFileName(`calibration-${fabric}`), bytes, [{ name: EXPORT_FORMAT.toUpperCase(), extensions: [EXPORT_FORMAT] }]);
      if (path !== null) useStore.getState().toast(`Saved the ${fabricInfo(fabric).label.toLowerCase()} swatch`, "success");
    } catch (e) {
      useStore.getState().toast(`The swatch couldn't be saved: ${(e as Error).message}`, "error");
    }
  };

  const measured: Measurements = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(raw)
          .map(([k, v]) => [k, parseMm(v)])
          .filter(([, v]) => v != null),
      ),
    [raw],
  );
  const result = useMemo(() => calibrate(measured), [measured]);
  const filled = Object.keys(measured).length;
  const info = fabricInfo(fabric);
  // the measured values on the design's objects as a preset puts them there: a preset's
  // fill overlap stays with the expand on top, values set by hand and locked objects stay
  const measuredValues = {
    satin: result.satin ? { pullComp: result.satin.pullComp, pushComp: result.satin.pushComp } : undefined,
    fill: result.fill ? { pullComp: result.fill.pullComp, expand: result.fill.expand } : undefined,
  };
  const { changes, kept } = fabric === doc.fabric ? presetUpdates(doc, measuredValues, { calibrationOnly: true }) : { changes: new Map(), kept: 0 };
  const affected = changes.size;
  const save = () => {
    const s = useStore.getState();
    saveCalibration({ fabric, date: new Date().toISOString().slice(0, 10), measured, ...measuredValues });
    if (applyHere && affected) s.commit((d) => applyPresetToObjects(d, measuredValues, { calibrationOnly: true }));
    s.toast(`${info.label} calibrated${applyHere && affected ? ` · ${affected} object${affected === 1 ? "" : "s"} updated` : ""}`, "success");
    onClose();
  };
  const reset = () => {
    saveCalibration({ fabric, clear: true });
    setRaw({});
    bump((n) => n + 1);
    useStore.getState().toast(`${info.label} calibration forgotten: new objects start from the standard numbers again`);
  };

  // a measurement far off (a typo like 250 for 25) would save extreme settings
  const canSave = !!(result.satin || result.fill) && !result.odd.length;
  return (
    <Dialog
      title="Calibrate a fabric"
      wide
      onClose={onClose}
      footer={
        <>
          {saved && (
            <Btn
              variant="subtle"
              onClick={reset}
              title={`Forget the ${info.label.toLowerCase()} calibration: new objects start from the standard numbers again`}
            >
              <RotateCcw size={13} /> Standard numbers
            </Btn>
          )}
          <div className="spacer" />
          {step > 0 && (
            <Btn onClick={() => setStep((step - 1) as Step)}>
              <ArrowLeft size={13} /> Back
            </Btn>
          )}
          {step < 2 ? (
            <Btn variant="primary" onClick={() => setStep((step + 1) as Step)}>
              {step === 0 ? "I've sewn it" : "See the result"} <ArrowRight size={13} />
            </Btn>
          ) : (
            <Btn
              variant="primary"
              disabled={!canSave}
              onClick={save}
              title={
                canSave
                  ? undefined
                  : result.odd.length
                    ? "A measurement is far from what was drawn: check it for a typo first"
                    : "Enter at least one disc or one bar, both along and across, to save"
              }
            >
              <Check size={13} /> Save for {info.label}
            </Btn>
          )}
        </>
      }
    >
      <div className="cal-top">
        <p className="cal-intro">
          How much stitches pull depends on the fabric, the backing, the hooping and the machine together. Sew one swatch, measure it, and new objects on this
          fabric start from your numbers.
        </p>
        <label className="cal-fabric">
          <FabricIcon size={13} />
          <SelectBox value={fabric} onChange={(e) => setFabric(e.target.value as Fabric)}>
            {FABRICS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
                {calibrationFor(f.id) ? " ✓" : ""}
              </option>
            ))}
          </SelectBox>
          <span className={`cal-state ${saved ? "on" : ""}`}>{saved ? `Calibrated ${new Date(saved.date).toLocaleDateString()}` : "Standard numbers"}</span>
        </label>
      </div>

      <ol className="cal-steps" role="tablist">
        {STEPS.map((t, i) => (
          <li key={t}>
            <button role="tab" aria-selected={step === i} className={`${step === i ? "on" : ""} ${i < step ? "done" : ""}`} onClick={() => setStep(i as Step)}>
              <span className="cal-dot">{i < step ? <Check size={11} /> : i + 1}</span>
              {t}
            </button>
          </li>
        ))}
      </ol>

      {step === 0 && (
        <div className="cal-grid">
          <div className="cal-preview">
            <DesignView doc={swatch} plan={plan} mode="realistic" fabricColor={fabricColor} pad={14} />
            <span className="cal-size">100 × 100 mm</span>
          </div>
          <div className="cal-side">
            <p className="cal-lead">
              Four pieces with {info.label.toLowerCase()}'s settings and no pull compensation of their own, so the fabric shows what it does.
            </p>
            <ul className="cal-check">
              <li>
                <b>Backing</b> the one you always use · suggested: {info.backing.toLowerCase()}
              </li>
              <li>
                <b>Topping</b> {info.topping.toLowerCase()}
              </li>
              <li>
                <b>Needle</b> {info.needle}
              </li>
              <li>
                <b>Hooping</b> as you hoop real designs, the letters upright
              </li>
            </ul>
            <div className="cal-download">
              <span className="cal-format" title="Tajima — every machine">
                {EXPORT_FORMAT_LABEL}
              </span>
              <Btn variant="primary" onClick={download}>
                <Download size={13} /> Download swatch
              </Btn>
            </div>
            <p className="hint">
              Saved as a DST. It uses this design's thread weight and machine settings. Take it out of the hoop and let it rest a minute before you measure.
            </p>
          </div>
        </div>
      )}

      {step === 1 && (
        <div className="cal-grid">
          <SwatchDiagram focus={focus} measured={measured} />
          <div className="cal-side">
            <p className="cal-lead">
              <Ruler size={13} /> With a ruler or calipers, to a tenth of a millimetre. Measure the stitched area only, outside edge to outside edge.
            </p>
            <table className="cal-table">
              <thead>
                <tr>
                  <th />
                  <th title="The way the thread lies">Along the stitches</th>
                  <th title="At right angles to the thread">Across them</th>
                </tr>
              </thead>
              <tbody>
                {PIECES.map((p) => (
                  <tr key={p.id} className={focus?.id === p.id ? "on" : ""}>
                    <th>
                      <span className="cal-letter">{p.letter}</span>
                      <span className="cal-pname">
                        {p.kind === "fill" ? <StitchFill size={12} /> : <StitchSatin size={12} />} {p.name}
                      </span>
                    </th>
                    {(["along", "across"] as const).map((d) => {
                      const k = fieldKey(p.id, d);
                      const v = measured[k];
                      const drawn = p[d];
                      const diff = v != null ? v - drawn : null;
                      return (
                        <td key={d}>
                          <label className={`cal-field ${diff != null && Math.abs(diff) > Math.max(1.5, drawn * 0.15) ? "odd" : ""}`}>
                            <TextInput
                              inputMode="decimal"
                              placeholder={drawn.toFixed(1)}
                              value={raw[k] ?? ""}
                              aria-label={`${p.letter}, ${d} the stitches (drawn ${drawn} mm)`}
                              onFocus={() => setFocus({ id: p.id, dir: d })}
                              onBlur={() => setFocus(null)}
                              onChange={(e) => setRaw((r) => ({ ...r, [k]: e.target.value }))}
                            />
                            <span className="cal-unit">mm</span>
                          </label>
                          <span className={`cal-diff ${diff == null ? "" : diff < -0.04 ? "in" : diff > 0.04 ? "out" : "same"}`}>
                            {diff == null ? `drawn ${drawn}` : Math.abs(diff) < 0.05 ? "as drawn" : mm(+diff.toFixed(2), true)}
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="hint">
              A disc's stitches run along its rows; a bar's stitches cross it, so its width is measured along them. One disc and one bar are enough; both make
              it more reliable.
            </p>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="cal-result">
          {!(result.satin || result.fill) && (
            <p className="cal-empty">
              <Ruler size={14} /> Enter at least one disc or one bar, both along and across ({filled} of 8 so far).
            </p>
          )}
          <div className="cal-cards">
            <ResultCard
              icon={<StitchSatin size={15} />}
              title="Satin columns"
              empty={!result.satin}
              wasLabel={saved?.satin ? "before" : "standard"}
              rows={
                result.satin
                  ? [
                      {
                        label: "Pull compensation",
                        value: mm(result.satin.pullComp),
                        was: saved?.satin?.pullComp ?? standard.satin,
                        why: `Sewn ${mm(BAR_W - result.satin.shrink)} wide for ${BAR_W} drawn: the column is widened by that much in total.`,
                      },
                      {
                        label: "Ends pulled in",
                        value: mm(result.satin.pushComp),
                        was: saved?.satin?.pushComp ?? 0,
                        why: `Sewn ${mm(BAR_L + result.satin.grow)} long for ${BAR_L} drawn: each end starts that much further in.`,
                      },
                    ]
                  : []
              }
            />
            <ResultCard
              icon={<StitchFill size={15} />}
              title="Fills"
              empty={!result.fill}
              wasLabel={saved?.fill ? "before" : "standard"}
              rows={
                result.fill
                  ? [
                      {
                        label: "Pull compensation",
                        value: `${mm(result.fill.pullComp)} each side`,
                        was: saved?.fill?.pullComp ?? standard.fill,
                        why: `Sewn ${mm(DISC - result.fill.shrink)} along the rows for ${DISC} drawn: every row reaches that much further.`,
                      },
                      {
                        label: "Shape",
                        value: result.fill.expand
                          ? `${mm(Math.abs(result.fill.expand))} ${result.fill.expand < 0 ? "smaller" : "larger"} each side`
                          : "as drawn",
                        was: saved?.fill?.expand ?? 0,
                        why: `Sewn ${mm(DISC + result.fill.grow)} across the rows for ${DISC} drawn: the shape is ${result.fill.expand < 0 ? "stitched smaller" : result.fill.expand > 0 ? "stitched larger" : "stitched as drawn"} to make up for it.`,
                      },
                    ]
                  : []
              }
            />
          </div>
          {result.notes.map((n) => (
            <p key={n} className="cal-note">
              <TriangleAlert size={13} /> {n}
            </p>
          ))}
          {canSave && (
            <div className="cal-apply">
              <p>
                Saved for <b>{info.label}</b> on this device. New satins, appliqués and fills on {info.label.toLowerCase()} start from these numbers; an
                appliqué cover takes the satin's pull compensation. You can still change them per object.
              </p>
              {affected > 0 && (
                <label className="cal-toggle">
                  <CheckBox checked={applyHere} onChange={(_, d) => setApplyHere(!!d.checked)} />
                  Also update the {affected} {affected === 1 ? "object" : "objects"} in this design (undo with Ctrl+Z)
                  {kept > 0 && ` · ${kept} ${kept === 1 ? "value" : "values"} you set by hand stay as they are`}
                </label>
              )}
            </div>
          )}
        </div>
      )}
    </Dialog>
  );
}

function ResultCard({
  icon,
  title,
  rows,
  empty,
  wasLabel,
}: {
  icon: React.ReactNode;
  title: string;
  empty: boolean;
  wasLabel: string;
  rows: { label: string; value: string; was: number; why: string }[];
}) {
  return (
    <section className={`cal-card ${empty ? "empty" : ""}`}>
      <h4>
        {icon} {title}
      </h4>
      {empty ? (
        <p className="hint">Not measured: these keep their current numbers.</p>
      ) : (
        <dl>
          {rows.map((r) => (
            <div key={r.label} title={r.why}>
              <dt>{r.label}</dt>
              <dd>
                <b>{r.value}</b>
                <span className="cal-was">
                  {wasLabel} {mm(r.was)}
                </span>
              </dd>
              <p className="cal-why">{r.why}</p>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

/** The swatch as a diagram: the stitch direction in each piece, the one being measured highlighted with its dimension. */
function SwatchDiagram({ focus, measured }: { focus: { id: PieceId; dir: Direction } | null; measured: Measurements }) {
  const S = 100;
  return (
    <div className="cal-diagram">
      <svg viewBox={`-4 -4 ${S + 8} ${S + 8}`} role="img" aria-label="The swatch: discs A and B, bars C and D">
        <defs>
          <pattern id="cal-h" width="2" height="2" patternUnits="userSpaceOnUse">
            <path d="M0 1H2" />
          </pattern>
          <pattern id="cal-v" width="2" height="2" patternUnits="userSpaceOnUse">
            <path d="M1 0V2" />
          </pattern>
        </defs>
        <rect className="cal-hoop" x={0} y={0} width={S} height={S} rx={6} />
        {PIECES.map((p) => {
          const b = LAYOUT[p.id];
          const on = focus?.id === p.id;
          const done = measured[fieldKey(p.id, "along")] != null && measured[fieldKey(p.id, "across")] != null;
          const fill = `url(#cal-${p.stitches === "horizontal" ? "h" : "v"})`;
          const shape =
            p.kind === "fill" ? (
              <ellipse cx={b.x + b.w / 2} cy={b.y + b.h / 2} rx={b.w / 2} ry={b.h / 2} fill={fill} />
            ) : (
              <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={0.6} fill={fill} />
            );
          // the dimension: along = the way the stitches run
          const horizontal = (focus?.dir === "along") === (p.stitches === "horizontal");
          // vertical dimensions go on the side with room (left of the right-hand pieces)
          const left = b.x > 50;
          const dim = on
            ? horizontal
              ? { x1: b.x, y1: b.y + b.h + 4, x2: b.x + b.w, y2: b.y + b.h + 4 }
              : { x1: left ? b.x - 4 : b.x + b.w + 4, y1: b.y, x2: left ? b.x - 4 : b.x + b.w + 4, y2: b.y + b.h }
            : null;
          const tick = horizontal ? [0, -3] : [left ? 3 : -3, 0];
          return (
            <g key={p.id} className={`cal-piece ${on ? "on" : ""} ${done ? "done" : ""}`}>
              {shape}
              <text x={p.id === "c" ? b.x : p.id === "d" ? b.x - 10 : b.x - 6} y={p.id === "c" ? b.y - 6 : p.id === "d" ? b.y + 5 : b.y - 4}>
                {p.letter}
              </text>
              {dim && (
                <g className="cal-dim">
                  <line {...dim} />
                  <line x1={dim.x1} y1={dim.y1} x2={dim.x1 + tick[0]} y2={dim.y1 + tick[1]} />
                  <line x1={dim.x2} y1={dim.y2} x2={dim.x2 + tick[0]} y2={dim.y2 + tick[1]} />
                  <text
                    x={horizontal ? (dim.x1 + dim.x2) / 2 : dim.x1 + (left ? -1.5 : 1.5)}
                    y={horizontal ? dim.y1 + 5 : (dim.y1 + dim.y2) / 2 + 1.5}
                    textAnchor={horizontal ? "middle" : left ? "end" : "start"}
                  >
                    {horizontal ? b.w : b.h} mm
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </svg>
      <p className="cal-legend">Lines show which way the stitches run.</p>
    </div>
  );
}
