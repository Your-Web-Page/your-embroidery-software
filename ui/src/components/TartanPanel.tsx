// The Tartan section of a tartan fill: the stripes of its pattern (colour,
// width, sewn or left out), a live swatch, and how the pattern lies and is
// sewn. Every change keeps the colour layers in step (lib/tartan).

import { Plus, TrashBin as Trash2 } from "@gravity-ui/icons";
import { useState } from "react";
import { parsePalette, paletteCode, paletteProblem, patchTartan, swatchCss, syncTartan, tartanColors, tartanMirrored, type TartanStripe } from "../lib/tartan";
import { useStore } from "../store";
import type { TartanParams } from "../types";
import { ColorInput, Num, Row, Section, Seg, Slider, Toggle, SelectBox, Btn, TextInput } from "./ui";

export function TartanSection({ t }: { t: TartanParams }) {
  const set = (patch: Partial<TartanParams>) => {
    const s = useStore.getState();
    // a code with nothing to sew would remove every layer: refused
    const problem = patch.palette !== undefined ? paletteProblem(patch.palette) : null;
    if (problem) return s.toast(problem, "error");
    const { layer: _l, group, ...rest } = patchTartan(t, patch);
    void _l;
    s.commit((d) => syncTartan(d, group, rest));
  };
  const { warp, weft, equal } = parsePalette(t.palette);
  // what the engine mirrors (old tartans may have the flag without "/" pivots)
  const symmetric = tartanMirrored(t);
  const [side, setSide] = useState<"warp" | "weft">("warp");
  const stripes = side === "weft" && !equal ? weft : warp;
  const setStripes = (next: TartanStripe[], sym = symmetric) =>
    set({ palette: equal ? paletteCode(next, sym) : side === "warp" ? paletteCode(next, sym, weft) : paletteCode(warp, sym, next) });
  const colours = tartanColors(t.palette);
  return (
    <Section title="Tartan">
      <div
        style={{
          background: swatchCss(t.palette, 3, symmetric),
          height: "calc(var(--sp-unit) * 11.5)",
          borderRadius: "var(--r-md)",
          border: "1px solid var(--border)",
          marginBottom: "var(--sp-2)",
          transform: `rotate(${t.rotate}deg)`,
       }}
        title="Live preview of the stripe pattern — horizontal (across) and vertical (down) threads interlaced"
      />
      <p className="px-0.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]" style={{ margin: "0 0 var(--sp-1-5)"}}>
        {colours.length} colour{colours.length === 1 ? "" : "s"}, each sewn as its own layer.
      </p>
      {!equal && (
        <Seg
          style={{ marginBottom: "var(--sp-1-5)"}}
          value={side}
          options={
            [
              ["warp", "Across (warp)", "Edit the stripes running across the fabric (warp)"],
              ["weft", "Down (weft)", "Edit the stripes running down the fabric (weft)"],
            ] as const
          }
          onChange={(v) => setSide(v)}
        />
      )}
      <div className="flex flex-col">
        {stripes.map((s, i) => (
          <div key={i} className="flex min-w-0 flex-wrap items-center gap-1.5" style={{ marginBottom: "var(--sp-1)"}}>
            <ColorInput
              value={s.color}
              title="Stripe colour"
              aria-label={`Stripe ${i + 1} colour`}
              onChange={(hex) => setStripes(stripes.map((x, k) => (k === i ? { ...x, color: hex } : x)))}
            />
            <span title="Width of this stripe in millimetres">
              <Num
                value={s.width}
                step={0.1}
                min={0.1}
                max={50}
                unit="mm"
                onChange={(v) => setStripes(stripes.map((x, k) => (k === i ? { ...x, width: v } : x)))}
              />
            </span>
            <SelectBox
              value={s.render}
              title="Choose whether this stripe is sewn, left open so fabric shows through, or sewn in the previous stripe's colour"
              onChange={(e) => setStripes(stripes.map((x, k) => (k === i ? { ...x, render: Number(e.target.value) as 0 | 1 | 2 } : x)))}
            >
              <option value={1}>Sewn</option>
              <option value={0}>Left out</option>
              <option value={2}>Same colour</option>
            </SelectBox>
            <Btn
              variant="subtle"
              size="small"
              iconOnly
              title={stripes.length <= 1 ? "A tartan pattern needs at least one stripe" : "Remove this stripe"}
              aria-label="Remove stripe"
              disabled={stripes.length <= 1}
              onClick={() => setStripes(stripes.filter((_, k) => k !== i))}
            >
              <Trash2 width={13} height={13} />
            </Btn>
          </div>
        ))}
        <Btn
          variant="subtle"
          size="small"
          title="Add another stripe to the pattern"
          onClick={() => setStripes([...stripes, { color: stripes[stripes.length - 1]?.color ?? "#000000", width: 2, render: 1 }])}
        >
          <Plus width={12} height={12} /> Stripe
        </Btn>
      </div>
      <Row label="Mirrored" title="Reflects the stripe pattern in reverse at both ends for classic symmetrical tartan">
        <Toggle on={symmetric} onChange={(v) => set({ palette: equal ? paletteCode(warp, v) : paletteCode(warp, v, weft), symmetry: v })} />
      </Row>
      <Row label="Separate across / down" title="Use different stripe patterns for the horizontal (across) and vertical (down) directions">
        <Toggle on={!equal} onChange={(v) => set({ palette: v ? paletteCode(warp, symmetric, warp) : paletteCode(warp, symmetric) })} />
      </Row>
      <Row label="Size" title="Scale the whole stripe pattern larger or smaller">
        <Slider min={25} max={400} step={5} digits={0} unit="%" value={t.scale} onChange={(v) => set({ scale: v })} />
      </Row>
      <Row label="Turn" title="Rotate the whole stripe pattern inside the shape">
        <Slider min={-90} max={90} step={1} digits={0} unit="°" value={t.rotate} onChange={(v) => set({ rotate: v })} />
      </Row>
      <Section title="Weave" defaultOpen={false}>
        <Row label="Twill angle" title="Angle of the stitch rows relative to the stripes — −45° gives the classic diagonal ribbed weave">
          <Slider min={-90} max={90} step={5} digits={0} unit="°" value={t.angle} onChange={(v) => set({ angle: v })} />
        </Row>
        <Row label="Rows / thread" title="How many stitch rows one stripe sews before crossing under the perpendicular stripe — higher gives a chunkier weave">
          <Num value={t.rowsPerThread} step={1} min={1} max={8} digits={0} onChange={(v) => set({ rowsPerThread: Math.round(v) })} />
        </Row>
        <Row label="Herringbone" title="Reverses the diagonal rib direction every few millimetres for a chevron weave (0 = straight diagonal weave)">
          <Num value={t.herringbone} step={0.5} min={0} max={30} unit="mm" onChange={(v) => set({ herringbone: v })} />
        </Row>
        <Row label="Lines below" title="Stripes this narrow or narrower are sewn as a single running-stitch line instead of tiny fill blocks">
          <Num value={t.minStripeWidth} step={0.1} min={0} max={5} unit="mm" onChange={(v) => set({ minStripeWidth: v })} />
        </Row>
        <Row label="Offset" title="Shift where the stripe pattern starts across (X) and down (Y) inside the shape">
          <span className="flex min-w-0 flex-wrap items-center gap-1.5">
            <Num value={t.offset[0]} step={0.5} unit="x" onChange={(v) => set({ offset: [v, t.offset[1]] })} />
            <Num value={t.offset[1]} step={0.5} unit="y" onChange={(v) => set({ offset: [t.offset[0], v] })} />
          </span>
        </Row>
        <Row label="Pattern code" title="Compact stripe code (colour/width pairs) — edit or paste a tartan pattern code">
          <TextInput
            style={{ width: "100%", fontSize: "var(--fs-xs)"}}
            placeholder="#cc2222/6 #114422/4"
            defaultValue={t.palette}
            key={t.palette}
            onBlur={(e) => e.target.value.trim() && e.target.value !== t.palette && set({ palette: e.target.value.trim() })}
          />
        </Row>
      </Section>
    </Section>
  );
}
