// A satin in 3D (from the NOVAstitch Designer fork, after the Punch book): sewn
// over a foam sheet (the satin's `foam` block), or raised in layers (its
// `layered` block). The stitches come from the core (stitches/foam.rs,
// stitches/layered3d.rs).

import { needleOfThread } from "../lib/needleBoard";
import { ensureNeedleThread } from "../lib/needleBoardStore";
import { setupOfDesign, spoolsOf, useMachineSetups } from "../lib/needleSetup";
import { defaultFoam, defaultLayered, FOAM_DENSITY_FACTOR, FOAM_MAX_CONTOUR_PASSES, LAYERED3D_MAX_LAYERS, LAYERED3D_MIN_LAYERS } from "../lib/relief";
import type { DesignObject, FoamOptions, LayeredOptions, SatinParams } from "../types";
import type { StitchPatch } from "../store";
import { useStore } from "../store";
import { Num, Row, Section, Toggle, SelectBox } from "./ui";

type Mode = "none" | "foam" | "layered";
const modeOf = (st: SatinParams): Mode => (st.foam ? "foam" : st.layered ? "layered" : "none");

export function Satin3dSection({ o, st, up }: { o: DesignObject; st: SatinParams; up: (p: StitchPatch) => void }) {
  const doc = useStore((s) => s.doc);
  useMachineSetups();
  const spools = spoolsOf(setupOfDesign(doc.machine.profile), doc.threads);
  const columnNeedle = needleOfThread(doc.threads.find((t) => t.id === o.thread));
  const baseNeedle = needleOfThread(doc.threads.find((t) => t.id === st.layered?.baseThread));
  const mode = modeOf(st);
  const foam = st.foam;
  const layered = st.layered;
  const setFoam = (p: Partial<FoamOptions>) => up({ foam: { ...(foam ?? defaultFoam()), ...p } });
  const setLayered = (p: Partial<LayeredOptions>) => up({ layered: { ...(layered ?? defaultLayered()), ...p } });
  return (
    <Section title="3D" defaultOpen={mode !== "none"}>
      <Row
        label="Relief"
        title="Raises the column off the fabric. Over 3D foam: sewn over a foam sheet you lay at a stop. Layered: built up from inner layers under it"
      >
        <SelectBox
          style={{ width: "100%"}}
          value={mode}
          onChange={(e) => {
            const m = e.target.value as Mode;
            up({ foam: m === "foam" ? (foam ?? defaultFoam()) : undefined, layered: m === "layered" ? (layered ?? defaultLayered()) : undefined });
          }}
        >
          <option value="none">None</option>
          <option value="foam">Over 3D foam</option>
          <option value="layered">Layered</option>
        </SelectBox>
      </Row>
      {foam && (
        <>
          <p className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">
            The machine stops first so you can lay the foam. No fill underlay: a straight-stitch contour (and a centre walk from 4 mm), a denser satin (
            {+(st.spacing / (foam.densityFactor || FOAM_DENSITY_FACTOR)).toFixed(2)} mm) and caps on the open ends. Sew it last.
          </p>
          <Row
            label="Contour passes"
            title="How often the straight-stitch outline goes round, perforating the foam so the excess tears away cleanly: 1 or 2 passes"
          >
            <Num
              value={foam.contourPasses}
              step={1}
              digits={0}
              min={1}
              max={FOAM_MAX_CONTOUR_PASSES}
              onChange={(v) => setFoam({ contourPasses: Math.min(FOAM_MAX_CONTOUR_PASSES, Math.max(1, Math.round(v))) })}
            />
          </Row>
          <Row
            label="Denser by"
            title="Divides the satin's spacing over foam so the stitches cover it fully: higher is denser. 1.45 (40–50 % heavier) is a start; check on a test stitch-out"
          >
            <Num value={foam.densityFactor} step={0.05} digits={2} min={1} max={2} unit="×" onChange={(v) => setFoam({ densityFactor: v })} />
          </Row>
          <Row label="Caps" title="Short satins across the open ends (T, L, E) on the shape's edge, so the foam doesn't stick out">
            <Toggle on={foam.caps} onChange={(v) => setFoam({ caps: v })} />
          </Row>
        </>
      )}
      {layered && (
        <>
          <p className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">
            Inner layers are made from the column by themselves: a core over its underlay, then wider layers, then the column on top. Their edges are staggered,
            so no stitch falls within 0.3 mm of one in the layer below.
          </p>
          <Row label="Inner layers" title="Inner layers under the column (2 to 4): more is higher">
            <Num
              value={layered.layers}
              step={1}
              digits={0}
              min={LAYERED3D_MIN_LAYERS}
              max={LAYERED3D_MAX_LAYERS}
              onChange={(v) => setLayered({ layers: Math.min(LAYERED3D_MAX_LAYERS, Math.max(LAYERED3D_MIN_LAYERS, Math.round(v))) })}
            />
          </Row>
          <Row label="Core zig-zag" title="Spacing of the core's zig-zag underlay: wider is higher">
            <Num
              value={layered.underlayZigzagSpacing}
              step={0.1}
              digits={1}
              min={0.5}
              max={8}
              unit="mm"
              onChange={(v) => setLayered({ underlayZigzagSpacing: v })}
            />
          </Row>
          <Row
            label="Step"
            title="How much narrower each inner layer is than the next, both sides together: at least 0.6 mm, so the edges stagger by 0.3 mm a side"
          >
            <Num
              value={layered.shrinkPerLayer}
              step={0.1}
              digits={2}
              min={0.6}
              max={3}
              unit="mm"
              onChange={(v) => setLayered({ shrinkPerLayer: Math.max(0.6, v) })}
            />
          </Row>
          <Row
            label="Inner needle"
            title="Needle for the inner layers, e.g. polyester under a metallic so the metallic only sews on top. A colour change comes before the top layer"
          >
            <SelectBox
              style={{ width: "100%"}}
              value={baseNeedle >= 0 ? String(baseNeedle) : ""}
              onChange={(e) => {
                const v = e.target.value;
                if (!v) return setLayered({ baseThread: undefined });
                const id = ensureNeedleThread(Number(v), false, false);
                setLayered({ baseThread: id ?? undefined });
              }}
            >
              <option value="">Same as the column</option>
              {spools.map((sp, i) =>
                i === columnNeedle ? null : (
                  <option key={i} value={i}>
                    Needle {i + 1} · {sp.name || sp.color.toUpperCase()}
                  </option>
                ),
              )}
            </SelectBox>
          </Row>
        </>
      )}
    </Section>
  );
}
