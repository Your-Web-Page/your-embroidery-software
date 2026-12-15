// Export dialog building blocks: frame out on stops and repeats (grid of copies).

import { useMemo } from "react";
import { defaultDesignOptions } from "../lib/geometry";
import { useStore } from "../store";
import type { ExportOptions } from "../types";
import { Btn, Num, Seg } from "./ui";
import { AnchorGrid } from "./AnchorGrid";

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
      <h4 className="my-0.5 mt-1 text-[length:var(--fs-xs)] font-semibold uppercase tracking-[var(--track-caps-wide)] text-[var(--muted)]" title="The end point: before every stop, move the hoop so this spot of the hoop is under the needle (your machine's laser) — then place appliqué fabric or foam — and return to stitch">
        End point — frame out on stops
      </h4>
      <Seg
        full
        value={at ? "move" : "stay"}
        options={[
          ["stay", "Stay", "Keep the hoop in place when a stop happens"],
          ["move", "Move to point", "Move the needle to this hoop coordinate before every stop — top centre by default, bringing the hoop towards you"],
        ] as const}
        onChange={(v) => {
          if (v === "stay") set(undefined);
          else set(at ?? [+(hoop.width / 2).toFixed(1), 0]);
        }}
      />
      <div className="mt-1.5 flex items-center gap-2.5">
        <AnchorGrid value={at} box={hoopBox} onPick={set} label="Stop position in the hoop" />
        {at && (
          <div className="mt-0 flex gap-2">
            <label className="inline-flex min-w-0 items-center gap-1.5 rounded-[var(--r-sm)] border border-[var(--border)] bg-[var(--bg-3)] px-2 text-[var(--muted)]" title="Horizontal stop position in hoop coordinates (mm from left edge)">
              X <Num value={at[0]} unit="mm" step={1} onChange={(v) => set([v, at[1]])} />
            </label>
            <label className="inline-flex min-w-0 items-center gap-1.5 rounded-[var(--r-sm)] border border-[var(--border)] bg-[var(--bg-3)] px-2 text-[var(--muted)]" title="Vertical stop position in hoop coordinates (mm from top edge)">
              Y <Num value={at[1]} unit="mm" step={1} onChange={(v) => set([at[0], v])} />
            </label>
          </div>
        )}
      </div>
      {at && (
        <p className="mx-0.5 my-1 text-[length:var(--fs-sm)] leading-normal text-[var(--muted)]">
          {stops
            ? `${stops} stop${stops === 1 ? "" : "s"}: the needle moves to ${at[0].toFixed(0)}, ${at[1].toFixed(0)} mm (hoop coordinates) before each.`
            : "The design has no stops yet (Stop after, appliqué) — nothing changes."}
        </p>
      )}
      {!at && <p className="mx-0.5 my-1 text-[length:var(--fs-sm)] leading-normal text-[var(--muted)]">Click a place in the hoop to move the frame there before every stop (top centre by default brings the hoop towards you).</p>}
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
      <h4 className="my-0.5 mt-1 text-[length:var(--fs-xs)] font-semibold uppercase tracking-[var(--track-caps-wide)] text-[var(--muted)]" title="Repeat the design side by side and below each other in one stitch file — ideal for sewing multiple patches or labels in one hooping">
        Repeats
      </h4>
      <div className="grid grid-cols-[auto_1fr] gap-x-1.5 gap-y-1">
        <label className="inline-flex min-w-0 items-center gap-1.5 rounded-[var(--r-sm)] border border-[var(--border)] bg-[var(--bg-3)] px-2 text-[var(--muted)]" title="Number of copies across (columns)">
          ↔ <Num value={xr} step={1} min={1} max={20} digits={0} onChange={(v) => set({ ...opts, xRepeats: Math.round(v) })} />
        </label>
        <label className="inline-flex min-w-0 items-center gap-1.5 rounded-[var(--r-sm)] border border-[var(--border)] bg-[var(--bg-3)] px-2 text-[var(--muted)]" title="Horizontal pitch: distance from one copy to the next, left edge to left edge">
          Step <Num value={opts.xSpacing ?? 100} unit="mm" step={1} min={-1000} max={1000} onChange={(v) => set({ ...opts, xSpacing: v })} />
        </label>
        <label className="inline-flex min-w-0 items-center gap-1.5 rounded-[var(--r-sm)] border border-[var(--border)] bg-[var(--bg-3)] px-2 text-[var(--muted)]" title="Number of copies down (rows)">
          ↕ <Num value={yr} step={1} min={1} max={20} digits={0} onChange={(v) => set({ ...opts, yRepeats: Math.round(v) })} />
        </label>
        <label className="inline-flex min-w-0 items-center gap-1.5 rounded-[var(--r-sm)] border border-[var(--border)] bg-[var(--bg-3)] px-2 text-[var(--muted)]" title="Vertical pitch: distance from one copy to the next, top edge to top edge">
          Step <Num value={opts.ySpacing ?? 100} unit="mm" step={1} min={-1000} max={1000} onChange={(v) => set({ ...opts, ySpacing: v })} />
        </label>
      </div>
      <p className="my-1 mx-0.5 text-[length:var(--fs-sm)] leading-normal text-[var(--muted)]">
        {on ? (
          <>
            {xr * yr} copies · each colour sews all copies before the next colour
            {" · "}
            <Btn variant="subtle" size="small" className="inline h-auto min-h-0 px-1 py-0" onClick={() => set({ ...opts, xRepeats: 1, yRepeats: 1 })}>
              Reset
            </Btn>
          </>
        ) : (
          "1 × 1: exports the design once."
        )}
      </p>
      {overlaps && <p className="mx-0.5 my-1 text-[length:var(--fs-sm)] leading-normal text-[var(--warning-text)]">Copies overlap — increase the step distance above the design size.</p>}
    </>
  );
}
