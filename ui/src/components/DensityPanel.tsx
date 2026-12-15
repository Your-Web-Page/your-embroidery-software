// The density map's legend: what the colours mean on this fabric, how much
// of the design is thin / normal / heavy / too dense, a readout under the
// pointer, and the places that are too dense, one after the other.

import { useState, useSyncExternalStore } from "react";
import { AlertTriangle, Check, ChevronRight } from "lucide-react";
import { classShares, CLASS_LABELS, colorAt, DENSITY_MODES, densityAt, densityHover, densityScale, THIN_BLUE, type DensityMode } from "../lib/density";
import { defaultDesignOptions } from "../lib/geometry";
import { fabricInfo } from "../lib/materials";
import { fillsStackAt } from "../lib/denseIssues";
import { useStore } from "../store";
import { focus } from "../lib/focus";
import { Btn } from "./ui";

const pct = (v: number) => (v > 0 && v < 0.005 ? "<1" : Math.round(v * 100).toString());

const MODE_TITLES: Record<DensityMode, string> = {
  coverage: "Layers of thread on the fabric — 1 layer just covers the fabric",
  holes: "Needle penetrations per mm² — high values can perforate or tear delicate fabric",
  stiffness: "Added thread weight (top + bobbin) relative to the fabric's own weight — shows where light fabric turns stiff",
};

const UNIT_TITLES: Record<DensityMode, string> = {
  coverage: "Layers of thread stacked together (1 = fabric just covered)",
  holes: "Needle holes per square millimetre",
  stiffness: "Added thread weight as a multiple of the fabric's own weight (g/m²)",
};

const ZONE_TITLES = [
  "",
  "Thin — open fill or satin where the fabric shows through",
  "OK — comfortable stitch density for this fabric",
  "Heavy — dense stitching; use proper stabiliser and watch for stiffness",
  "Too dense — exceeds safe limits for this fabric; risks thread breaks, puckering or stiff patches",
];

export function DensityLegend() {
  const on = useStore((s) => s.showDensity);
  const f = useStore((s) => s.density);
  const mode = useStore((s) => s.densityMode);
  const fabric = useStore((s) => s.doc.fabric);
  const objects = useStore((s) => s.doc.objects);
  const removeOverlaps = useStore((s) => !!s.doc.options?.removeOverlaps);
  const set = useStore((s) => s.set);
  const hover = useSyncExternalStore(densityHover.subscribe, densityHover.get);
  const [hot, setHot] = useState(-1);
  if (!on) return null;
  const scale = densityScale(mode, f?.limits ?? null);
  // the bar: the scale's colours, a little stronger than on the canvas
  const steps = 24;
  const grad = Array.from({ length: steps + 1 }, (_, k) => {
    const c = colorAt(scale, (scale.max * k) / steps);
    return `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${Math.min(1, c[3] * 1.35 + 0.08).toFixed(2)}) ${((k / steps) * 100).toFixed(1)}%`;
  }).join(",");
  const read = hover ? densityAt(f, hover) : null;
  const shares = f ? classShares(f.stats) : null;
  const spots = f?.hotspots ?? [];
  const fab = fabricInfo(fabric);
  const gsm = f?.limits?.gsm;
  // fills stacked on fills (not just meeting at their edges): Remove hidden stitches takes the layers out
  const stacked =
    !removeOverlaps &&
    spots.some((h) =>
      fillsStackAt(
        h.objects.map((i) => objects[i]).filter((o) => !!o),
        h,
      ),
    );

  const showHot = (k: number) => {
    const h = spots[k];
    if (!h) return;
    setHot(k);
    const objs = useStore.getState().doc.objects;
    focus({ ids: h.objects.map((i) => objs[i]?.id).filter((x): x is string => !!x), box: h, minSize: 16 });
  };

  return (
    <div className="density-legend" role="region" aria-label="Density map">
      <div className="dmap-head">
        <b>Density</b>
        <span className="stat" title={`Safe density limits for ${fab.label.toLowerCase()} — change the fabric preset in Design ▸ Fabric`}>
          on {fab.label.toLowerCase()}
        </span>
        <button className="mini-x" onClick={() => set({ showDensity: false })} aria-label="Hide density map" title="Hide density map (Shift+D)">
          ×
        </button>
      </div>
      <div className="seg dmap-modes">
        {DENSITY_MODES.map((m) => (
          <button key={m.id} className={mode === m.id ? "on" : ""} title={MODE_TITLES[m.id]} onClick={() => set({ densityMode: m.id })}>
            {m.label}
          </button>
        ))}
      </div>
      <div className="dmap-scale">
        {mode === "coverage" && (
          <span className="dmap-thin" title={ZONE_TITLES[1]}>
            <i style={{ background: `rgb(${THIN_BLUE.join(",")})` }} /> thin
          </span>
        )}
        <div
          className="dmap-bar"
          style={{ background: `linear-gradient(90deg, ${grad})` }}
          title="Green: OK · Amber: heavy · Red/magenta: too dense for this fabric"
        >
          {scale.ticks.map((t) => (
            <span key={t.label} className="dmap-tick" style={{ left: `${(t.v / scale.max) * 100}%` }}>
              {t.label}
            </span>
          ))}
        </div>
        <span className="stat dmap-unit" title={UNIT_TITLES[mode]}>
          {scale.unit}
        </span>
      </div>
      {shares && f!.stats.area > 0 ? (
        <div className="dmap-shares">
          <div className="dmap-stack">
            {mode === "coverage" && <i className="c-thin" style={{ width: `${shares.thin * 100}%` }} title={ZONE_TITLES[1]} />}
            <i className="c-ok" style={{ width: `${(shares.ok + (mode === "coverage" ? 0 : shares.thin)) * 100}%` }} title={ZONE_TITLES[2]} />
            <i className="c-heavy" style={{ width: `${shares.heavy * 100}%` }} title={ZONE_TITLES[3]} />
            <i className="c-risk" style={{ width: `${shares.risk * 100}%` }} title={ZONE_TITLES[4]} />
          </div>
          <span className="stat">
            {shares.thin > 0.005 && (
              <>
                <span title={ZONE_TITLES[1]}>{pct(shares.thin)}% thin</span> ·{" "}
              </>
            )}
            <span title={ZONE_TITLES[2]}>{pct(shares.ok)}% OK</span> · <span title={ZONE_TITLES[3]}>{pct(shares.heavy)}% heavy</span> ·{" "}
            <b className={shares.risk > 0 ? "lvl-error" : ""} title={ZONE_TITLES[4]}>
              {pct(shares.risk)}% too dense
            </b>
          </span>
        </div>
      ) : (
        <span className="stat">{f ? "No stitches" : "Measuring…"}</span>
      )}
      <div className="dmap-read">
        {read ? (
          <>
            <span title="Layers of thread at the cursor (1 = fabric just covered)">
              <b>{read.layers.toFixed(1)}</b> layers
            </span>
            <span title="Needle penetrations per square millimetre at the cursor">
              <b>{read.holes.toFixed(0)}</b> holes/mm²
            </span>
            <span
              title={`Thread weight added to the fabric (top + bobbin): ${read.ratio.toFixed(1)}× the fabric's weight (${fab.label.toLowerCase()} is about ${gsm ?? "?"} g/m²)`}
            >
              +<b>{read.added.toFixed(0)}</b> g/m²
            </span>
            <span className={`dmap-cls k${read.cls}`} title={ZONE_TITLES[read.cls]}>
              {CLASS_LABELS[read.cls]}
            </span>
          </>
        ) : f && f.stats.area > 0 ? (
          <span
            className="stat"
            title={`Peak coverage and needle holes across the design · average added thread weight is +${f.stats.meanAdded.toFixed(0)} g/m²${gsm ? ` (${(f.stats.meanAdded / gsm).toFixed(1)}× ${fab.label.toLowerCase()})` : ""}`}
          >
            Peak {f.stats.maxLayers.toFixed(1)} layers · {f.stats.maxHoles.toFixed(0)} holes/mm² · +{f.stats.meanAdded.toFixed(0)} g/m² avg · Hover canvas to
            inspect
          </span>
        ) : null}
      </div>
      {f && f.stats.area > 0 && (
        <div className={`dmap-hot ${spots.length ? "bad" : "good"}`}>
          {spots.length ? (
            <>
              <AlertTriangle size={13} />
              <span>
                {spots.length} place{spots.length === 1 ? "" : "s"} too dense for {fab.label.toLowerCase()}
                {hot >= 0 && spots[hot] && (
                  <span className="stat">
                    {" "}
                    · {hot + 1}/{spots.length}:{" "}
                    {spots[hot].objects
                      .map((i) => objects[i]?.name)
                      .filter(Boolean)
                      .slice(0, 3)
                      .join(", ")}
                  </span>
                )}
                {!stacked && <span className="stat"> — widen row spacing, lighten underlay or raise Min. stitch</span>}
              </span>
              {stacked && (
                <Btn
                  variant="primary"
                  size="small"
                  title="Fills overlap here — trim away stitches hidden beneath objects on top to reduce bulk"
                  onClick={() => useStore.getState().commit((d) => ({ ...d, options: { ...(d.options ?? defaultDesignOptions()), removeOverlaps: true } }))}
                >
                  Remove hidden stitches
                </Btn>
              )}
              <Btn size="small" onClick={() => showHot((hot + 1) % spots.length)} title="Zoom to the next dense spot and select the objects stitching there">
                {hot < 0 ? "Show" : "Next"} <ChevronRight size={12} />
              </Btn>
            </>
          ) : (
            <>
              <Check size={13} />
              <span>All stitches are within safe limits for {fab.label.toLowerCase()}</span>
            </>
          )}
        </div>
      )}
    </div>
  );
}
