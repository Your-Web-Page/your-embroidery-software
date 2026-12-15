// Calibrate a fabric: sew a swatch without pull compensation, measure it, and
// save what new objects on that fabric start from (lib/calibration).

import { ArrowDownToLine as Download, ArrowLeft, ArrowRight, ArrowRotateLeft as RotateCcw, Check, ScalesBalanced as Ruler, TriangleExclamation as TriangleAlert } from "@gravity-ui/icons";
import { Alert, Card, Chip, InputGroup, Label, Table, Tabs } from "@heroui/react";
import { applyPresetToObjects, presetUpdates, startingPull } from "../lib/fabricPresets";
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
import { CheckBox, Dialog, Btn, SelectBox } from "./ui";

type Step = 0 | 1 | 2;
const STEPS = ["Sew the swatch", "Measure it", "Save"];
const mm = (v: number, sign = false) => `${sign && v > 0 ? "+" : ""}${v.toFixed(2).replace(/\.?0+$/, "") || "0"} mm`;

const HINT = "text-sm leading-relaxed text-muted";
const CAL_DIFF = "block pt-0.5 text-xs tabular-nums text-muted";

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
              <RotateCcw width={13} height={13} /> Standard numbers
            </Btn>
          )}
          <div className="flex-1" />
          {step > 0 && (
            <Btn onClick={() => setStep((step - 1) as Step)}>
              <ArrowLeft width={13} height={13} /> Back
            </Btn>
          )}
          {step < 2 ? (
            <Btn variant="primary" onClick={() => setStep((step + 1) as Step)}>
              {step === 0 ? "I've sewn it" : "See the result"} <ArrowRight width={13} height={13} />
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
              <Check width={13} height={13} /> Save for {info.label}
            </Btn>
          )}
        </>
      }
    >
      <div className="mb-3 flex items-start gap-4 max-[760px]:flex-col">
        <p className="m-0 flex-1 text-sm leading-relaxed text-muted">
          How much stitches pull depends on the fabric, the backing, the hooping and the machine together. Sew one swatch, measure it, and new objects on this
          fabric start from your numbers.
        </p>
        <div className="flex max-w-64 flex-none flex-wrap items-center justify-end gap-1.5 text-muted max-[760px]:max-w-none max-[760px]:justify-start">
          <FabricIcon width={13} height={13} />
          <div className="min-w-40">
            <SelectBox aria-label="Fabric" value={fabric} onChange={(e) => setFabric(e.target.value as Fabric)}>
              {FABRICS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                  {calibrationFor(f.id) ? " ✓" : ""}
                </option>
              ))}
            </SelectBox>
          </div>
          <span className={`w-full text-right text-xs max-[760px]:text-left ${saved ? "text-accent" : ""}`}>{saved ? `Calibrated ${new Date(saved.date).toLocaleDateString()}` : "Standard numbers"}</span>
        </div>
      </div>

      <Tabs
        selectedKey={String(step)}
        onSelectionChange={(k) => setStep(Number(k) as Step)}
        className="flex flex-col gap-3.5"
      >
        <Tabs.ListContainer>
          <Tabs.List aria-label="Calibration steps" className="w-full">
            {STEPS.map((t, i) => (
              <Tabs.Tab key={t} id={String(i)} className="flex-1 justify-start gap-2">
                <Tabs.Indicator />
                <span className={`inline-grid size-4.5 place-items-center rounded-full text-xs tabular-nums ${i < step ? "bg-accent text-accent-foreground" : step === i ? "bg-accent text-accent-foreground" : "bg-default text-foreground"}`}>
                  {i < step ? <Check width={11} height={11} /> : i + 1}
                </span>
                {t}
              </Tabs.Tab>
            ))}
          </Tabs.List>
        </Tabs.ListContainer>

        <Tabs.Panel id="0" className="p-0">
          <div className="grid grid-cols-[300px_minmax(0,1fr)] items-start gap-4 max-[760px]:flex max-[760px]:flex-col">
            <div className="relative aspect-square overflow-hidden rounded-lg border border-border bg-background-secondary">
              <div className="absolute inset-0">
                <DesignView doc={swatch} plan={plan} mode="realistic" fabricColor={fabricColor} pad={14} />
              </div>
              <Chip size="sm" className="absolute bottom-2 left-2.5 tabular-nums">100 × 100 mm</Chip>
            </div>
            <div className="flex min-w-0 flex-col gap-2.5">
              <p className="m-0 flex items-start gap-1.5 text-sm leading-relaxed">
                Four pieces with {info.label.toLowerCase()}'s settings and no pull compensation of their own, so the fabric shows what it does.
              </p>
              <ul className="m-0 grid list-none gap-1.5 rounded-md border border-border bg-surface-secondary px-3 py-2.5 text-sm text-muted [&_b]:inline-block [&_b]:min-w-16 [&_b]:font-semibold [&_b]:text-foreground">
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
              <div className="flex items-center gap-2">
                <Chip variant="secondary" data-tip="Tajima — every machine">
                  {EXPORT_FORMAT_LABEL}
                </Chip>
                <Btn variant="primary" onClick={download}>
                  <Download width={13} height={13} /> Download swatch
                </Btn>
              </div>
              <p className={HINT}>
                Saved as a DST. It uses this design's thread weight and machine settings. Take it out of the hoop and let it rest a minute before you measure.
              </p>
            </div>
          </div>
        </Tabs.Panel>

        <Tabs.Panel id="1" className="p-0">
          <div className="grid grid-cols-[300px_minmax(0,1fr)] items-start gap-4 max-[760px]:flex max-[760px]:flex-col">
            <SwatchDiagram focus={focus} measured={measured} />
            <div className="flex min-w-0 flex-col gap-2.5">
              <p className="m-0 flex items-start gap-1.5 text-sm leading-relaxed [&>svg]:mt-1 [&>svg]:shrink-0 [&>svg]:text-accent">
                <Ruler width={13} height={13} /> With a ruler or calipers, to a tenth of a millimetre. Measure the stitched area only, outside edge to outside edge.
              </p>
              <Table aria-label="Swatch measurements" variant="secondary">
                <Table.ScrollContainer>
                  <Table.Content>
                    <Table.Header>
                      <Table.Column isRowHeader>Piece</Table.Column>
                      <Table.Column>
                        <span data-tip="The way the thread lies">Along the stitches</span>
                      </Table.Column>
                      <Table.Column>
                        <span data-tip="At right angles to the thread">Across them</span>
                      </Table.Column>
                    </Table.Header>
                    <Table.Body>
                      {PIECES.map((p) => (
                        <Table.Row key={p.id}>
                          <Table.Cell className="align-top whitespace-nowrap">
                            <span className={`inline-flex items-center gap-1.5 font-medium ${focus?.id === p.id ? "text-accent" : ""}`}>
                              <span className={`inline-grid size-5 place-items-center rounded-sm text-xs font-bold leading-none ${focus?.id === p.id ? "bg-accent text-accent-foreground" : "bg-surface-secondary"}`}>{p.letter}</span>
                              {p.kind === "fill" ? <StitchFill width={12} height={12} /> : <StitchSatin width={12} height={12} />}
                              {p.name}
                            </span>
                          </Table.Cell>
                          {(["along", "across"] as const).map((d) => {
                            const k = fieldKey(p.id, d);
                            const v = measured[k];
                            const drawn = p[d];
                            const diff = v != null ? v - drawn : null;
                            return (
                              <Table.Cell key={d} className="align-top">
                                <InputGroup fullWidth>
                                  <InputGroup.Input
                                    inputMode="decimal"
                                    placeholder={drawn.toFixed(1)}
                                    value={raw[k] ?? ""}
                                    aria-label={`${p.letter}, ${d} the stitches (drawn ${drawn} mm)`}
                                    onFocus={() => setFocus({ id: p.id, dir: d })}
                                    onBlur={() => setFocus(null)}
                                    onChange={(e) => setRaw((r) => ({ ...r, [k]: e.target.value }))}
                                  />
                                  <InputGroup.Suffix className="text-xs text-muted">mm</InputGroup.Suffix>
                                </InputGroup>
                                <span className={`${CAL_DIFF} ${diff == null ? "" : diff < -0.04 ? "text-danger" : diff > 0.04 ? "text-accent" : "text-success"}`}>
                                  {diff == null ? `drawn ${drawn}` : Math.abs(diff) < 0.05 ? "as drawn" : mm(+diff.toFixed(2), true)}
                                </span>
                              </Table.Cell>
                            );
                          })}
                        </Table.Row>
                      ))}
                    </Table.Body>
                  </Table.Content>
                </Table.ScrollContainer>
              </Table>
              <p className={HINT}>
                A disc's stitches run along its rows; a bar's stitches cross it, so its width is measured along them. One disc and one bar are enough; both make
                it more reliable.
              </p>
            </div>
          </div>
        </Tabs.Panel>

        <Tabs.Panel id="2" className="p-0">
          <div className="flex flex-col gap-2.5">
            {!(result.satin || result.fill) && (
              <Alert status="default">
                <Alert.Indicator>
                  <Ruler width={14} height={14} />
                </Alert.Indicator>
                <Alert.Content>
                  <Alert.Description>
                    Enter at least one disc or one bar, both along and across ({filled} of 8 so far).
                  </Alert.Description>
                </Alert.Content>
              </Alert>
            )}
            <div className="grid grid-cols-2 gap-2.5 max-[760px]:flex max-[760px]:flex-col">
              <ResultCard
                icon={<StitchSatin width={15} height={15} />}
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
                icon={<StitchFill width={15} height={15} />}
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
              <Alert key={n} status="warning">
                <Alert.Indicator>
                  <TriangleAlert width={13} height={13} />
                </Alert.Indicator>
                <Alert.Content>
                  <Alert.Description>{n}</Alert.Description>
                </Alert.Content>
              </Alert>
            ))}
            {canSave && (
              <Alert status="accent">
                <Alert.Content className="gap-2">
                  <Alert.Description>
                    Saved for <b>{info.label}</b> on this device. New satins, appliqués and fills on {info.label.toLowerCase()} start from these numbers; an
                    appliqué cover takes the satin's pull compensation. You can still change them per object.
                  </Alert.Description>
                  {affected > 0 && (
                    <div className="flex items-center gap-2">
                      <CheckBox
                        checked={applyHere}
                        onChange={(_, d) => setApplyHere(!!d.checked)}
                        label={
                          <Label className="font-medium">
                            Also update the {affected} {affected === 1 ? "object" : "objects"} in this design (undo with Ctrl+Z)
                            {kept > 0 && ` · ${kept} ${kept === 1 ? "value" : "values"} you set by hand stay as they are`}
                          </Label>
                        }
                      />
                    </div>
                  )}
                </Alert.Content>
              </Alert>
            )}
          </div>
        </Tabs.Panel>
      </Tabs>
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
    <Card variant={empty ? "secondary" : "default"}>
      <Card.Header>
        <Card.Title className="flex items-center gap-2 text-sm [&>svg]:text-accent">
          {icon} {title}
        </Card.Title>
      </Card.Header>
      <Card.Content>
        {empty ? (
          <p className={HINT}>Not measured: these keep their current numbers.</p>
        ) : (
          <dl className="m-0 grid gap-2.5">
            {rows.map((r) => (
              <div key={r.label} data-tip={r.why}>
                <dt className="text-sm text-muted">{r.label}</dt>
                <dd className="mb-0 mt-0.5 flex items-baseline gap-2">
                  <b className="text-xl font-semibold tabular-nums">{r.value}</b>
                  <span className="text-xs text-muted">
                    {wasLabel} {mm(r.was)}
                  </span>
                </dd>
                <p className="mb-0 mt-0.5 text-sm leading-normal text-muted">{r.why}</p>
              </div>
            ))}
          </dl>
        )}
      </Card.Content>
    </Card>
  );
}

/** The swatch as a diagram: the stitch direction in each piece, the one being measured highlighted with its dimension. */
function SwatchDiagram({ focus, measured }: { focus: { id: PieceId; dir: Direction } | null; measured: Measurements }) {
  const S = 100;
  return (
    <div className="relative overflow-hidden rounded-[var(--r-lg)] border border-[var(--border)] bg-[var(--canvas)] pb-[26px]">
      <svg className="block aspect-square w-full" viewBox={`-4 -4 ${S + 8} ${S + 8}`} role="img" aria-label="The swatch: discs A and B, bars C and D">
        <defs>
          <pattern id="cal-h" width="2" height="2" patternUnits="userSpaceOnUse">
            <path d="M0 1H2" stroke="var(--muted)" strokeWidth={0.35} />
          </pattern>
          <pattern id="cal-v" width="2" height="2" patternUnits="userSpaceOnUse">
            <path d="M1 0V2" stroke="var(--muted)" strokeWidth={0.35} />
          </pattern>
        </defs>
        <rect x={0} y={0} width={S} height={S} rx={6} fill="var(--bg-3)" stroke="var(--hoop)" strokeWidth={0.5} strokeDasharray="2 1.4" />
        {PIECES.map((p) => {
          const b = LAYOUT[p.id];
          const on = focus?.id === p.id;
          const done = measured[fieldKey(p.id, "along")] != null && measured[fieldKey(p.id, "across")] != null;
          const fill = `url(#cal-${p.stitches === "horizontal" ? "h" : "v"})`;
          const stroke = on ? "var(--accent)" : done ? "var(--hoop)" : "var(--muted)";
          const strokeWidth = on ? 0.7 : 0.4;
          const shape =
            p.kind === "fill" ? (
              <ellipse cx={b.x + b.w / 2} cy={b.y + b.h / 2} rx={b.w / 2} ry={b.h / 2} fill={fill} stroke={stroke} strokeWidth={strokeWidth} />
            ) : (
              <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={0.6} fill={fill} stroke={stroke} strokeWidth={strokeWidth} />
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
            <g key={p.id} fill={on ? "var(--accent)" : "var(--muted)"} fontSize={5} fontWeight={700}>
              {shape}
              <text x={p.id === "c" ? b.x : p.id === "d" ? b.x - 10 : b.x - 6} y={p.id === "c" ? b.y - 6 : p.id === "d" ? b.y + 5 : b.y - 4}>
                {p.letter}
              </text>
              {dim && (
                <g>
                  <line {...dim} stroke="var(--accent)" strokeWidth={0.5} />
                  <line x1={dim.x1} y1={dim.y1} x2={dim.x1 + tick[0]} y2={dim.y1 + tick[1]} stroke="var(--accent)" strokeWidth={0.5} />
                  <line x1={dim.x2} y1={dim.y2} x2={dim.x2 + tick[0]} y2={dim.y2 + tick[1]} stroke="var(--accent)" strokeWidth={0.5} />
                  <text
                    x={horizontal ? (dim.x1 + dim.x2) / 2 : dim.x1 + (left ? -1.5 : 1.5)}
                    y={horizontal ? dim.y1 + 5 : (dim.y1 + dim.y2) / 2 + 1.5}
                    fontSize={3.6}
                    fontWeight={600}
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
      <p className="absolute inset-x-0 bottom-[var(--sp-1-5)] m-0 text-center text-[length:var(--fs-xs)] text-[var(--faint)]">Lines show which way the stitches run.</p>
    </div>
  );
}
