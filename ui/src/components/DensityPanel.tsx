// The density map's legend: what the colours mean on this fabric, how much
// of the design is thin / normal / heavy / too dense, a readout under the
// pointer, and the places that are too dense, one after the other.

import { Check, ChevronRight, TriangleExclamation as AlertTriangle, Xmark as X } from "@gravity-ui/icons";
import { useState, useSyncExternalStore } from "react";
import { classShares, CLASS_LABELS, colorAt, DENSITY_MODES, densityAt, densityHover, densityScale, THIN_BLUE, type DensityMode } from "../lib/density";
import { defaultDesignOptions } from "../lib/geometry";
import { fabricInfo } from "../lib/materials";
import { fillsStackAt } from "../lib/denseIssues";
import { useStore } from "../store";
import { focus } from "../lib/focus";
import { Btn, Seg } from "./ui";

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

// density readouts and class chips
const STAT = "text-[var(--muted)] text-[length:var(--fs-sm)] tabular-nums";
const CLS_BG = ["", "bg-[var(--mark-blue)]", "bg-[var(--mark-green-strong)]", "bg-[var(--mark-amber-strong)]", "bg-[var(--mark-red-strong)]"];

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
    <div
      className="absolute left-[calc(var(--sp-unit)*8.5)] bottom-3 box-border flex max-h-[calc(100%-64px)] w-[calc(var(--sp-unit)*75)] max-w-[calc(100%-46px)] flex-col gap-2 overflow-y-auto rounded-[var(--r-lg)] border border-[var(--border)] bg-[var(--overlay)] px-3 py-2.5 text-[length:var(--fs-sm)] text-[var(--overlay-foreground)] shadow-[var(--shadow-md)]"
      role="region"
      aria-label="Density map"
    >
      <div className="flex items-baseline gap-1.5">
        <b>Density</b>
        <span className={`${STAT} whitespace-normal`} title={`Safe density limits for ${fab.label.toLowerCase()} — change the fabric preset in Design ▸ Fabric`}>
          on {fab.label.toLowerCase()}
        </span>
        <Btn variant="subtle" size="small" iconOnly className="ml-auto shrink-0" onClick={() => set({ showDensity: false })} aria-label="Hide density map" title="Hide density map (Shift+D)">
          <X width={13} height={13} />
        </Btn>
      </div>
      <Seg
        value={mode}
        onChange={(v) => set({ densityMode: v as DensityMode })}
        label="Density map mode"
        options={DENSITY_MODES.map((m) => [m.id, m.label, MODE_TITLES[m.id]] as const)}
      />
      <div className="flex items-center gap-2 pb-3">
        {mode === "coverage" && (
          <span className="inline-flex items-center gap-1 text-[var(--muted)]" title={ZONE_TITLES[1]}>
            <i className="size-2.5 rounded-[var(--r-2xs)]" style={{ background: `rgb(${THIN_BLUE.join(",")})`}} /> thin
          </span>
        )}
        <div
          className="relative h-2 flex-1 rounded-[var(--r-sm)] shadow-[inset_0_0_0_1px_var(--border)]"
          style={{ background: `linear-gradient(90deg, ${grad})`}}
          title="Green: OK · Amber: heavy · Red/magenta: too dense for this fabric"
        >
          {scale.ticks.map((t) => (
            <span
              key={t.label}
              className="absolute top-[var(--sp-2-5)] -translate-x-1/2 text-[length:var(--fs-xs)] tabular-nums text-[var(--muted)]"
              style={{ left: `${(t.v / scale.max) * 100}%`}}
            >
              <span aria-hidden="true" className="absolute top-[-12px] left-1/2 h-[var(--sp-2-5)] w-px -translate-x-1/2 bg-[var(--text)] opacity-45" />
              {t.label}
            </span>
          ))}
        </div>
        <span className={`${STAT} whitespace-nowrap`} title={UNIT_TITLES[mode]}>
          {scale.unit}
        </span>
      </div>
      {shares && f!.stats.area > 0 ? (
        <div className="flex flex-col gap-1">
          <div className="flex h-1.5 overflow-hidden rounded-[var(--r-xs)] bg-[var(--bg-2)]">
            {mode === "coverage" && <i className="block h-full bg-[var(--mark-blue)]" style={{ width: `${shares.thin * 100}%`}} title={ZONE_TITLES[1]} />}
            <i className="block h-full bg-[var(--mark-green)]" style={{ width: `${(shares.ok + (mode === "coverage" ? 0 : shares.thin)) * 100}%`}} title={ZONE_TITLES[2]} />
            <i className="block h-full bg-[var(--mark-amber)]" style={{ width: `${shares.heavy * 100}%`}} title={ZONE_TITLES[3]} />
            <i className="block h-full bg-[var(--mark-red)]" style={{ width: `${shares.risk * 100}%`}} title={ZONE_TITLES[4]} />
          </div>
          <span className={`${STAT} whitespace-normal`}>
            {shares.thin > 0.005 && (
              <>
                <span title={ZONE_TITLES[1]}>{pct(shares.thin)}% thin</span> ·{" "}
              </>
            )}
            <span title={ZONE_TITLES[2]}>{pct(shares.ok)}% OK</span> · <span title={ZONE_TITLES[3]}>{pct(shares.heavy)}% heavy</span> ·{" "}
            <b className={shares.risk > 0 ? "text-[var(--danger-text)]" : ""} title={ZONE_TITLES[4]}>
              {pct(shares.risk)}% too dense
            </b>
          </span>
        </div>
      ) : (
        <span className={`${STAT} whitespace-normal`}>{f ? "No stitches" : "Measuring…"}</span>
      )}
      <div className="flex min-h-[calc(var(--sp-unit)*4.25)] flex-wrap items-center gap-x-2.5 gap-y-1 tabular-nums text-[var(--muted)]">
        {read ? (
          <>
            <span title="Layers of thread at the cursor (1 = fabric just covered)">
              <b className="text-[var(--text)]">{read.layers.toFixed(1)}</b> layers
            </span>
            <span title="Needle penetrations per square millimetre at the cursor">
              <b className="text-[var(--text)]">{read.holes.toFixed(0)}</b> holes/mm²
            </span>
            <span
              title={`Thread weight added to the fabric (top + bobbin): ${read.ratio.toFixed(1)}× the fabric's weight (${fab.label.toLowerCase()} is about ${gsm ?? "?"} g/m²)`}
            >
              +<b className="text-[var(--text)]">{read.added.toFixed(0)}</b> g/m²
            </span>
            <span
              className={`ml-auto rounded-[var(--r-md)] px-1.5 text-[length:var(--fs-xs)] font-semibold text-[var(--on-solid)] ${CLS_BG[read.cls]}`}
              title={ZONE_TITLES[read.cls]}
            >
              {CLASS_LABELS[read.cls]}
            </span>
          </>
        ) : f && f.stats.area > 0 ? (
          <span
            className={`${STAT} whitespace-normal`}
            title={`Peak coverage and needle holes across the design · average added thread weight is +${f.stats.meanAdded.toFixed(0)} g/m²${gsm ? ` (${(f.stats.meanAdded / gsm).toFixed(1)}× ${fab.label.toLowerCase()})` : ""}`}
          >
            Peak {f.stats.maxLayers.toFixed(1)} layers · {f.stats.maxHoles.toFixed(0)} holes/mm² · +{f.stats.meanAdded.toFixed(0)} g/m² avg · Hover canvas to
            inspect
          </span>
        ) : null}
      </div>
      {f && f.stats.area > 0 && (
        <div className={`flex flex-wrap items-center gap-1.5 border-t border-[var(--border)] pt-2 ${spots.length ? "" : "text-[var(--muted)]"}`}>
          {spots.length ? (
            <>
              <AlertTriangle width={13} height={13} className="shrink-0 text-[var(--mark-red-strong)]" />
              <span className="min-w-0 flex-1 basis-[150px]">
                {spots.length} place{spots.length === 1 ? "" : "s"} too dense for {fab.label.toLowerCase()}
                {hot >= 0 && spots[hot] && (
                  <span className={`${STAT} whitespace-normal`}>
                    {" "}
                    · {hot + 1}/{spots.length}:{" "}
                    {spots[hot].objects
                      .map((i) => objects[i]?.name)
                      .filter(Boolean)
                      .slice(0, 3)
                      .join(", ")}
                  </span>
                )}
                {!stacked && <span className={`${STAT} whitespace-normal`}> — widen row spacing, lighten underlay or raise Min. stitch</span>}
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
              <Btn size="small" className="gap-0.5" onClick={() => showHot((hot + 1) % spots.length)} title="Zoom to the next dense spot and select the objects stitching there">
                {hot < 0 ? "Show" : "Next"} <ChevronRight width={12} height={12} />
              </Btn>
            </>
          ) : (
            <>
              <Check width={13} height={13} className="shrink-0 text-[var(--mark-green-strong)]" />
              <span className="min-w-0 flex-1 basis-[150px]">All stitches are within safe limits for {fab.label.toLowerCase()}</span>
            </>
          )}
        </div>
      )}
    </div>
  );
}
