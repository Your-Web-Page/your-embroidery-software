// Export dialog building blocks: frame out on stops and repeats (grid of copies).

import { useMemo } from "react";
import { defaultDesignOptions } from "../lib/geometry";
import { useStore } from "../store";
import type { ExportOptions } from "../types";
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
