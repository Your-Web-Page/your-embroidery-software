// Element info: for the selected objects their type, method, size, stitches,
// small stitches left out, jumps and the longest / shortest stitch — and the
// totals of the selection (or the whole design): colours, colour changes,
// jumps, trims, stops. Copy as a table.

import { Copy } from "@gravity-ui/icons";
import { useEffect, useState } from "react";
import { engine } from "../engine/client";
import { useStore } from "../store";
import type { ElementInfo, ObjectInfo } from "../types";
import { Section, Btn } from "./ui";

const KIND: Record<string, string> = {
  fill: "Fill",
  satin: "Satin column",
  running: "Line stitch",
  applique: "Appliqué",
  manual: "Manual stitch",
  none: "Not stitched (guide)",
};
const METHOD: Record<string, string> = {
  tatami: "Tatami fill",
  contour: "Contour fill",
  guided: "Guided fill",
  meander: "Meander fill",
  circular: "Circular fill",
  cross: "Cross stitch",
  flow: "Flow fill",
  curved: "Curved fill",
  satin: "Satin column",
  eStitch: "Blanket (E-stitch)",
  sStitch: "S-stitch",
  zigzag: "Zig-zag",
  running: "Running stitch",
  bean: "Triple (bean) stitch",
  ripple: "Ripple stitch",
  stem: "Stem stitch",
  motif: "Motif stitch",
};
/** "streamline" → "Streamline", "linearGradient" → "Linear gradient". */
const words = (id: string) => (id ? (id[0].toUpperCase() + id.slice(1)).replace(/([a-z])([A-Z])/g, (_, a, b) => `${a} ${b.toLowerCase()}`) : "");
export const methodLabel = (o: Pick<ObjectInfo, "kind" | "method">) =>
  o.method ? (METHOD[o.method] ?? `${words(o.method)}${o.kind === "fill" ? " fill" : ""}`) : (KIND[o.kind] ?? words(o.kind));
const mm = (v: number) => v.toFixed(2);

/** Tab-separated table export: one line per object, ready to paste into a spreadsheet. */
export function infoTable(info: ElementInfo): string {
  let s = "element_id\ttype\tmethod\tdimensions\tstitches\tjumps\tmax_stitch_length\tmin_stitch_length\n";
  for (const o of info.objects)
    s += `${o.id}\t${KIND[o.kind] ?? o.kind}\t${methodLabel(o)}\t${mm(o.width)} x ${mm(o.height)}\t${o.stitches}\t${o.jumps}\t${mm(o.maxStitch)}\t${mm(o.minStitch)}\n`;
  return s;
}

function useElementInfo(ids: string[]): { info: ElementInfo | null; failed: boolean } {
  const doc = useStore((s) => s.doc);
  const plan = useStore((s) => s.plan);
  const [state, setState] = useState<{ info: ElementInfo | null; failed: boolean }>({ info: null, failed: false });
  const key = ids.join(",");
  useEffect(() => {
    let live = true;
    const t = setTimeout(() => {
      engine
        .elementInfo(doc, ids)
        .then((i) => live && setState({ info: i, failed: false }))
        .catch(() => live && setState({ info: null, failed: true }));
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
    // the plan changes with everything that changes stitches
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan, key]);
  return state;
}

function ObjectRows({ o }: { o: ObjectInfo }) {
  const zeroTip = o.hidden
    ? "Not stitched — this object is hidden or fully covered by objects stacked on top (Design ▸ Stitch processing)"
    : !o.stitches
      ? "Produces no stitches — the shape may be set as a guide, too small or invalid for this stitch type"
      : undefined;
  return (
    <dl className="mb-[var(--sp-2)] mt-0 grid grid-cols-[minmax(0,1fr)_auto] gap-x-[var(--sp-3)] gap-y-[var(--sp-1)] [&_dd]:m-0 [&_dd]:text-right [&_dd]:text-[length:var(--fs-sm)] [&_dd]:tabular-nums [&_dt]:text-[length:var(--fs-sm)] [&_dt]:text-[var(--muted)]">
      <dt>Type</dt>
      <dd>{KIND[o.kind] ?? words(o.kind)}</dd>
      {o.method && (
        <>
          <dt>Method</dt>
          <dd>{methodLabel(o)}</dd>
        </>
      )}
      <dt>Dimensions</dt>
      <dd>
        {mm(o.width)} × {mm(o.height)} mm
      </dd>
      <dt>Stitches</dt>
      <dd className={o.stitches ? undefined : "text-[var(--warning-text)]"} title={zeroTip}>
        {o.stitches.toLocaleString()}
      </dd>
      <dt title="Stitches shorter than the minimum stitch length (Design ▸ Stitch-out) are automatically removed to prevent thread nests">
        Small stitches removed
      </dt>
      <dd>{o.smallRemoved.toLocaleString()}</dd>
      <dt title="Non-stitching needle moves inside this object (excludes the move that travels to it from the previous object)">Jumps</dt>
      <dd>{o.jumps}</dd>
      <dt title="Shortest individual stitch in this object">Min stitch length</dt>
      <dd>{mm(o.minStitch)} mm</dd>
      <dt title="Longest individual stitch in this object — stitches over ~8 mm can snag">Max stitch length</dt>
      <dd>{mm(o.maxStitch)} mm</dd>
    </dl>
  );
}

function Panel({ ids }: { ids: string[] }) {
  const { info, failed } = useElementInfo(ids);
  const toast = useStore((s) => s.toast);
  if (failed) return <p className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--warning-text)]">Could not calculate stitch info for this selection.</p>;
  if (!info) return <p className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">Counting stitches…</p>;
  const t = info.total;
  const single = ids.length === 1 && info.objects.length === 1;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(infoTable(info));
      toast(`Copied info for ${info.objects.length} object${info.objects.length === 1 ? "" : "s"} as a table`, "success");
    } catch {
      toast("Could not copy to the clipboard", "error");
    }
  };
  return (
    <div>
      {single ? (
        <ObjectRows o={info.objects[0]} />
      ) : (
        <>
          <dl className="mb-[var(--sp-2)] mt-0 grid grid-cols-[minmax(0,1fr)_auto] gap-x-[var(--sp-3)] gap-y-[var(--sp-1)] [&_dd]:m-0 [&_dd]:text-right [&_dd]:text-[length:var(--fs-sm)] [&_dd]:tabular-nums [&_dt]:text-[length:var(--fs-sm)] [&_dt]:text-[var(--muted)]">
            <dt>{ids.length ? "Selected objects" : "Objects"}</dt>
            <dd>{t.objects}</dd>
            <dt>Dimensions</dt>
            <dd>
              {mm(t.width)} × {mm(t.height)} mm
            </dd>
            <dt title="Distinct colours used">Colours</dt>
            <dd>{t.colors}</dd>
            <dt title="How many times the machine pauses to change colour (Optimise stitch order can reduce this)">Colour changes</dt>
            <dd>{t.colorChanges}</dd>
            <dt title="Non-stitching needle moves between shapes or stitch sections">Jumps</dt>
            <dd>{t.jumps}</dd>
            <dt title="Automatic thread cuts sent to the machine">Trims</dt>
            <dd>{t.trims}</dd>
            <dt title="Machine pauses (for example, to place appliqué fabric or puff foam)">Stops</dt>
            <dd>{t.stops}</dd>
            <dt>Stitches</dt>
            <dd>{t.stitches.toLocaleString()}</dd>
            <dt title="Stitches shorter than the minimum stitch length (Design ▸ Stitch-out) are automatically removed to prevent thread nests">
              Small stitches removed
            </dt>
            <dd>{t.smallRemoved.toLocaleString()}</dd>
            <dt title="Shortest stitch across all included objects">Min stitch length</dt>
            <dd>{mm(t.minStitch)} mm</dd>
            <dt title="Longest stitch across all included objects — stitches over ~8 mm can snag">Max stitch length</dt>
            <dd>{mm(t.maxStitch)} mm</dd>
            <dt title="Any stitch shorter than this is dropped to prevent thread nests — change it in Design ▸ Stitch-out ▸ Min. stitch">
              Filter stitches smaller than
            </dt>
            <dd>{mm(t.minStitchFilter)} mm</dd>
          </dl>
          {info.objects.length > 1 && info.objects.length <= 40 && (
            <Section title={`Each object (${info.objects.length})`} defaultOpen={false}>
              {info.objects.map((o) => (
                <div key={o.id} className="border-t border-[var(--border)] py-[var(--sp-2)]">
                  <div className="mb-[var(--sp-1)] flex items-center gap-[var(--sp-1-5)] font-medium">
                    <i className="inline-block size-[var(--sp-3)] shrink-0 rounded-[var(--r-full)] shadow-[inset_0_0_0_1px_var(--swatch-edge)]" style={{ background: o.color}} />
                    <span>{o.name || o.id}</span>
                  </div>
                  <ObjectRows o={o} />
                </div>
              ))}
            </Section>
          )}
          {info.objects.length > 40 && (
            <p className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]" style={{ padding: "var(--sp-1) 0 0"}}>
              Per-object list is hidden above 40 objects — use Copy table below to inspect all {info.objects.length}.
            </p>
          )}
        </>
      )}
      <div className="mt-[var(--sp-2)] flex justify-end">
        <Btn variant="subtle" size="small" onClick={copy} title="Copy every object's stitch stats as a tab-separated table to paste into a spreadsheet">
          <Copy width={12} height={12} /> Copy table
        </Btn>
      </div>
    </div>
  );
}

/** "Info" section of the Properties panel: the selection, or the whole design when `ids` is empty. */
export function ElementInfoSection({ ids, defaultOpen = false, title }: { ids: string[]; defaultOpen?: boolean; title?: string }) {
  return (
    <Section title={title ?? "Element info"} defaultOpen={defaultOpen}>
      <Panel ids={ids} />
    </Section>
  );
}
