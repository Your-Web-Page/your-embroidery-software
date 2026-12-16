// Hidden stitching: the design-wide panel (whether stitching under objects on
// top is left out, what counts as hiding it, what gets removed, and which
// objects are cut) and each object's own setting in the selection.

import { ArrowRotateLeft as RotateCcw, Check, Eye, EyeSlash as EyeOff, Scissors, Sparkles } from "@gravity-ui/icons";
import { StitchFill, StitchRunning, StitchSatin, Underlay } from "../icons/stitch";
import { defaultDesignOptions } from "../lib/geometry";
import { RULE_DEFAULTS, coverVerdict, hiddenOptions, suggestedOverlap, useHiddenReport, type HiddenReport } from "../lib/hiddenStitching";
import { fabricInfo } from "../lib/materials";
import { useStore } from "../store";
import type { CoverMode, DesignObject, DesignOptions } from "../types";
import { Num, Row, Section, Seg, Toggle, Btn } from "./ui";

const setOptions = (p: Partial<DesignOptions>) => useStore.getState().commit((d) => ({ ...d, options: { ...(d.options ?? defaultDesignOptions()), ...p } }));
const pctOf = (part: number, whole: number) => (whole > 0 ? Math.round((100 * part) / whole) : 0);

const TYPE_ICON = { fill: StitchFill, satin: StitchSatin, running: StitchRunning } as Record<string, typeof StitchFill | undefined>;

/** Design ▸ Hidden stitching. */
export function HiddenStitchingSection() {
  const doc = useStore((s) => s.doc);
  const show = useStore((s) => s.showHidden);
  const o = hiddenOptions(doc.options);
  const report = useHiddenReport();
  const fabric = fabricInfo(doc.fabric);
  const sug = suggestedOverlap(doc.fabric);
  const overrides = doc.objects.map((x, i) => ({ x, i })).filter(({ x }) => x.hidden && (x.hidden.keep || (x.hidden.covers && x.hidden.covers !== "auto")));
  const changed = (Object.keys(RULE_DEFAULTS) as (keyof DesignOptions)[]).some((k) => o[k as keyof typeof o] !== RULE_DEFAULTS[k]);
  return (
    <Section
      title="Hidden stitching"
      extra={
        <Toggle
          on={o.removeOverlaps}
          title="Leave out stitching hidden under objects stacked on top: less bulk, fewer needle holes and faster sewing"
          onChange={(v) => setOptions({ removeOverlaps: v })}
        />
      }
    >
      {!o.removeOverlaps ? (
        <p className="px-0.5 pb-2 pt-0.5 text-sm leading-normal text-[var(--muted)]">
          Everything is sewn, also where an object on top hides it. Turn this on to leave hidden stitching out: less bulk, fewer needle holes, faster sewing.
          The shapes stay as drawn; you can change it any time.
        </p>
      ) : (
        <>
          <Summary report={report} show={show} />

          <h6 className="mx-0 mb-1 mt-3 border-t border-[var(--border)] pt-2 text-[length:var(--fs-xs)] font-semibold uppercase tracking-[var(--track-label)] text-[var(--muted)]">Overlap</h6>
          <Row
            label="Under the top"
            title="How far a cut fill (or line) still reaches under the object on top, so no gap opens when the fabric pulls. More is safer, less is flatter"
          >
            <Num value={o.overlapMargin} unit="mm" step={0.1} min={0} max={3} onChange={(v) => setOptions({ overlapMargin: v })} />
          </Row>
          {Math.abs(o.overlapMargin - sug.value) > 0.05 && (
            <Btn
              variant="subtle"
              size="small"
              className="h-auto justify-start whitespace-normal p-0 text-left"
              onClick={() => setOptions({ overlapMargin: sug.value })}
              title={`Suggested overlap for ${fabric.label.toLowerCase()}: ${sug.why}. Click to use it`}
            >
              <Sparkles width={11} height={11} /> {sug.value} mm suggested for {fabric.label.toLowerCase()}
            </Btn>
          )}

          <h6 className="mx-0 mb-1 mt-3 border-t border-[var(--border)] pt-2 text-[length:var(--fs-xs)] font-semibold uppercase tracking-[var(--track-label)] text-[var(--muted)]">What hides stitching</h6>
          <Row
            label="Narrowest"
            title="An object only hides what's under it where it is at least this wide: outlines, thin borders and narrow satins don't, so the fill under them stays whole"
          >
            <Num value={o.coverMinWidth} unit="mm" step={0.5} min={0} max={10} onChange={(v) => setOptions({ coverMinWidth: v })} />
          </Row>
          <Row label="Rows up to" title="Fills and satins with rows further apart than this are open and show what's under them. Set 0 to let any spacing hide">
            <Num value={o.coverMaxSpacing} unit="mm" step={0.1} min={0} max={5} onChange={(v) => setOptions({ coverMaxSpacing: v })} />
          </Row>
          <Row
            label="Textures"
            title="Stipple, meander, maze and cross stitch fills leave the fabric showing, so they don't hide what's under them. On: they hide it anyway"
          >
            <Toggle on={o.texturedCovers} onChange={(v) => setOptions({ texturedCovers: v })} />
          </Row>
          <Row label="Appliqué fabric" title="The fabric of an appliqué hides what's under it (its placement, tack-down and cover are never cut)">
            <Toggle on={o.appliqueCovers} onChange={(v) => setOptions({ appliqueCovers: v })} />
          </Row>

          <h6 className="mx-0 mb-1 mt-3 border-t border-[var(--border)] pt-2 text-[length:var(--fs-xs)] font-semibold uppercase tracking-[var(--track-label)] text-[var(--muted)]">What is removed</h6>
          <p className="mx-0 mb-1.5 mt-0.5 flex items-start gap-1.5 text-sm leading-[var(--lh-copy)] text-[var(--muted)] [&>svg]:mt-0.5 [&>svg]:shrink-0">
            <StitchFill width={12} height={12} /> Fills, under anything that hides them. Satins and appliqués keep their stitches.
          </p>
          <Row label="Running stitch" title="Lines under an object that hides them are cut too, reaching the overlap under it">
            <Toggle on={o.trimRunning} onChange={(v) => setOptions({ trimRunning: v })} />
          </Row>
          <Row label="Underlay" className="row-seg" title="Kept: the cut fill's underlay is sewn in full, so the fabric under the object on top stays steady. Cut too: less bulk">
            <Seg
              full
              value={o.keepUnderlay}
              options={
                [
                  [false, "Cut too"],
                  [true, <><Underlay width={12} height={12} /> Kept</>],
                ] as const
              }
              onChange={(v) => setOptions({ keepUnderlay: v })}
            />
          </Row>
          <Row
            label="Smallest piece"
            title="Pieces the cut leaves smaller than this are left out (not worth a jump and a trim), and holes smaller than it aren't cut. Narrow tips and small parts of the shape as you drew it always stay"
          >
            <Num value={o.minFragment} unit="mm²" step={1} min={0} max={100} digits={1} onChange={(v) => setOptions({ minFragment: v })} />
          </Row>
          {changed && (
            <Btn variant="subtle" size="small" className="ml-auto mt-0.5 flex h-auto" onClick={() => setOptions(RULE_DEFAULTS)}>
              <RotateCcw width={12} height={12} /> Default rules
            </Btn>
          )}

          <h6 className="mx-0 mb-1 mt-3 border-t border-[var(--border)] pt-2 text-[length:var(--fs-xs)] font-semibold uppercase tracking-[var(--track-label)] text-[var(--muted)]">Objects</h6>
          <ObjectList report={report} />
          {overrides.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              <p className="m-0 w-full text-sm leading-[var(--lh-copy)] text-[var(--muted)]">Set by hand:</p>
              {overrides.map(({ x }) => (
                <Btn
                  key={x.id}
                  variant="secondary"
                  size="small"
                  className="h-auto max-w-full justify-start gap-1.5 px-1.5 py-0.5 text-xs"
                  onClick={() => useStore.getState().select([x.id])}
                  title="Select this object to change its own setting in Selection ▸ Hidden stitching"
                >
                  <i className="size-[calc(var(--sp-unit)*2.25)] shrink-0 rounded-[var(--r-full)]" style={{ background: doc.threads.find((t) => t.id === x.thread)?.color}} />
                  {x.name}
                  <span className="text-[var(--muted)]">
                    {[
                      x.hidden?.covers === "always" ? "always hides" : x.hidden?.covers === "never" ? "never hides" : "",
                      x.hidden?.keep ? "keeps its stitches" : "",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </Btn>
              ))}
            </div>
          )}
        </>
      )}
    </Section>
  );
}

function Summary({ report, show }: { report: HiddenReport | null; show: boolean }) {
  const saved = report ? report.before - report.after : 0;
  const gone = report?.objects.filter((x) => x.gone).length ?? 0;
  return (
    <div className={`mx-0 mb-2 mt-0.5 flex flex-col gap-2 rounded-[var(--r-md)] border border-[var(--border)] px-3 py-2.5 ${report && saved === 0 ? "bg-[var(--bg-2)]" : "bg-[var(--bg-3)]"}`}>
      <div className="text-sm tabular-nums text-[var(--muted)]">
        {report == null ? (
          <span className="text-[var(--faint)]">Finding hidden stitching…</span>
        ) : saved > 0 ? (
          <>
            <b className="text-[length:var(--fs-2xl)] font-semibold tracking-[var(--track-snug)] text-[var(--text)]">−{saved.toLocaleString()}</b> stitches <span className="ml-1 rounded-[var(--r-full)] bg-[color-mix(in_srgb,var(--hoop)_16%,transparent)] px-1.5 py-px text-[length:var(--fs-xs)] font-semibold text-[var(--hoop)]">{pctOf(saved, report.before)} %</span>
          </>
        ) : (
          <span>Nothing is hidden under other objects.</span>
        )}
      </div>
      {report && saved > 0 && (
        <div className="h-1.5 overflow-hidden rounded-[var(--r-xs)] bg-[var(--bg-2)]" title={`${report.after.toLocaleString()} of ${report.before.toLocaleString()} stitches are sewn`}>
          <i className="block h-full rounded-[var(--r-xs)] bg-[var(--accent)]" style={{ width: `${100 - pctOf(saved, report.before)}%`}} />
        </div>
      )}
      <div className="flex items-center justify-between gap-2 text-[length:var(--fs-xs)] text-[var(--muted)]">
        {report && saved > 0 && (
          <span>
            {report.objects.length} object{report.objects.length === 1 ? "" : "s"} cut{gone ? ` · ${gone} left out completely` : ""}
          </span>
        )}
        <Btn
          variant={show ? "primary" : "subtle"}
          size="small"
          className="h-auto px-2"
          onClick={() => useStore.getState().set({ showHidden: !show })}
          title="Mark what is left out on the canvas (hatched)"
        >
          {show ? <Eye width={12} height={12} /> : <EyeOff width={12} height={12} />} Show on canvas
        </Btn>
      </div>
    </div>
  );
}

/** The objects that lose stitches, most first; each can keep its stitches. */
function ObjectList({ report }: { report: HiddenReport | null }) {
  const doc = useStore((s) => s.doc);
  const selection = useStore((s) => s.selection);
  if (!report) return null;
  if (!report.objects.length) return <p className="mx-0 mb-1.5 mt-0.5 flex items-start gap-1.5 text-sm leading-[var(--lh-copy)] text-[var(--muted)]">No object loses stitches: fills hidden under an object on top are listed here.</p>;
  return (
    <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
      {report.objects.map((r) => {
        const o = doc.objects[r.index];
        if (!o) return null;
        const Icon = TYPE_ICON[o.stitch.type];
        const cut = r.before - r.after;
        return (
          <li key={o.id} className={`group flex items-center gap-0.5 rounded-[var(--r-sm)] ${selection.includes(o.id) ? "bg-[var(--accent-soft)]" : ""}`}>
            <Btn
              variant="transparent"
              size="small"
              className="relative grid h-auto min-w-0 flex-1 grid-cols-[auto_auto_minmax(0,1fr)_auto] items-center justify-start gap-1.5 rounded-[var(--r-sm)] px-1.5 pb-1 pt-0 text-left text-sm hover:bg-[var(--bg-2)]"
              onClick={() => useStore.getState().select([o.id])}
              title={`Select ${o.name}`}
            >
              <i className="size-2.5" style={{ background: doc.threads.find((t) => t.id === o.thread)?.color}} />
              {Icon && <Icon width={12} height={12} className="text-[var(--muted)]" />}
              <span className="truncate">{o.name}</span>
              <span className="text-[length:var(--fs-xs)] tabular-nums text-[var(--cut-text)]">{r.gone ? "left out" : `−${cut.toLocaleString()}`}</span>
              <span className="absolute inset-x-1.5 bottom-[calc(var(--sp-unit)*0.75)] h-0.5 rounded-[var(--r-2xs)] bg-[var(--bg-2)]" aria-hidden>
                <i className="block h-full rounded-[var(--r-2xs)] bg-[var(--cut)]" style={{ width: `${pctOf(cut, r.before)}%`}} />
              </span>
            </Btn>
            <Btn
              variant="subtle"
              size="small"
              iconOnly
              className="size-6 shrink-0 opacity-60 group-hover:opacity-100 focus-visible:opacity-100"
              title={`Keep all of ${o.name}'s stitches (sew it whole)`}
              onClick={() => useStore.getState().updateObject(o.id, { hidden: { ...o.hidden, keep: true } })}
            >
              <Check width={12} height={12} />
            </Btn>
          </li>
        );
      })}
    </ul>
  );
}

/** Selection ▸ Hidden stitching: one object's part in it. */
export function ObjectHiddenSection({ o }: { o: DesignObject }) {
  const doc = useStore((s) => s.doc);
  const opts = hiddenOptions(doc.options);
  const report = useHiddenReport();
  const index = doc.objects.indexOf(o);
  const mine = report?.objects.find((x) => x.index === index);
  const st = o.stitch.type;
  const canCover = st === "fill" || st === "satin" || st === "applique";
  const canBeCut = st === "fill" || (st === "running" && opts.trimRunning);
  if (!canCover && st !== "running") return null;
  const mode: CoverMode = o.hidden?.covers ?? "auto";
  const verdict = coverVerdict(o, doc.options);
  const set = (h: Partial<NonNullable<DesignObject["hidden"]>>) => {
    const next = { ...o.hidden, ...h };
    const empty = (next.covers ?? "auto") === "auto" && !next.keep;
    useStore.getState().updateObject(o.id, { hidden: empty ? undefined : next });
  };
  return (
    <Section title="Hidden stitching" defaultOpen={!!o.hidden || !!mine}>
      {!opts.removeOverlaps && (
        <p className="px-0.5 pb-2 pt-0.5 text-sm leading-normal text-[var(--muted)]">
          Hidden stitching is sewn in this design.{" "}
          <Btn size="small" onClick={() => setOptions({ removeOverlaps: true })}>
            Leave it out
          </Btn>
        </p>
      )}
      {canCover && (
        <>
          <Row label="Hides" title="Whether this object hides the stitching under it, so that stitching is left out. Auto: decided by the design's rules">
            <Seg
              value={mode}
              options={
                [
                  ["auto", "Auto"],
                  ["always", "Always"],
                  ["never", "Never"],
                ] as const
              }
              onChange={(m) => set({ covers: m })}
            />
          </Row>
          <p className={`mb-2 mt-0 flex items-start gap-1.5 rounded-[var(--r-sm)] bg-[var(--bg-2)] px-2 py-1.5 text-xs leading-[var(--lh-normal)] text-[var(--muted)] [&>svg]:mt-0.5 [&>svg]:shrink-0 ${verdict.hides === "no" ? "" : "[&>svg]:text-[var(--hoop)]"}`}>
            {verdict.hides === "no" ? <EyeOff width={11} height={11} /> : <Eye width={11} height={11} />} {verdict.why}
          </p>
        </>
      )}
      {(canBeCut || o.hidden?.keep) && (
        <Row label="Keep its stitches" title="Sew this object whole, also where something on top hides it">
          <Toggle on={!!o.hidden?.keep} onChange={(v) => set({ keep: v })} />
        </Row>
      )}
      {opts.removeOverlaps && canBeCut && !o.hidden?.keep && (
        <p className="mx-0 mb-1.5 mt-0.5 flex items-start gap-1.5 text-sm leading-[var(--lh-copy)] text-[var(--muted)] [&>svg]:mt-0.5 [&>svg]:shrink-0">
          <Scissors width={11} height={11} />{" "}
          {mine
            ? mine.gone
              ? "Hidden completely, so it isn't sewn at all."
              : `${(mine.before - mine.after).toLocaleString()} of its ${mine.before.toLocaleString()} stitches are hidden and left out (${pctOf(mine.before - mine.after, mine.before)} %).`
            : report
              ? "Nothing on top hides it."
              : "Finding hidden stitching…"}
        </p>
      )}
    </Section>
  );
}
