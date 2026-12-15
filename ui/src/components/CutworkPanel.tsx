// Cutwork: split cut lines for cutwork needles (knives that each cut in a
// range of directions). The needle ranges and colours are remembered.

import { useState } from "react";
import { CUTWORK_SECTORS, cutworkSegmentation, type CutworkSector } from "../lib/cutwork";
import { useStore } from "../store";
import type { DesignObject } from "../types";
import { Num, Row, Section, Toggle, Btn } from "./ui";
import { loadMerged, safeSetItem } from "../lib/storage";

const KEY = "yes.cutwork";

export function cutworkSettings(): { sectors: CutworkSector[]; sortByNeedle: boolean; keepOriginals: boolean } {
  return loadMerged(KEY, { sectors: CUTWORK_SECTORS, sortByNeedle: true, keepOriginals: false });
}

/** Split the selected lines for the cutwork needles. */
export function runCutwork(ids: string[]) {
  const s = useStore.getState();
  const o = cutworkSettings();
  if (!o.sectors.some((sec) => sec.start !== sec.end)) {
    s.toast("All cutwork needles are off — set different start and end angles for at least one needle", "info");
    return;
  }
  const before = s.doc.objects.length;
  const removed = o.keepOriginals ? 0 : s.doc.objects.filter((x) => ids.includes(x.id) && x.paths.length).length;
  s.commit((d) => cutworkSegmentation(d, ids, o.sectors, o));
  const made = useStore.getState().doc.objects.length - before + removed;
  if (made <= 0) {
    s.toast("No cutwork pieces created — check that the needle angle ranges cover the selected lines", "info");
    return;
  }
  s.toast(`Cutwork: ${made} piece${made === 1 ? "" : "s"}, one colour per needle`, "success");
}

export function CutworkSection({ o }: { o: DesignObject }) {
  const selection = useStore((s) => s.selection);
  const [cfg, setCfg] = useState(cutworkSettings);
  const save = (next: typeof cfg) => {
    setCfg(next);
    safeSetItem(KEY, JSON.stringify(next));
  };
  const setSector = (i: number, patch: Partial<CutworkSector>) => save({ ...cfg, sectors: cfg.sectors.map((s, k) => (k === i ? { ...s, ...patch } : s)) });
  if (o.stitch.type !== "running" || o.stitch.ripple) return null;
  const needle = o.stitch.cutworkNeedle;
  const targetIds = selection.length ? selection : [o.id];
  const count = targetIds.length;
  const activeNeedles = cfg.sectors.filter((s) => s.start !== s.end).length;
  const splitTitle = !activeNeedles
    ? "Enable at least one needle by giving it different start and end angles"
    : `${
        cfg.keepOriginals
          ? "Split by cut direction into one colour per knife — keeps the original line hidden"
          : "Replaces the selected lines with cutwork pieces (turn on Keep original to keep a hidden copy; Undo restores them)"
      }${needle ? `\nNote: this line is already a cutwork piece for needle ${needle}` : ""}`;
  return (
    <Section title="Cutwork" defaultOpen={!!needle}>
      {needle ? (
        <p className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]" style={{ margin: "var(--sp-0-5) 0 var(--sp-1-5)"}}>
          Already a cutwork piece for needle {needle}. Splitting it again will subdivide it further — use Undo or re-split the hidden original instead.
        </p>
      ) : (
        <p className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]" style={{ margin: "var(--sp-0-5) 0 var(--sp-1-5)"}}>
          Split cut lines by direction for cutwork knives — each needle cuts its own range of angles, using separate colours so the machine pauses for knife
          swaps.
        </p>
      )}
      {cfg.sectors.map((s, i) => {
        const off = s.start === s.end;
        return (
          <Row
            key={i}
            label={`Needle ${i + 1}`}
            title={
              off
                ? "Needle disabled (start angle equals end angle) — change either angle to include this knife"
                : "Angle range this knife cuts (0–180°). Overlapping ranges overlap pieces cleanly; equal start and end disables the needle"
            }
          >
            <span className="flex min-w-0 flex-wrap items-center gap-x-[var(--sp-1-5)] gap-y-[var(--sp-1)]" style={off ? { opacity: 0.45 } : undefined}>
              <input
                type="color"
                value={s.color}
                aria-label={`Needle ${i + 1} colour`}
                title="Colour assigned to this needle — machines use colour changes to pause so you can swap cutwork knives"
                onChange={(e) => setSector(i, { color: e.target.value })}
              />
              <span title="Start angle (0–180°) of this knife's cutting range">
                <Num value={s.start} step={1} min={0} max={180} digits={0} unit="°" onChange={(v) => setSector(i, { start: Math.round(v) })} />
              </span>
              <span className="whitespace-nowrap text-[length:var(--fs-sm)] tabular-nums text-[var(--muted)]">to</span>
              <span title="End angle (0–180°) of this knife's cutting range — smaller than start wraps past 180°">
                <Num value={s.end} step={1} min={0} max={180} digits={0} unit="°" onChange={(v) => setSector(i, { end: Math.round(v) })} />
              </span>
              {off && (
                <span className="whitespace-nowrap text-[length:var(--fs-sm)] tabular-nums text-[var(--muted)]" title="Start equals end — this needle is skipped">
                  off
                </span>
              )}
            </span>
          </Row>
        );
      })}
      <Row label="Group by needle" title="Cut every piece for one knife before switching to the next — minimises knife swaps at the machine">
        <Toggle on={cfg.sortByNeedle} onChange={(v) => save({ ...cfg, sortByNeedle: v })} />
      </Row>
      <Row label="Keep original" title="Keep a hidden copy of the original line so you can adjust needle angles and split it again">
        <Toggle on={cfg.keepOriginals} onChange={(v) => save({ ...cfg, keepOriginals: v })} />
      </Row>
      <Btn size="small" disabled={!activeNeedles} title={splitTitle} onClick={() => runCutwork(targetIds)}>
        {count === 1 ? "Split line for cutwork" : `Split ${count} lines for cutwork`}
      </Btn>
    </Section>
  );
}
