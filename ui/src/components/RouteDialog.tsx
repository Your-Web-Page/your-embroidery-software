// Routing (auto-route running stitch, auto-route satin columns, out-and-back
// redwork, jump to running stitch): one dialog with the options of each; the
// quick buttons in the context bar run with the options remembered here.

import {  } from "@gravity-ui/icons";
import type { IconType } from "../icons/iconTypes";
import { Jump, StitchRunning, StitchSatin } from "../icons/stitch";
import { useMemo, useState } from "react";
import { autoRouteSatins, autoRouteSelection, autoSatinOptions, jumpsToStrokes, setAutoSatinOptions } from "../lib/autoRoute";
import { useStore } from "../store";
import { Dialog, Num, Row, Toggle, Btn } from "./ui";
import { loadMerged, safeSetItem } from "../lib/storage";

export type RouteTab = "running" | "satin" | "jumps";
let pendingTab: RouteTab | null = null;

/** Open the route dialog on one of its tabs. */
export function openRoute(tab: RouteTab) {
  pendingTab = tab;
  useStore.getState().setDialog("route");
}

const KEY = "yes.route";
interface RouteOptions {
  redwork: boolean;
  jumpMin: number;
  jumpMax: number;
}
const DEFAULTS: RouteOptions = { redwork: false, jumpMin: 1, jumpMax: 15 };
export function routeOptions(): RouteOptions {
  return loadMerged(KEY, DEFAULTS);
}

const TAB_ICONS: Record<RouteTab, IconType> = { running: StitchRunning, satin: StitchSatin, jumps: Jump };
const TABS: [RouteTab, string, string][] = [
  ["running", "Running stitch", "Joins selected running-stitch lines into one continuous path, retracing lines where needed instead of jumping"],
  ["satin", "Satin columns", "Orders and splits selected satin columns into one smooth path, hiding travel stitches underneath instead of jumping"],
  ["jumps", "Jumps", "Replaces short jump threads between objects of the same colour with stitched running lines"],
];

function TabButton({ id, label, title, on, onClick }: { id: RouteTab; label: string; title: string; on: boolean; onClick: () => void }) {
  const Icon = TAB_ICONS[id];
  return (
    <Btn type="button" variant={on ? "primary" : "secondary"} size="small" className="flex-1 gap-1" title={title} onClick={onClick}>
      <Icon width={13} height={13} /> {label}
    </Btn>
  );
}

export function RouteDialog({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<RouteTab>(() => {
    const t = pendingTab ?? "running";
    pendingTab = null;
    return t;
  });
  const [o, setO] = useState(routeOptions);
  const [satin, setSatin] = useState(autoSatinOptions);
  const selection = useStore((s) => s.selection);
  const objects = useStore((s) => s.doc.objects);
  const hasStitches = useStore((s) => (s.plan?.stats.stitches ?? 0) > 0);
  const counts = useMemo(() => {
    const sel = new Set(selection);
    let running = 0;
    let satins = 0;
    for (const obj of objects) {
      if (!sel.has(obj.id)) continue;
      if (obj.stitch.type === "running" && !obj.stitch.ripple) running++;
      else if (obj.stitch.type === "satin") satins++;
    }
    return { total: selection.length, running, satins };
  }, [selection, objects]);

  const canRun = tab === "running" ? counts.running > 0 : tab === "satin" ? counts.satins > 0 : hasStitches;
  const disabledReason =
    tab === "running"
      ? "Select one or more running-stitch lines on the canvas first"
      : tab === "satin"
        ? "Select one or more satin columns on the canvas first"
        : "The design has no stitches yet";

  const set = (p: Partial<RouteOptions>) =>
    setO((v) => {
      const next = { ...v, ...p };
      safeSetItem(KEY, JSON.stringify(next));
      return next;
    });
  const flip = (k: keyof typeof satin) => {
    const next = { ...satin, [k]: !satin[k] };
    setSatin(next);
    setAutoSatinOptions(next);
  };
  const run = () => {
    const err = tab === "running" ? autoRouteSelection(o.redwork) : tab === "satin" ? autoRouteSatins() : jumpsToStrokes(o.jumpMin, o.jumpMax);
    if (err) return useStore.getState().toast(err, "error");
    onClose();
  };
  return (
    <Dialog
      title="Route"
      onClose={onClose}
      footer={
        <>
          <div className="flex-1" />
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn
            variant="primary"
            disabled={!canRun}
            title={
              canRun
                ? tab === "jumps"
                  ? "Convert qualifying jumps into running-stitch lines"
                  : "Route the selected objects into a continuous path"
                : disabledReason
            }
            onClick={run}
          >
            {tab === "jumps" ? "Convert jumps" : "Route"}
          </Btn>
        </>
      }
    >
      <div className="mb-2.5 flex w-full gap-1">
        {TABS.map(([id, label, title]) => (
          <TabButton key={id} id={id} label={label} title={title} on={tab === id} onClick={() => setTab(id)} />
        ))}
      </div>
      {tab === "running" && (
        <>
          {counts.running === 0 ? (
            <p className="text-[length:var(--fs-sm)] leading-normal text-[var(--warning-text)]">Select one or more running-stitch lines first.</p>
          ) : (
            <p className="text-[length:var(--fs-sm)] leading-normal text-[var(--muted)]">
              <b>{counts.running}</b> running-stitch line{counts.running === 1 ? "" : "s"} selected.
            </p>
          )}
          <Row label="Out and back" title="Redwork style: sews every line twice, once in each direction — finishes back at the start with no jump stitches">
            <Toggle on={o.redwork} onChange={(v) => set({ redwork: v })} />
          </Row>
          <p className="text-[length:var(--fs-sm)] leading-normal text-[var(--muted)]">
            {o.redwork
              ? "Every line is sewn out and back so the stitching ends where it began, giving an even double-line look with no jumps."
              : "Joins connected lines into as few paths as possible — where the route must backtrack, it sews over a line twice instead of jumping."}
          </p>
        </>
      )}
      {tab === "satin" && (
        <>
          {counts.satins === 0 ? (
            <p className="text-[length:var(--fs-sm)] leading-normal text-[var(--warning-text)]">Select one or more satin columns first.</p>
          ) : (
            <p className="text-[length:var(--fs-sm)] leading-normal text-[var(--muted)]">
              <b>{counts.satins}</b> satin column{counts.satins === 1 ? "" : "s"}
              {counts.running ? ` and ${counts.running} guide line${counts.running === 1 ? "" : "s"}` : ""} selected.
            </p>
          )}
          <Row label="Trim" title="Cut the thread between parts that don't touch instead of leaving a jump stitch">
            <Toggle on={satin.trim} onChange={() => flip("trim")} />
          </Row>
          <Row label="Keep order" title="Keep your current sewing order — only split columns and add hidden travel stitches underneath">
            <Toggle on={satin.preserveOrder} onChange={() => flip("preserveOrder")} />
          </Row>
          <Row label="Keep originals" title="Keep your original satin columns hidden in Layers so you can edit them later">
            <Toggle on={satin.keepOriginals} onChange={() => flip("keepOriginals")} />
          </Row>
          <p className="text-[length:var(--fs-sm)] leading-normal text-[var(--muted)]">
            Hidden running stitches run underneath the satin to connect parts without jumps. Include running lines in your selection to guide where travel
            stitches may go.
          </p>
        </>
      )}
      {tab === "jumps" && (
        <>
          {!hasStitches && <p className="text-[length:var(--fs-sm)] leading-normal text-[var(--warning-text)]">The design has no stitches yet.</p>}
          <Row label="Shortest" title="Jumps shorter than this stay as jumps — the machine sews across them without trimming">
            <Num value={o.jumpMin} unit="mm" step={0.5} min={0} max={o.jumpMax} onChange={(v) => set({ jumpMin: v })} />
          </Row>
          <Row label="Longest" title="Jumps longer than this stay as jumps so the machine trims them instead of stitching across open fabric">
            <Num value={o.jumpMax} unit="mm" step={1} min={o.jumpMin} max={100} onChange={(v) => set({ jumpMax: v })} />
          </Row>
          <p className="text-[length:var(--fs-sm)] leading-normal text-[var(--muted)]">
            {counts.total > 0
              ? `Checking ${counts.total} selected object${counts.total === 1 ? "" : "s"} — only jumps within the same colour.`
              : "Checking across the whole design (select objects to limit it) — only jumps within the same colour."}
          </p>
        </>
      )}
    </Dialog>
  );
}
