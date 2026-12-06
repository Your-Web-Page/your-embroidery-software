// Export: DST only, with the design's machine and frame, origination, stops,
// repeats and the pre-flight checks. Imports remain broad; this dialog writes
// exactly one machine format.

import { AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
import { exportStitchFile } from "../lib/exportFiles";
import { dstFileName, EXPORT_FORMAT, EXPORT_FORMAT_HINT, EXPORT_FORMAT_LABEL, EXPORT_FORMAT_NOTE } from "../lib/exportPolicy";
import { RepeatOptions, StopPositionChoice } from "./ExportExtras";
import { SendToMachinePanel } from "./SendToMachinePanel";
import { useEffect, useMemo, useState } from "react";
import { engine } from "../engine/client";
import { defaultDesignOptions, objectBounds, objectBoundsCached, unionBoxes } from "../lib/geometry";
import { cleanFileName, exportChecks, MACHINES, machineById, pickFrame, presetById, type CheckLevel, type OvalReach } from "../lib/machines";
import { fieldRadius, hoopRadius, inHoop, ovalNorm } from "../lib/materials";
import { useStore } from "../store";
import { FLAG, type ExportOptions, type MachineColorInfo, type PlanData } from "../types";
import { Btn, Dialog, fmtTime, Num, SelectBox, TextInput } from "./ui";
import { FrameButtons, MachineOptions } from "./MachineOptions";
import { cutterOf } from "../lib/cuts";
import { AnchorGrid } from "./AnchorGrid";

export function ExportDialog({ onClose }: { onClose: () => void }) {
  const doc = useStore((s) => s.doc);
  const plan = useStore((s) => s.plan);
  const stats = plan?.stats;
  // oval / round frames: how far the stitches reach, the design centred in the frame
  const reach = useMemo<OvalReach | undefined>(() => {
    if (!plan || !plan.flags.length) return undefined;
    const { coords, flags } = plan;
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < flags.length; i++) {
      if (flags[i] & (FLAG.COLOR_CHANGE | FLAG.TRIM | FLAG.STOP | FLAG.END)) continue;
      const [x, y] = [coords[2 * i], coords[2 * i + 1]];
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2];
    return (w, h) => {
      let m = 0;
      for (let i = 0; i < flags.length; i++) {
        if (flags[i] & (FLAG.COLOR_CHANGE | FLAG.TRIM | FLAG.STOP | FLAG.END)) continue;
        m = Math.max(m, ovalNorm(cx, cy, w, h, coords[2 * i], coords[2 * i + 1]));
      }
      return m;
    };
  }, [plan]);
  // the design's machine and hoop (Design ▸ Machine): one value, changed here or there
  const machine = machineById(MACHINES.some((m) => m.id === doc.machine.profile) ? doc.machine.profile! : "doc");
  const sameHoop = (f: { width: number; height: number; radius?: number; shape?: "rect" | "oval" }) =>
    doc.hoop.width === f.width && doc.hoop.height === f.height && Math.abs(hoopRadius(doc.hoop) - hoopRadius(f)) < 0.5;
  const [name, setName] = useState(doc.name || "design");
  const [colours, setColours] = useState<MachineColorInfo[] | null>(null);
  // repeats: next to each other with a 5 mm gap by default
  const [repeat, setRepeat] = useState<ExportOptions>(() => ({
    xRepeats: 1,
    yRepeats: 1,
    xSpacing: Math.ceil((stats?.width ?? 95) + 5),
    ySpacing: Math.ceil((stats?.height ?? 95) + 5),
  }));
  const hasStitches = !!stats?.stitches;
  const copies = (repeat.xRepeats ?? 1) * (repeat.yRepeats ?? 1);
  const opts = useMemo<ExportOptions>(() => ({ ...repeat }), [repeat]);
  // what the machine will show for each colour block
  useEffect(() => {
    let live = true;
    setColours(null);
    if (!stats?.stitches) return;
    engine
      .machineColors(doc)
      .then((c) => live && setColours(c))
      .catch(() => live && setColours([]));
    return () => {
      live = false;
    };
  }, [doc, stats?.stitches]);

  const box = unionBoxes(doc.objects.filter((o) => o.visible).map(objectBounds));
  const outsideHoop =
    !!box &&
    (box.x < -0.5 ||
      box.y < -0.5 ||
      box.x + box.w > doc.hoop.width + 0.5 ||
      box.y + box.h > doc.hoop.height + 0.5 ||
      (fieldRadius(doc.hoop) > 0 &&
        !!plan &&
        (() => {
          const { coords, flags } = plan;
          for (let i = 0; i < flags.length; i++)
            if (!(flags[i] & (FLAG.COLOR_CHANGE | FLAG.TRIM | FLAG.STOP | FLAG.END)) && !inHoop(doc.hoop, coords[2 * i], coords[2 * i + 1], 0.5)) return true;
          return false;
        })()));
  const fileName = cleanFileName(name, machine.fileNames);
  const saveName = dstFileName(fileName);
  // the plan as it goes into the file (long stitches split at the machine's
  // limit, repeats, frame out on stops): its numbers are the file's
  const [filePlan, setFilePlan] = useState<{ key: string; plan: PlanData } | null>(null);
  const fileKey = JSON.stringify(repeat);
  useEffect(() => {
    let live = true;
    if (!stats?.stitches) return;
    const t = setTimeout(() => {
      engine
        .exportPlan(doc, repeat)
        .then((p) => live && setFilePlan({ key: fileKey, plan: p }))
        .catch(() => live && setFilePlan(null));
    }, 120);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [doc, repeat, fileKey, stats?.stitches]);
  const exported = filePlan && filePlan.key === fileKey ? filePlan.plan : null;
  // until it is there: the editor's plan (with repeats, an estimate — each copy
  // sews every colour block, colour changes stay as they are)
  const fileStats =
    exported?.stats ??
    (stats && copies > 1
      ? {
          ...stats,
          stitches: stats.stitches * copies,
          width: stats.width + ((repeat.xRepeats ?? 1) - 1) * Math.abs(repeat.xSpacing ?? 100),
          height: stats.height + ((repeat.yRepeats ?? 1) - 1) * Math.abs(repeat.ySpacing ?? 100),
          trims: stats.trims * copies + (copies - 1) * (stats.colorChanges + 1),
          seconds:
            (stats.seconds - stats.colorChanges * (doc.machine.colorChangeSeconds ?? 0)) * copies +
            stats.colorChanges * (doc.machine.colorChangeSeconds ?? 0) +
            (copies - 1) * (stats.colorChanges + 1) * (doc.machine.trimSeconds ?? 0),
        }
      : stats);
  // the chosen frame, else the smallest that fits the design (with its repeats)
  const frame = machine.frames.find(sameHoop) ?? pickFrame(machine, fileStats, copies === 1 ? reach : undefined) ?? null;
  const checks = exportChecks({
    machine,
    frame,
    stats: fileStats,
    hoop: doc.hoop,
    outsideHoop: outsideHoop && copies === 1,
    reach: copies === 1 ? reach : undefined,
    cuts: exported || plan ? { cutter: cutterOf(doc.machine), uncut: exported ? (exported.uncut?.count ?? 0) : (plan!.uncut?.count ?? 0) * copies } : undefined,
  });
  const errors = checks.filter((c) => c.level === "error").length;
  const warnings = checks.filter((c) => c.level === "warn").length;
  const exportDisabled = !hasStitches;
  const exportTitle = !hasStitches
    ? "Add stitched objects to the design before exporting"
    : errors
      ? "The machine will probably reject this file — review the problems on the right"
      : undefined;
  /** The design's machine: its preset sets the stitch-out and time values too (as in Design ▸ Machine). */
  const pickMachine = (id: string) => {
    const p = presetById(id);
    // the preset's values over the design's own (lock stitches and the rest
    // stay); a preset without a cutter clears the old one
    useStore.getState().commit((d) => ({
      ...d,
      machine: p ? { ...d.machine, cutter: undefined, cutOver: undefined, ...p.values, profile: p.id } : { ...d.machine, profile: undefined },
    }));
  };
  /** A frame of the machine as the design's hoop. */
  const pickHoop = (f: { name: string; width: number; height: number; radius?: number; shape?: "rect" | "oval" }) =>
    useStore.getState().commit((d) => ({
      ...d,
      hoop: {
        name: `${machine.brand} ${f.name}`.trim(),
        width: f.width,
        height: f.height,
        ...(f.radius != null ? { radius: f.radius } : {}),
        ...(f.shape ? { shape: f.shape } : {}),
      },
    }));
  const doExport = () => {
    onClose();
    void exportStitchFile(opts, fileName);
  };
  const icon = (l: CheckLevel) => (l === "ok" ? <CheckCircle2 size={15} /> : l === "warn" ? <AlertTriangle size={15} /> : <XCircle size={15} />);

  return (
    <Dialog
      live
      wide
      title="Export"
      onClose={onClose}
      footer={
        <>
          <span className={`xp-verdict ${errors ? "error" : warnings ? "warn" : "ok"}`}>
            {icon(errors ? "error" : warnings ? "warn" : "ok")}
            {errors ? `${errors} problem${errors === 1 ? "" : "s"}` : warnings ? `${warnings} note${warnings === 1 ? "" : "s"}` : "Ready for the machine"}
          </span>
          <div className="spacer" />
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn variant="primary" className={errors ? "danger" : ""} disabled={exportDisabled} onClick={doExport} title={exportTitle}>
            {errors ? "Export anyway" : `Export ${saveName}`}
          </Btn>
        </>
      }
    >
      <div className="xp">
        <div className="xp-side">
          <section className="xp-sec">
            <h4>Machine</h4>
            <SelectBox value={machine.id} onChange={(e) => pickMachine(e.target.value)} title={`${machine.models} — the design's machine (Design ▸ Machine)`}>
              <MachineOptions />
            </SelectBox>
            <p className="hint xp-models" title={machine.models}>
              {machine.models}
            </p>
            {machine.frames.length > 0 && <FrameButtons frames={machine.frames} isOn={(f) => sameHoop(f)} onPick={pickHoop} />}
          </section>

          {hasStitches && (
            <section className="xp-sec">
              <OriginChoice />
            </section>
          )}

          {hasStitches && (
            <section className="xp-sec">
              <StopPositionChoice stops={stats?.stops ?? 0} />
            </section>
          )}

          <section className="xp-sec">
            <h4>Format</h4>
            <div className="xp-format-one" title={EXPORT_FORMAT_HINT}>
              <b>{EXPORT_FORMAT_LABEL}</b>
              <span>{EXPORT_FORMAT_HINT}</span>
            </div>
            <p className="hint">{EXPORT_FORMAT_NOTE}</p>
          </section>

          <section className="xp-sec">
            <h4>File</h4>
            <label className="xp-name">
              <TextInput value={name} onChange={(e) => setName(e.target.value)} spellCheck={false} aria-label="Export file name" />
              <span className="stat">.{EXPORT_FORMAT}</span>
            </label>
            {fileName !== name.trim() && (
              <p className="hint">
                Saved as “{saveName}”
                {machine.fileNames === "brother" ? " — Brother machines hide files with spaces or special characters" : ""}
              </p>
            )}
            {hasStitches && <RepeatOptions opts={repeat} set={setRepeat} width={stats?.width ?? 0} height={stats?.height ?? 0} />}
          </section>
        </div>

        <div className="xp-main">
          {fileStats && (
            <div className="stats-grid">
              <div className="stat-card">
                <div className="v">{fileStats.stitches.toLocaleString()}</div>
                <div className="k">stitches{copies > 1 ? ` · ${copies} copies` : ""}</div>
              </div>
              <div className="stat-card">
                <div className="v">{fileStats.colorChanges + (fileStats.stitches ? 1 : 0)}</div>
                <div className="k">colours · {fileStats.trims} trims</div>
              </div>
              <div className="stat-card">
                <div className="v">
                  {fileStats.width.toFixed(0)} × {fileStats.height.toFixed(0)}
                </div>
                <div className="k">mm</div>
              </div>
              <div className="stat-card" title={`Estimated sew time at ${doc.machine.spm} stitches per minute (Design ▸ Time estimates)`}>
                <div className="v">{fmtTime(fileStats.seconds)}</div>
                <div className="k">at {doc.machine.spm} stitches/min</div>
              </div>
            </div>
          )}
          <div className="xp-checks">
            {checks.map((c) => (
              <div key={c.id} className={`xp-check ${c.level}`}>
                {icon(c.level)}
                <div>
                  <b>{c.title}</b>
                  <span>{c.detail}</span>
                </div>
              </div>
            ))}
          </div>
          {colours && colours.length > 0 && <MachineColours colours={colours} />}
          <section className="xp-sec xp-send">
            <h4>Send to machine</h4>
            <SendToMachinePanel name={saveName} opts={opts} />
          </section>
        </div>
      </div>
    </Dialog>
  );
}

/** DST carries stitches and colour changes but no thread colours: the order to load them. */
function MachineColours({ colours }: { colours: MachineColorInfo[] }) {
  return (
    <div className="exp-colours">
      <div className="exp-colours-head">
        <b>Colour sequence on the machine</b>
        <span className="stat">DST stores no thread colours: the machine stops at every change — load the threads in this order.</span>
      </div>
      <div className="exp-colours-list">
        {colours.map((c) => (
          <div key={c.block} className="exp-colour">
            <span className="ec-n">{c.block + 1}</span>
            <i style={{ background: c.color }} />
            <span className="ec-name" title={[c.brand, c.code, c.name].filter(Boolean).join(" ")}>
              {[c.brand, c.code].filter(Boolean).join(" ")} <span className="stat">{c.name}</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Where the design sits in the machine file: its centre (the usual), or a chosen point — e.g. the top-left corner. */
function OriginChoice() {
  const doc = useStore((s) => s.doc);
  const origin = doc.options?.origin;
  const commit = useStore((s) => s.commit);
  const set = (o: [number, number] | undefined) => commit((d) => ({ ...d, options: { ...(d.options ?? defaultDesignOptions()), origin: o } }));
  // the visible design's box: the nine places the picker offers
  const box = useMemo(() => unionBoxes(doc.objects.filter((o) => o.visible).map((o) => objectBoundsCached(o))), [doc]);
  const corner = (): [number, number] | null => (box ? [+box.x.toFixed(2), +box.y.toFixed(2)] : null);
  return (
    <>
      <h4 title="Where the machine places the needle at the start of the design — the point your machine's laser marks when the file is loaded">
        Origin — where the needle starts
      </h4>
      <div className="seg seg-full">
        <button
          className={!origin ? "on" : ""}
          onClick={() => set(undefined)}
          title="Centres the design on the needle start position (standard for most machines)"
        >
          Centre
        </button>
        <button
          className={origin ? "on" : ""}
          onClick={() => {
            const c = corner();
            if (c) set(c);
          }}
          title="Sets a fixed needle start point — defaults to the design's top-left corner, or enter custom coordinates below"
        >
          Point
        </button>
      </div>
      <div className="xp-origin-row">
        <AnchorGrid value={origin} box={box} onPick={set} label="Origin on the design" />
        {origin && (
          <div className="xp-origin">
            <label className="ctx-field" title="Horizontal needle start position in hoop coordinates (mm from left edge)">
              X <Num value={origin[0]} unit="mm" step={1} onChange={(v) => set([v, origin[1]])} />
            </label>
            <label className="ctx-field" title="Vertical needle start position in hoop coordinates (mm from top edge)">
              Y <Num value={origin[1]} unit="mm" step={1} onChange={(v) => set([origin[0], v])} />
            </label>
          </div>
        )}
      </div>
      <p className="hint">
        {origin
          ? "A corner, side or the centre of the design sets both numbers; type a point of your own anytime."
          : "Click the design's corner, side or centre to start the machine there instead of the middle; type a point of your own anytime."}
      </p>
    </>
  );
}
