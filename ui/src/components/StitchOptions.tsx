// A single object's stitch options, by stitch type (split out of Dock.tsx).

import { Sparkles } from "@gravity-ui/icons";
import { autoFillHint, autoSatinHint } from "../lib/underlay";
import { GuideActions } from "./SatinGuides";
import { toCentreLine, toTwoSides } from "../lib/satinSides";
import { MulticolorSatin } from "./MulticolorSatin";
import { fabricInfo } from "../lib/materials";
import { Presets, StitchDefaults, StitchPreview, StylePicker } from "./StitchPanel";
import { MeanderPicker } from "./MeanderPicker";
import { GradientSection } from "./GradientPanel";
import { defaultGuide, normAngle, objectBounds, satinBandsPerOutline } from "../lib/geometry";
import { SATIN_SPACING, SATIN_WIDTH } from "../lib/stitchLimits";
import { useStore, type StitchPatch } from "../store";
import type { DesignObject, StitchParams } from "../types";
import { Num, PatternInput, Row, Section, Seg, Slider, Toggle, Btn, SelectBox, TextInput } from "./ui";
import { Satin3dSection } from "./Satin3dSection";
import { beansToPasses, formatPattern, parsePattern, passesToBeans } from "../lib/patterns";
import { defaultRippleGuide, isRipple } from "../lib/rippleGuide";
import { TartanSection } from "./TartanPanel";
import { CutworkSection } from "./CutworkPanel";
import { useEditTargets } from "./editTargets";
import { handMark, HandEditsLine, useHandEdits } from "./HandEdits";
import type { ReactNode } from "react";

/** What auto underlay does on the design's fabric. */
function AutoUnderlayHint({ kind }: { kind: "fill" | "satin" }) {
  const fabric = useStore((s) => s.doc.fabric);
  const knockdown = useStore((s) => !!s.doc.options?.knockdown);
  const label = fabricInfo(fabric).label;
  return (
    <p className="mb-1.5 mt-1 flex items-baseline gap-[var(--sp-1-5)] rounded-[var(--r-md)] bg-[color-mix(in_srgb,var(--accent)_7%,transparent)] px-2 py-2 text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)] [&>svg]:shrink-0 [&>svg]:translate-y-px [&>svg]:text-[var(--accent-text)]">
      <Sparkles width={11} height={11} /> <b>Auto on {label}:</b> {kind === "fill" ? autoFillHint(fabric, knockdown) : autoSatinHint(fabric, knockdown)}
    </p>
  );
}

/**
 * Contour / spiral direction, clockwise on screen (the engine's
 * `contourClockwise`, default true as in Ink/Stitch). Designs saved before
 * it stored `clockwise` with the opposite meaning (true = counter-clockwise);
 * the engine reads that flipped, and so does this.
 */
function contourClockwise(st: { contourClockwise?: boolean; clockwise?: boolean }): boolean {
  return st.contourClockwise ?? (st.clockwise === undefined ? true : !st.clockwise);
}

/** What every stitch type's options edit through: the object, the objects the edit goes to, and the setters. */
interface Edit {
  o: DesignObject;
  targets: string[];
  many: boolean;
  up: (p: StitchPatch) => void;
  live: (p: StitchPatch) => void;
  begin: () => void;
  sl: (key: string) => { onChange: (v: number) => void; onLive: (v: number) => void };
  /** The set-by-hand marker for a setting a fabric preset may set (null when it holds the preset's value). */
  mark: (key: string) => ReactNode;
}

export function StitchOptions({ o }: { o: DesignObject }) {
  const st = o.stitch;
  // one object, or every selected object of this stitch type (multi-selection)
  const targets = useEditTargets(o);
  const many = targets.length > 1;
  const up = (p: StitchPatch) => useStore.getState().updateStitch(targets, p);
  const live = (p: StitchPatch) => useStore.getState().updateStitch(targets, p, true);
  const begin = () => useStore.getState().checkpoint();
  // sliders: preview live while dragging, one undo step
  const sl = (key: string) => ({
    onChange: (v: number) => up({ [key]: v } as StitchPatch),
    onLive: (v: number) => {
      if (!(window as unknown as { __sl?: boolean }).__sl) {
        begin();
        (window as unknown as { __sl?: boolean }).__sl = true;
        setTimeout(() => ((window as unknown as { __sl?: boolean }).__sl = false), 400);
      }
      live({ [key]: v } as StitchPatch);
    },
  });
  // settings set by hand that a fabric preset keeps (updateStitch records them)
  const hand = useHandEdits([o]);
  const mark = (key: string) => handMark(hand, key, targets);
  const e: Edit = { o, targets, many, up, live, begin, sl, mark };
  return (
    <>
      <StylePicker o={o} />
      {st.type !== "none" && <StitchPreview o={o} />}
      <StitchDefaults o={o} />
      <HandEditsLine targets={targets} />
      {st.type === "fill" && st.gradient && !many && <GradientSection group={st.gradient.group} />}
      {st.type === "fill" && !st.gradient && <FillOptions e={e} st={st} />}
      {st.type === "satin" && <SatinOptions e={e} st={st} />}
      {st.type === "running" && st.zigzag && <ZigzagLineOptions e={e} st={st} />}
      {st.type === "running" && !st.zigzag && <RunningOptions e={e} st={st} />}
      {st.type === "applique" && <AppliqueOptions e={e} st={st} />}
      {st.type === "manual" && <ManualOptions e={e} st={st} />}
    </>
  );
}

/** A fill's options (not a gradient's: GradientSection has those). */
function FillOptions({ e, st }: { e: Edit; st: Extract<StitchParams, { type: "fill" }> }) {
  const { targets, up, sl, mark } = e;
  return (
    <>
      {st.method === "tatami" && (
        <Row label="Density" title="Quick row-spacing presets for standard tatami fill">
          <Presets
            items={[
              ["Light", 0.4, "0.40 mm rows — soft, flexible, fewer stitches"],
              ["Normal", 0.25, "0.25 mm rows — the standard"],
              ["Dense", 0.2, "0.20 mm rows — full coverage on dark or textured fabric"],
            ]}
            value={st.rowSpacing}
            onPick={(v) => up({ rowSpacing: v })}
          />
        </Row>
      )}
      {st.method === "meander" && (
        <>
          <Row label="Pattern" title="Lattice or repeating tile pattern that the meander stitch follows">
            <MeanderPicker
              pattern={st.meanderPattern}
              tile={st.meanderTile}
              onPick={(p) => up(p.tile ? { meanderTile: p.tile } : { meanderPattern: p.pattern, meanderTile: undefined })}
            />
          </Row>
          {st.meanderTile ? (
            <Row label="Scale" title="Size of the repeating tile — larger values are looser and use fewer stitches">
              {(() => {
                // 2.5 mm ≙ 100%
                const s = sl("meanderScale");
                return (
                  <Slider
                    min={25}
                    max={400}
                    step={5}
                    digits={0}
                    value={((st.meanderScale ?? 2.5) / 2.5) * 100}
                    unit="%"
                    onChange={(v) => s.onChange(v / 40)}
                    onLive={(v) => s.onLive(v / 40)}
                  />
                );
              })()}
            </Row>
          ) : (
            <Row label="Scale" title="Cell size of the meander pattern — larger values are looser and use fewer stitches">
              <Slider min={1} max={10} step={0.1} value={st.meanderScale ?? 2.5} unit="mm" {...sl("meanderScale")} />
            </Row>
          )}
          <Row label="Height" title="Stretch or squash the pattern vertically relative to its width">
            <Slider
              min={25}
              max={400}
              step={5}
              digits={0}
              unit="%"
              value={Math.round((st.meanderAspect ?? 1) * 100)}
              onChange={(v) => up({ meanderAspect: v / 100 })}
            />
          </Row>
          <Row label="Smoothness" title="Round off corners along the meander path: 0 = sharp corners, 1 = soft curves">
            <Slider min={0} max={1} step={0.05} value={st.smoothness ?? 0.5} {...sl("smoothness")} />
          </Row>
          <Row label="Zig-zag" title="Sew the meander path as a zig-zag line for a bold, textured fill">
            <span className="flex w-full min-w-0 flex-wrap items-center gap-[var(--sp-1-5)]">
              <Toggle on={(st.meanderZigzag ?? 0) > 0} onChange={(on) => up({ meanderZigzag: on ? 1.5 : 0 })} />
              {(st.meanderZigzag ?? 0) > 0 && (
                <>
                  <span className="min-w-16 flex-1" title="Zig-zag spacing along the path — smaller is denser">
                    <Num value={st.meanderZigzag ?? 1.5} step={0.1} min={0.2} max={6} unit="mm" onChange={(v) => up({ meanderZigzag: v })} />
                  </span>
                  <span className="min-w-16 flex-1" title="Zig-zag width across the path — wider gives a bolder line">
                    <Num value={st.meanderZigzagWidth ?? 3} step={0.25} min={0.3} max={10} unit="mm" onChange={(v) => up({ meanderZigzagWidth: v })} />
                  </span>
                </>
              )}
            </span>
          </Row>
          <Row
            label="Clip to shape"
            title="Keep every stitch strictly inside the shape — smoothing, the zig-zag and Expand can otherwise carry stitches over the edge"
          >
            <Toggle on={!!st.meanderClip} onChange={(v) => up({ meanderClip: v })} />
          </Row>
          <Row label="Variation" title="Generate a different random meander path inside the shape">
            <Btn size="small" title="Try another random meander layout" onClick={() => up({ seed: ((st.seed ?? 1) % 9973) + 1 })}>
              Shuffle
            </Btn>
          </Row>
        </>
      )}
      {st.method === "guided" && (
        <>
          <p className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]" style={{ margin: "var(--sp-0-5) 0 var(--sp-1-5)"}}>
            Rows follow the dashed guide line — drag its points and handles on the canvas.
          </p>
          <Row label="Rows" className="row-seg" title="How fill rows follow the guide line: shifted copies, even parallel curves, or wrapped around its ends">
            <Seg
              full
              value={st.guidedStrategy ?? "copy"}
              options={
                [
                  ["copy", "Copies", "Shift identical copies of the guide across the shape (rows bunch where it bends)"],
                  ["parallel", "Parallel", "Offset rows parallel to the guide at an even distance"],
                  ["buffer", "Around", "Wrap rows evenly around the guide and its ends"],
                ] as const
              }
              onChange={(v) => up({ guidedStrategy: v })}
            />
          </Row>
          <Row label="Guide" title="Reset the guide curve or use a custom line drawn on the canvas">
            <span className="flex w-full min-w-0 flex-wrap items-center gap-1.5">
              <Btn
                size="small"
                title="Reset the guide to an S-curve across the shape"
                onClick={() => {
                  // each object's guide across its own shape
                  const ids = new Set(targets);
                  useStore.getState().commit((d) => ({
                    ...d,
                    objects: d.objects.map((x) => {
                      const b = ids.has(x.id) && x.stitch.type === "fill" ? objectBounds(x) : null;
                      return b && x.stitch.type === "fill" ? { ...x, stitch: { ...x.stitch, guide: defaultGuide(b) } } : x;
                    }),
                  }));
                }}
              >
                Reset
              </Btn>
              <span className="min-w-0 flex-1 text-[length:var(--fs-sm)] leading-snug text-[var(--muted)]" title="Select this fill and an open line together, then choose Path ▸ Use line as fill guide">
                or draw a line, then Path ▸ Use line as fill guide
              </span>
            </span>
          </Row>
        </>
      )}
      {st.method !== "hilbert" && st.method !== "stipple" && st.method !== "guided" && st.method !== "circular" && (
        <Row label="Angle" title="Stitch direction in degrees — affects thread sheen and which way the fabric pulls">
          <Slider
            min={-90}
            max={90}
            step={1}
            value={st.angle}
            unit="°"
            digits={1}
            {...sl("angle")}
            // the drag previews the angle under the pointer; the undo step stores
            // the same direction inside -90…90 (so -90 is stored as +90)
            onChange={(v) => up({ angle: normAngle(v) })}
          />
        </Row>
      )}
      {st.method === "curved" && !st.gradient && (
        <Row label="Follow the shape" title="0%: straight rows at the fill angle · 100%: rows curve to follow the outline">
          <Slider min={0} max={100} step={5} digits={0} unit="%" value={Math.round((st.curve ?? 1) * 100)} onChange={(v) => up({ curve: v / 100 })} />
        </Row>
      )}
      {/* cross stitch: the cell sets both (see the cross section below) */}
      {st.method !== "cross" && (
        <>
          <Row
            label={st.method === "tatami" ? "Row spacing" : "Spacing"}
            title={
              st.method === "tatami"
                ? "Distance between neighbouring stitch rows — smaller values give denser coverage"
                : "Distance between neighbouring stitch passes — smaller values give denser coverage"
            }
            mark={mark("rowSpacing")}
          >
            <Slider
              min={0.15}
              max={st.method === "hilbert" || st.method === "stipple" ? 4 : 1.2}
              step={0.01}
              value={st.rowSpacing}
              unit="mm"
              {...sl("rowSpacing")}
            />
          </Row>
          <Row
            label="Max stitch"
            title="Maximum length of a single stitch before the needle drops again — keeps threads flat and snag-free"
            mark={mark("maxStitchLength")}
          >
            <Slider min={1} max={7} step={0.1} value={st.maxStitchLength} unit="mm" {...sl("maxStitchLength")} />
          </Row>
        </>
      )}
      {["tatami", "contour", "spiral", "guided", "circular"].includes(st.method) && !st.gradient && (
        <RandomLength value={st.randomLength ?? 0} onChange={(v) => up({ randomLength: v })} onShuffle={() => up({ seed: ((st.seed ?? 1) % 9973) + 1 })} />
      )}
      <Row label="Travel stitch" title="Length of the hidden running stitches that travel inside the shape between sections">
        <Num value={st.travelLength} step={0.5} min={1} max={6} unit="mm" onChange={(v) => up({ travelLength: v })} />
      </Row>
      {st.method === "tatami" && (
        <Row
          label="Underpath"
          title="Travel inside the shape between sections so travel stitches are hidden under rows sewn later (off: travel along the outline only)"
        >
          <Toggle on={st.underpath ?? true} onChange={(v) => up({ underpath: v })} />
        </Row>
      )}
      {st.method === "tatami" && !st.gradient && (
        <Row
          label="Gap rows"
          title="Extra rows sewn past the end of each section before travelling on, so no gap opens between sections on stretchy fabric (always an even number)"
        >
          <Num
            value={st.gapFillRows ?? 0}
            step={2}
            min={0}
            max={10}
            digits={0}
            unit="rows"
            onChange={(v) => up({ gapFillRows: Math.ceil(Math.round(v) / 2) * 2 })}
          />
        </Row>
      )}
      {st.method === "cross" && (
        <Row label="Cross order" title="Which diagonal sews first (the same on every cross) and how many thread passes make each cross">
          <span className="flex min-w-0 items-center gap-[var(--sp-1-5)]">
            <Seg
              value={!!st.crossFlip}
              options={
                [
                  [false, "\\ then /", "Top-left to bottom-right first"],
                  [true, "/ then \\", "Bottom-left to top-right first"],
                ] as const
              }
              onChange={(v) => up({ crossFlip: v })}
            />
            <span className="min-w-0 flex-1" title="Number of thread passes per cross (1×, 3× or 5×)">
              <Num
                value={st.crossThreads ?? 1}
                step={2}
                min={1}
                max={5}
                digits={0}
                unit="×"
                onChange={(v) => up({ crossThreads: Math.max(1, Math.round((v - 1) / 2) * 2 + 1) })}
              />
            </span>
          </span>
        </Row>
      )}
      {st.method === "tatami" && (
        <>
          <Row
            label="Sewing order"
            title={
              "The order the rows (and underlay) are sewn in\nOne way: top row down, pushing the fabric one way only · Centre out: middle to both sides · Ink/Stitch: least travel, ends where it started"
            }
          >
            <SelectBox
              aria-label="Sewing order"
              value={st.centerOut ? "centre" : st.tatamiRoute === "inkStitch" ? "inkStitch" : "oneWay"}
              onChange={(e) => {
                const v = e.target.value;
                up(v === "centre" ? { centerOut: true } : { centerOut: false, tatamiRoute: v as "oneWay" | "inkStitch" });
              }}
            >
              <option value="oneWay">One way</option>
              <option value="centre">Centre out</option>
              <option value="inkStitch">Ink/Stitch</option>
            </SelectBox>
          </Row>
          <Row
            label="Skip last"
            title="Leave out the last stitch of every row, since it sits right beside the first stitch of the next row — fewer stitches and less bulk at the edges"
          >
            <Toggle on={!!st.skipLast} onChange={(v) => up({ skipLast: v })} />
          </Row>
        </>
      )}
      {st.method === "spiral" && (
        <Row
          label="Double spiral"
          title="Spiral inwards on every other ring and back outwards on the rest, so the stitch-out ends right beside where it started"
        >
          <Toggle on={!!st.contourDouble} onChange={(v) => up({ contourDouble: v })} />
        </Row>
      )}
      {(st.method === "contour" || st.method === "spiral") && (
        <Row label="Clockwise" title="Which way each ring or spiral goes round the shape: clockwise (the default) or anticlockwise">
          <Toggle on={contourClockwise(st)} onChange={(v) => up({ contourClockwise: v, clockwise: undefined })} />
        </Row>
      )}
      {(st.method === "meander" || st.method === "circular" || st.method === "contour" || st.method === "spiral") && (
        <Row label="Repeats" title="How many times to sew the path, plus optional bean repeats (back-and-forth passes on every stitch for bolder lines)">
          <span className="flex min-w-0 items-center gap-[var(--sp-1-5)]">
            <span className="min-w-0 flex-1" title="Full passes along the path">
              <Num value={st.repeats ?? 1} step={1} min={1} max={5} digits={0} onChange={(v) => up({ repeats: Math.round(v) })} />
            </span>
            <span className="whitespace-nowrap text-[length:var(--fs-sm)] tabular-nums text-[var(--muted)]">bean</span>
            <span className="min-w-0 flex-1" title="Extra back-and-forth bean passes on each stitch (0 = single, 2 = triple stitch)">
              <Num value={st.beanRepeats ?? 0} step={2} min={0} max={6} digits={0} onChange={(v) => up({ beanRepeats: Math.round(v) })} />
            </span>
          </span>
        </Row>
      )}
      {st.method === "tatami" && !st.gradient && (
        <Row label="Carving" title="Line up needle penetrations into an embossed pattern across the fill">
          <span className="flex min-w-0 items-center gap-[var(--sp-1-5)]">
            <span className="min-w-0 flex-1">
              <SelectBox value={st.carve ?? "none"} onChange={(e) => up({ carve: e.target.value as NonNullable<typeof st.carve> })}>
                {(
                  [
                    ["none", "None"],
                    ["diamonds", "Diamonds"],
                    ["waves", "Waves"],
                    ["chevrons", "Chevrons"],
                    ["bricks", "Bricks"],
                    ["circles", "Circles"],
                  ] as const
                ).map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </SelectBox>
            </span>
            {(st.carve ?? "none") !== "none" && (
              <span className="min-w-0 flex-1" title="Size of one carved pattern repeat">
                <Num value={st.carveSize ?? 6} unit="mm" step={0.5} min={1} max={40} onChange={(v) => up({ carveSize: v })} />
              </span>
            )}
          </span>
        </Row>
      )}
      {st.method === "tartan" && st.tartan && <TartanSection t={st.tartan} />}
      {st.method === "cross" && (
        <>
          <Row label="Cell" title="Width (and default height) of one cross-stitch cell">
            <Slider min={1} max={8} step={0.1} unit="mm" value={st.crossSize ?? 2.5} onChange={(v) => up({ crossSize: v })} />
          </Row>
          <Row label="Cell height" title="Make cross cells taller or flatter than they are wide; Square makes the height match the cell width again">
            <span className="flex min-w-0 items-center gap-[var(--sp-1-5)]">
              <span className="min-w-0 flex-1" style={{ opacity: st.crossSizeY ? 1 : 0.55}}>
                <Num
                  value={st.crossSizeY || st.crossSize || 2.5}
                  step={0.1}
                  min={0.8}
                  max={12}
                  unit="mm"
                  onChange={(v) => up({ crossSizeY: Math.abs(v - (st.crossSize ?? 2.5)) < 1e-6 ? 0 : v })}
                />
              </span>
              {!!st.crossSizeY && (
                <Btn className="shrink-0" variant="subtle" size="small" title="Reset the cell height to match the cell width" onClick={() => up({ crossSizeY: 0 })}>
                  Square
                </Btn>
              )}
            </span>
          </Row>
          <Row
            label="Coverage"
            title="How much of a cell must fall inside the shape for it to be stitched — higher keeps crosses inside the edge, lower fills edges more fully"
          >
            <Slider
              min={10}
              max={100}
              step={5}
              digits={0}
              unit="%"
              value={Math.round((st.crossCoverage ?? 0.5) * 100)}
              onChange={(v) => up({ crossCoverage: v / 100 })}
            />
          </Row>
          <Row label="Stitches" className="row-seg" title="Style of cross stitch used in each cell">
            <Seg
              full
              value={st.crossKind ?? "cross"}
              options={
                [
                  ["cross", "×", "Standard cross: both diagonals"],
                  ["half", "/", "Half cross: one diagonal only"],
                  ["upright", "+", "Upright cross: horizontal and vertical"],
                  ["double", "✳", "Double cross: one diagonal, the upright cross, then the other diagonal on top"],
                  ["smyrna", "⁜", "Smyrna cross: the diagonal cross, then the upright cross on top"],
                ] as const
              }
              onChange={(k) => up({ crossKind: k })}
            />
          </Row>
          {st.crossKind === "upright" && (
            <Row label="Dense" title="Add a second grid of upright crosses shifted by half a cell for a closed, woven look">
              <Toggle on={!!st.crossDense} onChange={(v) => up({ crossDense: v })} />
            </Row>
          )}
          <Row label="Split longer" title="Split cross stitches longer than this so large cells stay flat and secure (0 = never split)">
            <Num value={st.crossMaxLength ?? 11} step={0.5} min={0} max={20} unit="mm" onChange={(v) => up({ crossMaxLength: v })} />
          </Row>
        </>
      )}
      {st.method === "tatami" && (
        <>
          <Row
            label="Staggers"
            title={
              st.rowOffsets?.length
                ? "Row offsets below set where each row begins — clear them to use staggers again"
                : "Shift needle drops across this many rows before repeating — prevents visible ridges across the fill"
            }
          >
            <Num value={st.staggers} step={1} min={1} max={12} digits={0} onChange={(v) => up({ staggers: Math.round(v) })} />
          </Row>
          <TatamiPattern st={st} up={up} />
          <Row label="Gradient end" title="Row spacing at the far end of the shape (0 = off) for a density gradient across the fill">
            <Num value={st.endRowSpacing} step={0.05} min={0} unit="mm" onChange={(v) => up({ endRowSpacing: v })} />
          </Row>
          {st.endRowSpacing > 0 && (
            <Row
              label="Even blend"
              title="Vary stitch density evenly instead of row spacing — two opposite gradients add up to even coverage for colour blending"
            >
              <Toggle on={!!st.gradientDensity} onChange={(v) => up({ gradientDensity: v })} />
            </Row>
          )}
          <Row
            label="Pull comp."
            title="Extend rows slightly at both ends to offset fabric pull (a fixed distance plus a percentage of the row length)"
            mark={mark("pullComp")}
          >
            <span className="flex min-w-0 items-center gap-[var(--sp-1-5)]">
              <span className="min-w-0 flex-1" title="Fixed pull compensation added at each end">
                <Num value={st.pullComp} step={0.05} unit="mm" onChange={(v) => up({ pullComp: v })} />
              </span>
              <span className="min-w-0 flex-1" title="Extra pull compensation as a percentage of the row length">
                <Num
                  value={Math.round((st.pullCompPct ?? 0) * 100)}
                  step={1}
                  min={0}
                  max={30}
                  unit="%"
                  digits={0}
                  onChange={(v) => up({ pullCompPct: v / 100 })}
                />
              </span>
            </span>
          </Row>
        </>
      )}
      {(st.method === "radial" || st.method === "circular") && (
        <div className="grid grid-cols-2 gap-x-3 gap-y-1">
          <Row compact label="Centre X" title="Horizontal centre inside the shape (0 = left edge, 0.5 = middle, 1 = right edge)">
            <Num value={st.center[0]} step={0.05} min={0} max={1} onChange={(v) => up({ center: [v, st.center[1]] })} />
          </Row>
          <Row compact label="Centre Y" title="Vertical centre inside the shape (0 = top edge, 0.5 = middle, 1 = bottom edge)">
            <Num value={st.center[1]} step={0.05} min={0} max={1} onChange={(v) => up({ center: [st.center[0], v] })} />
          </Row>
        </div>
      )}
      <Section
        title="Underlay"
        extra={
          <>
            {mark("underlayAuto")}
            <Toggle
              on={st.underlay || !!st.underlayAuto}
              title={st.underlay || !!st.underlayAuto ? "Turn fill underlay off" : "Turn fill underlay on — steadies the fabric beneath the top fill"}
              onChange={(v) => up(v ? { underlay: true } : { underlay: false, underlayAuto: false })}
            />
          </>
        }
      >
        <Presets
          items={[
            ["Auto", { underlayAuto: true, underlay: true }, "Chosen automatically from the shape's size and the fabric"],
            ["None", { underlayAuto: false, underlay: false }, "No underlay — best for light fills on stable fabric"],
            ["Light", { underlayAuto: false, underlay: true, underlaySpacing: 1.2, underlayInset: 0.4 }, "Open grid that anchors the fabric with minimal bulk"],
            ["Standard", { underlayAuto: false, underlay: true, underlaySpacing: 0.75, underlayInset: 0.3 }, "Balanced support for most fabrics"],
            [
              "Heavy",
              { underlayAuto: false, underlay: true, underlaySpacing: 0.5, underlayInset: 0.2 },
              "Firmer support for stretchy or fluffy fabrics (knits, towels)",
            ],
          ]}
          value={
            st.underlayAuto
              ? { underlayAuto: true, underlay: true }
              : st.underlay
                ? { underlayAuto: false, underlay: true, underlaySpacing: st.underlaySpacing, underlayInset: st.underlayInset }
                : { underlayAuto: false, underlay: false }
          }
          onPick={(v) => up(v)}
        />
        {st.underlayAuto && <AutoUnderlayHint kind="fill" />}
        {st.underlay && !st.underlayAuto && (
          <>
            <Row label="Edge run" title="Sew a running stitch just inside the outline first so the fill's border stays crisp">
              <Toggle on={!!st.underlayEdge} onChange={(v) => up({ underlayEdge: v })} />
            </Row>
            <Row label="Cross-hatch" title="Two underlay passes crossing at ±45° to the underlay angle — steadies soft, stretchy and pile fabrics">
              <Toggle on={!!st.underlayCross} onChange={(v) => up({ underlayCross: v })} />
            </Row>
            <Row label="Skip last" title="Leave out the last underlay stitch of every row to reduce thread build-up at the edges">
              <Toggle on={!!st.underlaySkipLast} onChange={(v) => up({ underlaySkipLast: v })} />
            </Row>
            <Row
              label="Stitch length"
              title="Length of each underlay stitch — longer stitches lie flatter beneath the top fill"
              mark={mark("underlayStitchLength")}
            >
              <Num value={st.underlayStitchLength} step={0.5} min={1} max={6} unit="mm" onChange={(v) => up({ underlayStitchLength: v })} />
            </Row>
            <Row
              label="Angle (rel.)"
              title="Underlay angle relative to the fill angle, or enter several space-separated angles for multiple passes (e.g. 30 90 150)"
            >
              <span className="flex min-w-0 items-center gap-[var(--sp-1-5)]">
                <span className="min-w-0 flex-1">
                  <Num value={st.underlayAngle} step={15} unit="°" onChange={(v) => up({ underlayAngle: v, underlayAngles: undefined })} />
                </span>
                <TextInput
                  className="min-w-0 flex-1"
                  placeholder="or a list"
                  title="Optional list of angles separated by spaces for multiple underlay passes"
                  defaultValue={(st.underlayAngles ?? []).join(" ")}
                  onBlur={(e) => {
                    const list = e.target.value
                      .split(/[\s,]+/)
                      .map(Number)
                      .filter((x) => Number.isFinite(x) && e.target.value.trim() !== "");
                    up({ underlayAngles: list.length ? list : undefined });
                  }}
                />
              </span>
            </Row>
            <Row label="Spacing" title="Distance between underlay rows — usually wider than the top fill to add support without bulk">
              <Num value={st.underlaySpacing} step={0.1} min={0.3} unit="mm" onChange={(v) => up({ underlaySpacing: v })} />
            </Row>
            <Row label="Inset" title="Keep the underlay this far inside the outline so it stays hidden under the top fill" mark={mark("underlayInset")}>
              <Num value={st.underlayInset} step={0.1} min={0} unit="mm" onChange={(v) => up({ underlayInset: v })} />
            </Row>
          </>
        )}
      </Section>
    </>
  );
}

/** A satin's options. */
const SPLIT_PATTERNS = [
  ["even", "Even", { splitStaggers: 0, splitRandomPhase: false }, "Split each long stitch into equal parts — the split points line up down the column"],
  ["simple", "Simple", { splitStaggers: 1, splitRandomPhase: false }, "Split at the Split longer length, measured from one side — the same split points on every stitch"],
  ["s3", "Stagger 3", { splitStaggers: 3, splitRandomPhase: false }, "Offset split points over a 3-stitch cycle to hide the seam"],
  ["s4", "Stagger 4", { splitStaggers: 4, splitRandomPhase: false }, "Offset split points over a 4-stitch cycle to hide the seam"],
  ["random", "Random", { splitStaggers: 0, splitRandomPhase: true }, "Place split points at varied positions for a natural look"],
] as const;

function SatinOptions({ e, st }: { e: Edit; st: Extract<StitchParams, { type: "satin" }> }) {
  const { o, targets, many, up, sl, mark } = e;
  const loops = o.paths.filter((p) => p.closed && p.nodes.length >= 2).length;
  const splitCur = st.splitRandomPhase ? "random" : (st.splitStaggers ?? 0) >= 4 ? "s4" : (st.splitStaggers ?? 0) >= 2 ? "s3" : st.splitStaggers === 1 ? "simple" : "even";
  return (
    <>
      {st.method === "satin" && (
        <Row label="Density" title="Quick stitch-spacing presets for satin columns">
          <Presets
            items={[
              ["Open", 0.6, "0.6 mm — light, flexible"],
              ["Normal", 0.4, "0.4 mm — the standard"],
              ["Dense", 0.3, "0.3 mm — full, glossy coverage"],
            ]}
            value={st.spacing}
            onPick={(v) => up({ spacing: v })}
          />
        </Row>
      )}
      {satinBandsPerOutline(o) && (
        <Row
          label={st.multi || o.paths.length > 1 ? "Thickness" : "Width"}
          title={
            st.multi || o.paths.length > 1
              ? "Thickness of this satin border — the width of the column. Wider covers more fabric."
              : "Width of the satin column — wider than about 7 mm, use Split longer so long stitches don't snag"
          }
        >
          <Slider min={SATIN_WIDTH.min} max={SATIN_WIDTH.max} step={SATIN_WIDTH.step} value={st.width} unit="mm" {...sl("width")} />
        </Row>
      )}
      <Row label="Spacing" title="Distance between side-to-side satin stitches — smaller values give denser, glossier coverage">
        <Slider min={SATIN_SPACING.min} max={SATIN_SPACING.max} step={SATIN_SPACING.step} value={st.spacing} unit="mm" {...sl("spacing")} />
      </Row>
      <Row label="Pull comp." title="Widen both sides of the satin column by a fixed amount to offset fabric pull" mark={mark("pullComp")}>
        <Num value={st.pullComp} step={0.05} unit="mm" onChange={(v) => up({ pullComp: v })} />
      </Row>
      <Row label="Pull comp. %" title="Widen the satin column by a percentage of its width to offset fabric pull">
        <Num value={st.pullCompPct} step={5} unit="%" onChange={(v) => up({ pullCompPct: v })} />
      </Row>
      <Row label="Split longer" title="Split satin stitches longer than this so wide columns lie flat and don't snag (0 = off)">
        <Num value={st.maxStitchLength} step={0.5} min={0} unit="mm" onChange={(v) => up({ maxStitchLength: v })} />
      </Row>
      <Row label="Short stitch" title="In tight inner curves, shorten every other stitch where needle drops come closer than the distance threshold">
        <span className="flex min-w-0 items-center gap-[var(--sp-1-5)]">
          <span className="min-w-0 flex-1" title="How much to shorten every other stitch, as a share of its length — more thins out the bunching on the inner edge">
            <Num value={st.shortStitchInset * 100} step={5} min={0} max={90} unit="%" digits={0} onChange={(v) => up({ shortStitchInset: v / 100 })} />
          </span>
          <span className="min-w-0 flex-1" title="Shorten stitches when needle drops on the inner edge come closer than this distance">
            <Num value={st.shortStitchDistance ?? 0.25} step={0.05} min={0} max={2} unit="mm" onChange={(v) => up({ shortStitchDistance: v })} />
          </span>
        </span>
      </Row>
      <Row
        label="Push comp."
        title="Pull the column's ends inwards slightly — satin stitches push the fabric outwards where they start and end"
        mark={mark("pushComp")}
      >
        <Num value={st.pushComp ?? 0} step={0.1} min={0} max={3} unit="mm" onChange={(v) => up({ pushComp: v })} />
      </Row>
      {!st.foam && !st.layered && (
        <Row
          label="Bisatin"
          title="Sew the cover as two half-width columns split down the middle — out to the far end, then back — for columns too wide for one stitch"
        >
          <Toggle on={!!st.bisatin} onChange={(v) => up({ bisatin: v || undefined })} />
        </Row>
      )}
      {st.maxStitchLength > 0 && (
        <>
          <Row label="Split pattern" title="How split needle points are arranged along wide satin columns">
            <Seg
              value={splitCur}
              options={SPLIT_PATTERNS.map(([k, l, , t]) => [k, l, t] as const)}
              onChange={(k) => {
                const patch = SPLIT_PATTERNS.find(([id]) => id === k)?.[2];
                if (patch) up({ ...patch });
              }}
            />
          </Row>
          {(st.splitStaggers ?? 0) < 2 && (
            <Row
              label="Split jitter"
              title={
                st.splitRandomPhase
                  ? "Vary the length of split stitches by up to this percentage"
                  : "Shift each split point by up to this percentage of a split stitch"
              }
            >
              <span className="flex min-w-0 items-center gap-[var(--sp-1-5)]">
                <span className="min-w-0 flex-1">
                  <Num
                    value={Math.round((st.splitJitter ?? 0) * 100)}
                    step={5}
                    min={0}
                    max={100}
                    unit="%"
                    digits={0}
                    onChange={(v) => up({ splitJitter: v / 100 })}
                  />
                </span>
                {st.splitRandomPhase && (
                  <span className="min-w-0 flex-1" title="Only split stitches longer than this (defaults to Split longer) — a smoother change between single and split stitches">
                    <Num
                      value={st.splitMinLength || st.maxStitchLength}
                      step={0.5}
                      min={0.5}
                      max={st.maxStitchLength}
                      unit="mm≥"
                      onChange={(v) => up({ splitMinLength: v >= st.maxStitchLength ? 0 : v })}
                    />
                  </span>
                )}
              </span>
            </Row>
          )}
        </>
      )}
      <Row label="Texture" title="Randomise satin width and spacing for a hand-stitched look; click Shuffle for a new variation">
        <span className="grid min-w-0 grid-cols-[repeat(3,minmax(0,1fr))] items-center gap-[var(--sp-1-5)]">
          <span className="min-w-0" title="Randomly widen stitches by up to this percentage">
            <Num
              value={Math.round((st.randomWider ?? 0) * 100)}
              step={5}
              min={0}
              max={50}
              unit="%+"
              digits={0}
              onChange={(v) => up({ randomWider: v / 100 })}
            />
          </span>
          <span className="min-w-0" title="Randomly narrow stitches by up to this percentage">
            <Num
              value={Math.round((st.randomNarrower ?? 0) * 100)}
              step={5}
              min={0}
              max={50}
              unit="%−"
              digits={0}
              onChange={(v) => up({ randomNarrower: v / 100 })}
            />
          </span>
          <span className="min-w-0" title="Randomly vary the spacing between neighbouring stitches by up to this percentage">
            <Num
              value={Math.round((st.randomSpacing ?? 0) * 100)}
              step={5}
              min={0}
              max={100}
              unit="%↔"
              digits={0}
              onChange={(v) => up({ randomSpacing: v / 100 })}
            />
          </span>
          {((st.randomWider ?? 0) > 0 || (st.randomNarrower ?? 0) > 0 || (st.randomSpacing ?? 0) > 0 || (st.splitJitter ?? 0) > 0 || !!st.splitRandomPhase) && (
            <Btn className="col-span-3 justify-self-start" variant="subtle" size="small" title="Try another random stitch texture" onClick={() => up({ randomSeed: ((st.randomSeed ?? 1) % 9973) + 1 })}>
              Shuffle
            </Btn>
          )}
        </span>
      </Row>
      <Row label="Direction" title="Direction guides drawn across the column to steer the stitch angle">
        <GuideActions />
      </Row>
      <Row
        label="Sides"
        title="Centre line: one line with a width, edited with the width handles. Two sides: each side shaped on its own with the Node tool (A). One band per outline sews a separate band on each loop. Switch at any time."
      >
        {st.multi ? (
          <span className="whitespace-nowrap text-[length:var(--fs-sm)] tabular-nums text-[var(--muted)]">One band per outline</span>
        ) : (
          <Seg
            label="Sides"
            value={o.paths.length === 1 ? "centre" : "sides"}
            options={[
              ["centre", "Centre line", "One centre line with a width: the column keeps an even width"],
              ["sides", "Two sides", "Two sides, point for point: shape each side on its own with the Node tool (A)"],
            ] as const}
            onChange={(v) => {
              if (v === "centre") {
                if (o.paths.length === 1) return;
                useStore.getState().commit((d) => ({ ...d, objects: d.objects.map((x) => (targets.includes(x.id) && !x.locked ? toCentreLine(x) : x)) }));
              } else {
                if (o.paths.length !== 1) return;
                const s = useStore.getState();
                s.commit((d) => ({ ...d, objects: d.objects.map((x) => (targets.includes(x.id) && !x.locked ? toTwoSides(x) : x)) }));
                s.setTool("node");
              }
            }}
          />
        )}
      </Row>
      {!st.multi && loops > 1 && (
        <Row
          label="Loops"
          title="A satin on two or more closed loops can sew as one column between two sides, or as a separate band on each loop. Pick One band each for a ring or a shape with a hole."
        >
          <Btn size="small" title="Sew a separate satin band on each loop instead of one column between them" onClick={() => up({ multi: true })}>
            One band each
          </Btn>
        </Row>
      )}
      <Row label="Reverse" title="Sew the satin column starting from the opposite end">
        <Toggle on={st.reverse} onChange={(v) => up({ reverse: v })} />
      </Row>
      {o.paths.length > 1 && (
        <>
          <Row label="Swap rails" title="Swap the left and right rails if stitches start on the wrong side">
            <Toggle on={st.swapRails} onChange={(v) => up({ swapRails: v })} />
          </Row>
          <Row label="Rail direction" title="If one rail was drawn backwards the satin twists — Auto detects this, or set it by hand if a satin looks wrong">
            <SelectBox value={st.reverseRails ?? "automatic"} onChange={(e) => up({ reverseRails: e.target.value as NonNullable<typeof st.reverseRails> })}>
              <option value="automatic">Auto</option>
              <option value="none">As drawn</option>
              <option value="first">Reverse first</option>
              <option value="second">Reverse second</option>
              <option value="both">Reverse both</option>
            </SelectBox>
          </Row>
        </>
      )}
      {!many && (
        <Section title="Colour stripes" defaultOpen={false}>
          <MulticolorSatin o={o} />
        </Section>
      )}
      <Satin3dSection o={o} st={st} up={up} />
      <Section title="Underlay" extra={mark("underlayAuto")}>
        {(st.foam || st.layered) && (
          <p className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]">{st.foam ? "Over foam the underlay is a contour (3D above)." : "The layers' core has its own underlay (3D above)."}</p>
        )}
        <Presets
          items={[
            ["Auto", { underlayAuto: true }, "Chosen automatically from the column's width and the fabric"],
            ["None", { underlayAuto: false, centerWalk: false, contourUnderlay: false, zigzagUnderlay: false }, "No underlay — thin columns"],
            ["Centre", { underlayAuto: false, centerWalk: true, contourUnderlay: false, zigzagUnderlay: false }, "Centre walk — narrow columns (< 2.5 mm)"],
            ["Edges", { underlayAuto: false, centerWalk: false, contourUnderlay: true, zigzagUnderlay: false }, "Contour underlay — crisp edges (2.5–4 mm)"],
            ["Full", { underlayAuto: false, centerWalk: false, contourUnderlay: true, zigzagUnderlay: true }, "Contour + zig-zag — wide columns, raised look"],
          ]}
          value={
            st.underlayAuto
              ? { underlayAuto: true }
              : { underlayAuto: false, centerWalk: st.centerWalk, contourUnderlay: st.contourUnderlay, zigzagUnderlay: st.zigzagUnderlay }
          }
          onPick={(v) => up(v)}
        />
        {st.underlayAuto && <AutoUnderlayHint kind="satin" />}
        {!st.underlayAuto && (
          <>
            <Row label="Centre walk" title="Running stitch down the middle of the column — anchors narrow satins under 2.5 mm" mark={mark("centerWalk")}>
              <Toggle on={st.centerWalk} onChange={(v) => up({ centerWalk: v })} />
            </Row>
            {st.centerWalk && (
              <Row label="Walk" title="Passes along the column (2 = there and back) and position across the width (50% = centre)">
                <span className="flex min-w-0 items-center gap-[var(--sp-1-5)]">
                  <span className="min-w-0 flex-1" title="Number of passes along the column — always even, so the walk ends back at the start">
                    <Num
                      value={st.centerWalkRepeats ?? 2}
                      step={2}
                      min={2}
                      max={8}
                      digits={0}
                      onChange={(v) => up({ centerWalkRepeats: Math.max(2, Math.round(v / 2) * 2) })}
                    />
                  </span>
                  <span className="min-w-0 flex-1" title="Position across the column width (50% = centre)">
                    <Num
                      value={Math.round((st.centerWalkPosition ?? 0.5) * 100)}
                      step={5}
                      min={0}
                      max={100}
                      unit="%"
                      digits={0}
                      onChange={(v) => up({ centerWalkPosition: v / 100 })}
                    />
                  </span>
                </span>
              </Row>
            )}
            {(st.centerWalk || st.contourUnderlay) && (
              <Row label="Run length" title="Stitch length of the centre walk and contour underlay" mark={mark("underlayStitchLength")}>
                <Num value={st.underlayStitchLength ?? 2.5} step={0.5} min={1} max={6} unit="mm" onChange={(v) => up({ underlayStitchLength: v })} />
              </Row>
            )}
            <Row label="Contour" title="Running stitches along both inside edges — keeps satin borders crisp and even" mark={mark("contourUnderlay")}>
              <Toggle on={st.contourUnderlay} onChange={(v) => up({ contourUnderlay: v })} />
            </Row>
            {st.contourUnderlay && (
              <Row
                label="Contour inset"
                title="Keep the contour underlay inside the edges by a fixed distance plus a percentage of the column width"
                mark={mark("contourInset")}
              >
                <span className="flex min-w-0 items-center gap-[var(--sp-1-5)]">
                  <span className="min-w-0 flex-1" title="Fixed inset from each edge">
                    <Num value={st.contourInset} step={0.1} min={0} unit="mm" onChange={(v) => up({ contourInset: v })} />
                  </span>
                  <span className="min-w-0 flex-1" title="Extra inset as a percentage of the column width">
                    <Num
                      value={Math.round((st.contourInsetPct ?? 0) * 100)}
                      step={5}
                      min={0}
                      max={45}
                      unit="%"
                      digits={0}
                      onChange={(v) => up({ contourInsetPct: v / 100 })}
                    />
                  </span>
                </span>
              </Row>
            )}
            <Row label="Zig-zag" title="Wide zig-zag stitches underneath — add loft and stability on wider satin columns">
              <Toggle on={st.zigzagUnderlay} onChange={(v) => up({ zigzagUnderlay: v })} />
            </Row>
            {st.zigzagUnderlay && (
              <>
                <Row label="Zig-zag spacing" title="Distance between zig-zag underlay stitches">
                  <Num value={st.zigzagUnderlaySpacing} step={0.25} min={0.5} unit="mm" onChange={(v) => up({ zigzagUnderlaySpacing: v })} />
                </Row>
                <Row
                  label="Zig-zag inset"
                  title="Keep the zig-zag underlay inside the edges by a fixed distance plus a percentage of the column width"
                  mark={mark("zigzagUnderlayInset")}
                >
                  <span className="flex min-w-0 items-center gap-[var(--sp-1-5)]">
                    <span className="min-w-0 flex-1" title="Fixed inset from each edge">
                      <Num value={st.zigzagUnderlayInset} step={0.1} min={0} unit="mm" onChange={(v) => up({ zigzagUnderlayInset: v })} />
                    </span>
                    <span className="min-w-0 flex-1" title="Extra inset as a percentage of the column width">
                      <Num
                        value={Math.round((st.zigzagInsetPct ?? 0) * 100)}
                        step={5}
                        min={0}
                        max={45}
                        unit="%"
                        digits={0}
                        onChange={(v) => up({ zigzagInsetPct: v / 100 })}
                      />
                    </span>
                  </span>
                </Row>
                <Row label="Zig-zag split" title="Split zig-zag underlay stitches longer than this (0 = never split)">
                  <Num value={st.zigzagUnderlayMaxStitch ?? 0} step={0.5} min={0} max={10} unit="mm" onChange={(v) => up({ zigzagUnderlayMaxStitch: v })} />
                </Row>
              </>
            )}
          </>
        )}
      </Section>
    </>
  );
}

/** A running stitch sewn as a zig-zag line (`st.zigzag` is set). */
function ZigzagLineOptions({ e, st }: { e: Edit; st: Extract<StitchParams, { type: "running" }> }) {
  const { up } = e;
  const zz = st.zigzag!;
  return (
    <>
      <Row label="Width" title="Side-to-side width of the zig-zag stitch">
        <Slider min={0.5} max={8} step={0.1} unit="mm" value={zz.width} onChange={(v) => up({ zigzag: { ...zz, width: v } })} />
      </Row>
      <Row label="Spacing" title="Length of one zig and zag together along the path">
        <Slider min={0.2} max={4} step={0.05} unit="mm" value={zz.spacing} onChange={(v) => up({ zigzag: { ...zz, spacing: v } })} />
      </Row>
      <Row label="Angle" title="Tilt each zig-zag stitch by this angle relative to the path">
        <Slider min={-89} max={89} step={1} digits={0} unit="°" value={zz.angle} onChange={(v) => up({ zigzag: { ...zz, angle: v } })} />
      </Row>
      <Row label="Pull comp." title="Widen each side slightly to offset the fabric pulling the zig-zag narrower">
        <Num value={zz.pullComp} step={0.05} min={-1} max={2} unit="mm" onChange={(v) => up({ zigzag: { ...zz, pullComp: v } })} />
      </Row>
      <Row label="Repeats" title="Passes along the path (2 = there and back on the same points)">
        <Num value={st.repeats} step={1} min={1} max={9} digits={0} onChange={(v) => up({ repeats: Math.round(v) })} />
      </Row>
    </>
  );
}

/** A running stitch's options. */
function RunningOptions({ e, st }: { e: Edit; st: Extract<StitchParams, { type: "running" }> }) {
  const { o, up, sl } = e;
  return (
    <>
      <Row label="Stitch" title="Quick stitch-length presets for running stitch">
        <Presets
          items={[
            ["Fine", 1.5, "1.5 mm — tight curves, small details"],
            ["Normal", 2.5, "2.5 mm — the standard"],
            ["Long", 3.5, "3.5 mm — straight lines, quilting"],
          ]}
          value={st.length}
          onPick={(v) => up({ length: v })}
        />
      </Row>
      <Row label="Length" title="Target length of each stitch along the path">
        <Slider min={0.5} max={6} step={0.1} value={st.length} unit="mm" {...sl("length")} />
      </Row>
      <Row label="Tolerance" title="How closely stitches follow curved paths — smaller values place shorter stitches on tight bends">
        <Num value={st.tolerance} step={0.05} min={0.01} unit="mm" onChange={(v) => up({ tolerance: v })} />
      </Row>
      <Row label="Repeats" title="Passes along the path (2 = there and back)">
        <Num value={st.repeats} step={1} min={1} max={9} digits={0} onChange={(v) => up({ repeats: Math.round(v) })} />
      </Row>
      <Row label="Bean repeats" title="Extra back-and-forth passes on every stitch (0 = single stitch, 2 = triple/bean stitch, 4 = 5-ply)">
        <Num value={st.beanRepeats} step={2} min={0} max={8} digits={0} onChange={(v) => up({ beanRepeats: Math.round(v) })} />
      </Row>
      <CutworkSection o={o} />
      {!st.stem && !st.motif && (
        <Section title="Length pattern & texture" defaultOpen={!!(st.lengthPattern?.length || st.beanPattern?.length || st.randomLength)}>
          <Row label="Lengths" title="Cycle through several stitch lengths in turn, e.g. “2 1” for long-short. Leave empty to use the Length above">
            <PatternInput
              value={st.lengthPattern}
              placeholder={`${st.length} (even)`}
              unit="mm"
              parse={(t) => parsePattern(t, { min: 0.3, max: 12 })}
              format={formatPattern}
              onChange={(v) => up({ lengthPattern: v.length > 1 ? v : undefined, ...(v.length === 1 ? { length: v[0] } : {}) })}
            />
          </Row>
          <Row
            label="Bean pattern"
            title="Back-and-forth bean repeats per stitch in turn, e.g. “0 1” (0 = single, 1 = triple stitch, 2 = 5-ply). Leave empty to use Bean repeats above"
          >
            <PatternInput
              value={passesToBeans(st.beanPattern)}
              placeholder={String(Math.ceil(st.beanRepeats / 2))}
              parse={(t) => parsePattern(t, { min: 0, max: 5, integer: true })}
              format={(v) => (v?.length ? formatPattern(v) : "")}
              onChange={(v) =>
                up({ beanPattern: v.length > 1 ? beansToPasses(v) : undefined, ...(v.length === 1 ? { beanRepeats: beansToPasses(v)[0] } : {}) })
              }
            />
          </Row>
          <RandomLength
            value={st.randomLength ?? 0}
            onChange={(v) => up({ randomLength: v })}
            onShuffle={() => up({ randomSeed: ((st.randomSeed ?? 1) % 9973) + 1 })}
          />
        </Section>
      )}
      {st.stem && (
        <Row label="Rope width" title="How far the slanted stem stitches step across the line">
          <Slider min={0.2} max={3} step={0.1} unit="mm" value={st.stem.width} onChange={(v) => up({ stem: { width: v } })} />
        </Row>
      )}
      {st.motif && (
        <>
          <Row label="Motif" title="Decorative stitch pattern repeated along the line">
            <SelectBox value={st.motif.kind} onChange={(e) => up({ motif: { ...st.motif!, kind: e.target.value as typeof st.motif.kind } })}>
              {(
                [
                  ["wave", "Wave"],
                  ["zigzag", "Zig-zag"],
                  ["scallop", "Scallop"],
                  ["loop", "Loops"],
                  ["diamond", "Diamonds"],
                  ["cross", "Crosses"],
                ] as const
              ).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </SelectBox>
          </Row>
          <Row label="Motif size" title="Length of one motif along the line (its height is half of this)">
            <Slider min={1.5} max={15} step={0.5} unit="mm" value={st.motif.size} onChange={(v) => up({ motif: { ...st.motif!, size: v } })} />
          </Row>
        </>
      )}
      {st.ripple && <RippleSection o={o} />}
    </>
  );
}

/** An appliqué's options. */
function AppliqueOptions({ e, st }: { e: Edit; st: Extract<StitchParams, { type: "applique" }> }) {
  const { up, sl } = e;
  return (
    <>
      <p className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]" style={{ margin: "var(--sp-0-5) 0 var(--sp-2)"}}>
        {st.freeEdge
          ? "Sews the placement line, stops so you can glue the fabric down, then covers the edge."
          : "Sews the placement line, stops so you can lay the fabric, tacks it down, stops so you can trim it, then covers the edge."}
      </p>
      <Row label="Free edge" title="Skip the tack-down: a placement line 5 mm inside the edge, one stop to glue the fabric on, then the cover">
        <Toggle on={!!st.freeEdge} onChange={(v) => up({ freeEdge: v })} />
      </Row>
      <Section
        title="1 · Placement line"
        extra={
          <Toggle
            on={st.placement}
            title={st.placement ? "Turn off the placement line" : "Sew a placement line first so you know where to lay the appliqué fabric"}
            onChange={(v) => up({ placement: v })}
          />
        }
      >
        {st.placement && (
          <>
            <Row label="Stitch length" title="Length of each stitch in the placement line">
              <Slider min={1} max={4} step={0.1} value={st.placementLength} unit="mm" {...sl("placementLength")} />
            </Row>
            {!st.freeEdge && (
              <Row label="Inset" title="How far inside the edge the placement line sits (1–1.5 mm is typical), so the fabric laid over it hides it">
                <Slider min={0} max={3} step={0.05} value={st.placementInset ?? 0} unit="mm" onChange={(v) => up({ placementInset: v })} />
              </Row>
            )}
          </>
        )}
      </Section>
      {!st.freeEdge && (
        <Section title="2 · Tack-down">
          <Row label="Stitch" title="Stitch that secures the appliqué fabric before you trim the excess">
            <SelectBox value={st.tackdown} onChange={(e) => up({ tackdown: e.target.value })}>
              <option value="zigzag">Zig-zag</option>
              <option value="eStitch">Blanket (E-stitch)</option>
              <option value="run">Running stitch</option>
              <option value="none">None</option>
            </SelectBox>
          </Row>
          {st.tackdown !== "none" && (
            <Row label="Inset" title="Distance inside the cut edge, so the tack-down stays hidden under the cover stitch">
              <Slider min={0} max={3} step={0.05} value={st.tackdownInset} unit="mm" {...sl("tackdownInset")} />
            </Row>
          )}
          {(st.tackdown === "zigzag" || st.tackdown === "eStitch") && (
            <>
              <Row label="Width" title="Width of the tack-down stitch">
                <Slider min={0.5} max={4} step={0.1} value={st.tackdownWidth} unit="mm" {...sl("tackdownWidth")} />
              </Row>
              <Row label="Spacing" title="Distance between tack-down stitches">
                <Slider min={0.4} max={4} step={0.1} value={st.tackdownSpacing} unit="mm" {...sl("tackdownSpacing")} />
              </Row>
            </>
          )}
        </Section>
      )}
      <Section title={st.freeEdge ? "2 · Cover" : "3 · Cover"}>
        <Row label="Stitch" title="Final stitch that seals and finishes the fabric edge">
          <SelectBox value={st.cover} onChange={(e) => up({ cover: e.target.value })}>
            <option value="satin">Satin</option>
            <option value="eStitch">Blanket (E-stitch)</option>
            <option value="none">None (raw edge)</option>
          </SelectBox>
        </Row>
        {st.cover !== "none" && (
          <>
            <Row label="Width" title="Width of the cover stitch">
              <Slider min={1} max={8} step={0.1} value={st.coverWidth} unit="mm" {...sl("coverWidth")} />
            </Row>
            <Row label="Spacing" title="Distance between cover stitches — smaller values give denser coverage">
              <Slider min={0.2} max={2.5} step={0.05} value={st.coverSpacing} unit="mm" {...sl("coverSpacing")} />
            </Row>
            <Row label="Offset" title="Shift the cover outwards (+) or inwards (−) from the shape edge">
              <Slider min={-2} max={2} step={0.05} value={st.coverOffset} unit="mm" {...sl("coverOffset")} />
            </Row>
            <Row label="Pull comp." title="Widen the cover stitch slightly to offset fabric pull">
              <Num value={st.pullComp} step={0.05} unit="mm" onChange={(v) => up({ pullComp: v })} />
            </Row>
            <Row label="Underlay" title="Add steadying underlay beneath the cover stitch">
              <Toggle on={st.coverUnderlay} onChange={(v) => up({ coverUnderlay: v })} />
            </Row>
            {st.cover === "eStitch" && (
              <Row label="Flip prongs" title="Point the blanket-stitch prongs outwards instead of into the appliqué">
                <Toggle on={st.flip} onChange={(v) => up({ flip: v })} />
              </Row>
            )}
          </>
        )}
      </Section>
      <Row
        label="Machine stops"
        title={
          st.freeEdge
            ? "Pause the machine after the placement line so you can glue the fabric down"
            : "Pause the machine after the placement line and after the tack-down so you can lay and trim the fabric"
        }
      >
        <Toggle on={st.stops} onChange={(v) => up({ stops: v })} />
      </Row>
    </>
  );
}

/** Manual stitches' options. */
function ManualOptions({ e, st }: { e: Edit; st: Extract<StitchParams, { type: "manual" }> }) {
  const { up } = e;
  return (
    <>
      <div className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]">
        Every node is a needle penetration (imported machine files use this). Edit them with the Node tool (A), or{" "}
        <Btn
          variant="subtle"
          size="small"
          className="inline p-0"
          onClick={() => useStore.getState().setDialog("rebuild")}
          title="Turn the stitches back into editable shapes that can be stitched again as fills or outlines"
        >
          rebuild shapes from the stitches…
        </Btn>
      </div>
      <Row label="Split longer" title="Split stitches longer than this into even steps so threads don't snag (0 = keep as imported)">
        <Num value={st.maxLength ?? 0} step={0.5} min={0} max={12} unit="mm" onChange={(v) => up({ maxLength: v || undefined })} />
      </Row>
      <Row label="Bean pattern" title="Back-and-forth bean repeats per stitch in turn, e.g. “1” (triple stitch) or “0 1” (alternating single and triple)">
        <PatternInput
          value={passesToBeans(st.beanPattern)}
          placeholder="0"
          parse={(t) => parsePattern(t, { min: 0, max: 5, integer: true })}
          format={(v) => (v?.length ? formatPattern(v) : "")}
          onChange={(v) => up({ beanPattern: v.some((x) => x > 0) ? beansToPasses(v) : undefined })}
        />
      </Row>
    </>
  );
}

/** Random stitch length: off, or ± a share of every stitch, with a new pattern on Shuffle. */
/**
 * Long-short tatami: 4 and 2 mm in turn, the rows staggered (a quarter of the
 * pattern each with 4 staggers, so no two of four rows share a needle hole).
 * The NOVAstitch Designer fork's «Lungo-corto» shifts rows by thirds, which
 * puts every hole on one 2 mm grid: columns of holes. Check on a test stitch-out.
 */
const LONG_SHORT = { lengthPattern: [4, 2], rowOffsets: undefined };

/** Tatami rows in a pattern: stitch lengths in turn and where each row begins (not in Ink/Stitch). */
function TatamiPattern({ st, up }: { st: Extract<StitchParams, { type: "fill" }>; up: (p: StitchPatch) => void }) {
  const offsetsShown = st.rowOffsets?.map((v) => Math.round(v * 1000) / 10);
  const stagger = Array.from({ length: Math.max(1, st.staggers) }, (_, k) => Math.round((100 * k) / Math.max(1, st.staggers)));
  return (
    <Section title="Row pattern" defaultOpen={!!(st.lengthPattern?.length || st.rowOffsets?.length)}>
      {(st.randomLength ?? 0) > 0 && <p className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]">Random length is on, so it sets the stitch lengths and this row pattern is ignored.</p>}
      <Presets
        items={[
          ["Even", { lengthPattern: undefined, rowOffsets: undefined }, "Every stitch the Max stitch length, the rows staggered — the standard tatami"],
          ["Long-short", LONG_SHORT, "4 and 2 mm in turn, the rows staggered: a woven look"],
        ]}
        value={{ lengthPattern: st.lengthPattern?.length ? st.lengthPattern : undefined, rowOffsets: st.rowOffsets?.length ? st.rowOffsets : undefined }}
        onPick={(v) => up(v)}
      />
      <Row label="Lengths" title="Stitch lengths sewn in turn along each row, e.g. “4 2” for long-short — leave empty to use Max stitch">
        <PatternInput
          value={st.lengthPattern}
          placeholder={`${st.maxStitchLength} (even)`}
          unit="mm"
          parse={(t) => parsePattern(t, { min: 0.3, max: 12 }).slice(0, 8)}
          format={formatPattern}
          onChange={(v) => up({ lengthPattern: v.length ? v : undefined })}
        />
      </Row>
      <Row
        label="Row offsets"
        title="Where each row's pattern starts, as a % of the pattern length, row after row, e.g. “0 33 67” — leave empty to use Staggers"
      >
        <PatternInput
          value={offsetsShown}
          placeholder={stagger.join(" ")}
          unit="%"
          parse={(t) => parsePattern(t, { min: 0, max: 100 }).slice(0, 8)}
          format={formatPattern}
          onChange={(v) => up({ rowOffsets: v.length ? v.map((x) => x / 100) : undefined })}
        />
      </Row>
    </Section>
  );
}

function RandomLength({ value, onChange, onShuffle }: { value: number; onChange: (v: number) => void; onShuffle: () => void }) {
  return (
    <Row
      label="Random length"
      title="Vary every stitch length by up to this percentage, with a random start on each row — prevents unwanted lines or moiré across parallel rows"
    >
      <span className="flex min-w-0 items-center gap-[var(--sp-1-5)]">
        <Toggle on={value > 0} onChange={(on) => onChange(on ? 10 : 0)} />
        {value > 0 && (
          <>
            <span className="min-w-0 flex-1">
              <Num value={value} step={5} min={1} max={90} digits={0} unit="%" onChange={onChange} />
            </span>
            <Btn className="shrink-0" variant="subtle" size="small" title="Try another random stitch-length variation" onClick={onShuffle}>
              Shuffle
            </Btn>
          </>
        )}
      </span>
    </Row>
  );
}

/** Ripple stitch settings: lines, guide, copies, grid. */
function RippleSection({ o }: { o: DesignObject }) {
  const targets = useEditTargets(o);
  const st = o.stitch;
  if (!isRipple(o) || st.type !== "running" || !st.ripple) return null;
  const r = st.ripple;
  // every target keeps its own ripple settings and takes just the change
  const up = (patch: Partial<typeof r>) => {
    const ids = new Set(targets);
    useStore.getState().commit((d) => ({
      ...d,
      objects: d.objects.map((x) =>
        ids.has(x.id) && x.stitch.type === "running" && x.stitch.ripple ? { ...x, stitch: { ...x.stitch, ripple: { ...x.stitch.ripple, ...patch } } } : x,
      ),
    }));
  };
  const closed = o.paths.length === 1 && o.paths[0].closed;
  const rails = o.paths.filter((p) => !p.closed).length >= 2;
  const guide = r.guide ?? [];
  const satinGuide = guide.length >= 2;
  return (
    <>
      <Section title="Ripple">
        <Row label="Lines" title="How many ripples to make: a fixed count, or as many as fit at a minimum distance apart">
          <span className="flex min-w-0 items-center gap-[var(--sp-1-5)]">
            <Seg
              value={(r.minLineDist ?? 0) > 0 ? "distance" : "count"}
              options={[
                ["count", "Count", "Set an exact number of ripple lines"],
                ["distance", "Distance", "Fit as many ripple lines as there is room for at this minimum distance"],
              ] as const}
              onChange={(v) => up({ minLineDist: v === "distance" ? r.minLineDist || 2 : 0 })}
            />
            <span className="min-w-0 flex-1">
              {(r.minLineDist ?? 0) > 0 ? (
                <Num value={r.minLineDist!} step={0.25} min={0.2} max={20} unit="mm" onChange={(v) => up({ minLineDist: v })} />
              ) : (
                <Num value={r.lines} step={1} min={1} max={200} digits={0} onChange={(v) => up({ lines: Math.round(v) })} />
              )}
            </span>
          </span>
        </Row>
        {closed ? (
          <Row label="Inner size" title="Size of the innermost ripple relative to the outline (0 = shrinks all the way to the centre)">
            <Slider min={0} max={0.95} step={0.01} value={r.minScale} onChange={(v) => up({ minScale: v })} />
          </Row>
        ) : (
          !rails &&
          !guide.length &&
          !r.fan && (
            <Row label="Spacing" title="Distance between neighbouring copies">
              <Slider min={0.3} max={10} step={0.1} unit="mm" value={r.spacing} onChange={(v) => up({ spacing: v })} />
            </Row>
          )
        )}
        <Row label="Spread" title="Bunch the ripples towards one end (values above 1) or the other (below 1); the switch reverses the direction">
          <span className="flex min-w-0 items-center gap-[var(--sp-1-5)]">
            <Slider min={0.25} max={4} step={0.05} value={r.exponent ?? 1} onChange={(v) => up({ exponent: v })} />
            <Toggle on={!!r.flipExponent} onChange={(v) => up({ flipExponent: v })} title="Reverse which end the ripples bunch towards" />
          </span>
        </Row>
        <Row label="Skip" title="Leave out this many ripples at the start and at the end">
          <span className="flex min-w-0 items-center gap-[var(--sp-1-5)]">
            <span className="min-w-0 flex-1" title="Ripples skipped at the start">
              <Num value={r.skipStart ?? 0} step={1} min={0} max={50} digits={0} unit="start" onChange={(v) => up({ skipStart: Math.round(v) })} />
            </span>
            <span className="min-w-0 flex-1" title="Ripples skipped at the end">
              <Num value={r.skipEnd ?? 0} step={1} min={0} max={50} digits={0} unit="end" onChange={(v) => up({ skipEnd: Math.round(v) })} />
            </span>
          </span>
        </Row>
        <Row label="Twist" title="Total rotation from the first ripple to the last">
          <Slider min={-360} max={360} step={1} digits={0} unit="°" value={r.rotation} onChange={(v) => up({ rotation: v })} />
        </Row>
        <Row label="Reverse" title="Start sewing from the centre (or the farthest copy) instead of the outline">
          <Toggle on={r.reverse} onChange={(v) => up({ reverse: v })} />
        </Row>
      </Section>
      {!closed && (
        <Section title="Copies" defaultOpen={!!(r.joinPoint || r.flipCopies === false || r.staggers)}>
          <Row
            label="Back and forth"
            title="Sew every other copy in reverse for continuous stitching (off: every copy sews in the same direction, joined at the ends)"
          >
            <Toggle on={r.flipCopies ?? true} onChange={(v) => up({ flipCopies: v })} />
          </Row>
          <Row label="Joins" title="How neighbouring copies connect at their ends: flat bridges or points">
            <Seg
              value={!!r.joinPoint}
              options={
                [
                  [false, "Flat", "Connect copy ends with flat bridges"],
                  [true, "Point", "Connect copy ends at sharp points"],
                ] as const
              }
              onChange={(v) => up({ joinPoint: v })}
            />
          </Row>
          <Row label="Staggers" title="Shift needle points from line to line over this many lines (0 = aligned stitches)">
            <Num value={r.staggers ?? 0} step={1} min={0} max={12} digits={0} onChange={(v) => up({ staggers: Math.round(v) })} />
          </Row>
          {!rails && !guide.length && (
            <Row label="Towards target" title="Without a guide: stack copies in parallel, or fan them towards the target handle on the canvas">
              <Seg
                value={!!r.fan}
                options={
                  [
                    [false, "Parallel", "Stack copies parallel to the original line"],
                    [true, "Fan", "Fan copies towards the target handle on the canvas"],
                  ] as const
                }
                onChange={(v) => up({ fan: v })}
              />
            </Row>
          )}
          <Row label="Manual points" title="Place a needle drop only at the outline's own points — no extra running stitches in between">
            <Toggle on={!!r.manual} onChange={(v) => up({ manual: v })} />
          </Row>
        </Section>
      )}
      {!closed && !rails && (
        <Section title="Guide" defaultOpen={guide.length > 0}>
          {guide.length ? (
            <>
              <p className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]" style={{ margin: "var(--sp-0-5) 0 var(--sp-1-5)"}}>
                {satinGuide ? "Copies are fitted between the rails of the satin guide." : "Copies follow the guide line — drag its points on the canvas."}
              </p>
              <Row label="Scale" title="Size of the first and last copies along the guide">
                <span className="flex min-w-0 items-center gap-[var(--sp-1-5)]">
                  <span className="min-w-0 flex-1" title="Size of the first copy">
                    <Num value={r.scaleStart ?? 100} step={5} min={0} max={400} digits={0} unit="%" onChange={(v) => up({ scaleStart: v })} />
                  </span>
                  <span className="min-w-0 flex-1" title="Size of the last copy">
                    <Num value={r.scaleEnd ?? 100} step={5} min={0} max={400} digits={0} unit="%" onChange={(v) => up({ scaleEnd: v })} />
                  </span>
                </span>
              </Row>
              <Row label="Scale axes" title="Which directions the start and end sizes change along the guide">
                <Seg
                  value={r.scaleAxis ?? "both"}
                  options={
                    [
                      ["both", "X Y", "Scale width and height together"],
                      ["x", "X", "Scale width only"],
                      ["y", "Y", "Scale height only"],
                      ["none", "None", "Keep copies at their original size"],
                    ] as const
                  }
                  onChange={(k) => up({ scaleAxis: k })}
                />
              </Row>
              <Row label="Turn with guide" title="Rotate each copy to follow the guide's direction">
                <Toggle on={r.rotateRipples ?? true} onChange={(v) => up({ rotateRipples: v })} />
              </Row>
              {satinGuide && (
                <Row
                  label="Copies at"
                  title="How copies are placed along the satin guide: by line count, at each direction guide, or as many as fit without overlapping"
                >
                  <Seg
                    value={r.guidePosition ?? "lineCount"}
                    options={
                      [
                        ["lineCount", "Count", "Space copies evenly using the Lines count above"],
                        ["rungs", "Guides", "Place one copy at each of the satin's direction guides"],
                        ["adaptive", "Fit", "Place as many copies as fit without overlapping"],
                      ] as const
                    }
                    onChange={(k) => up({ guidePosition: k })}
                  />
                </Row>
              )}
              <Btn
                variant="subtle"
                size="small"
                title="Detach the guide and go back to regular ripple spacing"
                onClick={() => up({ guide: undefined, anchor: undefined })}
              >
                Remove guide
              </Btn>
            </>
          ) : (
            <>
              <p className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]" style={{ margin: "var(--sp-0-5) 0 var(--sp-1-5)"}}>
                Copies can follow a guide line or a satin column: select it together with this ripple and choose “Use as ripple guide”.
              </p>
              <Btn
                size="small"
                title="Add an editable straight guide line across this ripple"
                onClick={() => {
                  const g = defaultRippleGuide(o);
                  if (g) up({ guide: [g], scaleStart: 100, scaleEnd: 100 });
                }}
              >
                Add a straight guide
              </Btn>
            </>
          )}
        </Section>
      )}
      <Section title="Grid" defaultOpen={(r.gridSize ?? 0) > 0}>
        <Row label="Grid" title="Add cross-lines connecting the ripples at this spacing to form a net">
          <span className="flex min-w-0 items-center gap-[var(--sp-1-5)]">
            <Toggle on={(r.gridSize ?? 0) > 0} onChange={(on) => up({ gridSize: on ? 3 : 0 })} />
            {(r.gridSize ?? 0) > 0 && (
              <span className="min-w-0 flex-1">
                <Num value={r.gridSize!} step={0.5} min={0.5} max={30} unit="mm" onChange={(v) => up({ gridSize: v })} />
              </span>
            )}
          </span>
        </Row>
        {(r.gridSize ?? 0) > 0 && (
          <Row label="Grid first" title="Sew the cross-lines first, underneath the ripples">
            <Toggle on={!!r.gridFirst} onChange={(v) => up({ gridFirst: v })} />
          </Row>
        )}
      </Section>
      {(closed || !guide.length || r.fan) && (
        <p className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]">
          {closed ? "Drag the target handle on the canvas to move the ripple centre." : "Drag the target handle to choose the side the copies go to."}
          {r.target && (
            <Btn
              variant="subtle"
              size="small"
              title="Return the target handle to its default position"
              onClick={() => up({ target: undefined })}
              style={{ marginLeft: "var(--sp-1-5)"}}
            >
              Reset
            </Btn>
          )}
        </p>
      )}
    </>
  );
}
