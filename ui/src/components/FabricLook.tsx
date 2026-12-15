// How the fabric looks on the canvas (a view setting, not part of the
// design): its colour, its texture — the design's fabric or another weave —
// whether the weave stays visible when zoomed out, and whether the vector and
// stitch views show it too. Used by the Scene panel and Preferences.

import { fabricInfo } from "../lib/materials";
import { useStore } from "../store";
import type { Fabric } from "../types";
import { Btn, Row, Toggle, SelectBox } from "./ui";

/** Fabric colours to pick at a glance. */
const SWATCHES: [string, string][] = [
  ["#f4f1ea", "Natural"],
  ["#ffffff", "White"],
  ["#d6d4cf", "Light grey"],
  ["#5b5f66", "Charcoal"],
  ["#1d1d1f", "Black"],
  ["#1f2a44", "Navy"],
  ["#7a1f27", "Burgundy"],
  ["#2f4a35", "Forest"],
];

/** Textures (the realistic view's weaves, by the fabric that has them). */
const TEXTURES: [Fabric | "none", string][] = [
  ["cotton", "Plain weave"],
  ["silk", "Fine weave"],
  ["canvas", "Canvas"],
  ["sheer", "Organza"],
  ["denim", "Twill"],
  ["knit", "Jersey"],
  ["pique", "Piqué"],
  ["fleece", "Fleece"],
  ["felt", "Felt"],
  ["towel", "Terry"],
  ["leather", "Leather"],
  ["none", "None (plain colour)"],
];

export function FabricLookRows() {
  const color = useStore((s) => s.fabricColor);
  const texture = useStore((s) => s.fabricTexture);
  const all = useStore((s) => s.fabricAll);
  const weave = useStore((s) => s.fabricWeave);
  const fabric = useStore((s) => s.doc.fabric);
  const set = useStore((s) => s.set);
  const noTexture = texture === "none";
  const weaveTitle = noTexture
    ? "Unavailable while Texture is set to None — choose a weave texture first"
    : "Draw the weave coarse enough to see when zoomed out (off shows true thread size, visible only close up)";
  return (
    <>
      <Row
        label="Fabric colour"
        title={"Canvas background colour — never exported as stitches\nUsed as the default knockdown colour and for fabric-contrast checks"}
      >
        <span className="flex flex-wrap items-center gap-1">
          {SWATCHES.map(([hex, name]) => (
            <Btn
              key={hex}
              variant={color.toLowerCase() === hex ? "primary" : "transparent"}
              size="small"
              iconOnly
              className="size-6 min-w-6 rounded-[var(--r-full)] border p-0"
              style={{ background: hex}}
              title={name}
              aria-label={name}
              onClick={() => set({ fabricColor: hex })}
            >
              <span className="sr-only">{name}</span>
            </Btn>
          ))}
          <input
            type="color"
            className="size-[calc(var(--sp-unit)*5.5)] border-0 bg-transparent p-0"
            value={color}
            onChange={(e) => set({ fabricColor: e.target.value })}
            title="Pick any custom fabric colour"
            aria-label="Custom fabric colour"
          />
        </span>
      </Row>
      <Row
        label="Texture"
        title={"Fabric weave shown in Realistic view — visual preview only\nDoes not alter stitch settings; change the fabric preset in Design ▸ Fabric"}
      >
        <SelectBox style={{ width: "100%"}} value={texture} onChange={(e) => set({ fabricTexture: e.target.value as typeof texture })}>
          <option value="auto">Auto — {fabricInfo(fabric).label}</option>
          {TEXTURES.map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </SelectBox>
      </Row>
      <Row label="Visible weave" title={weaveTitle}>
        <Toggle on={weave} disabled={noTexture} onChange={(v) => set({ fabricWeave: v })} title={weaveTitle} />
      </Row>
      <Row label="In every view" title="Show the fabric colour behind Vector view and Stitch view too, not only Realistic view">
        <Toggle on={all} onChange={(v) => set({ fabricAll: v })} />
      </Row>
    </>
  );
}
