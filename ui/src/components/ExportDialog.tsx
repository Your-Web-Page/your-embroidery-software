// Export: the design's machine, frame, origination, stops, repeats, format and
// the pre-flight checks. DST is the default; PES, PEC, JEF, EXP, VP3, XXX,
// U01, TBF and SEW are the other machine files the engine writes.

import { AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
import { exportStitchFile } from "../lib/exportFiles";
import { DEFAULT_EXPORT_FORMAT, EXPORT_FORMATS, exportFormatInfo, stitchFileName, type ExportFormat } from "../lib/exportPolicy";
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
  const planning = useStore((s) => s.planning);
  const planError = useStore((s) => s.planError);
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
  const [format, setFormat] = useState<ExportFormat>(DEFAULT_EXPORT_FORMAT);
  const [formatProblem, setFormatProblem] = useState<string | null>(null);
  // starts true with a live plan: the first writer check has not run yet
  const [formatChecking, setFormatChecking] = useState(() => !!stats?.stitches);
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
  // A dry run through the real writer: a format that cannot hold the design
  // says so here, before the save.
  useEffect(() => {
    let live = true;
    setFormatProblem(null);
    if (!stats?.stitches || planning) {
      setFormatChecking(false);
      return;
    }
    setFormatChecking(true);
    const t = setTimeout(() => {
      engine
        .exportStitch(doc, format, opts)
        .then(() => {
          if (!live) return;
          setFormatProblem(null);
          setFormatChecking(false);
        })
        .catch((e: Error) => {
          if (!live) return;
          setFormatProblem(e.message);
          setFormatChecking(false);
        });
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [doc, format, opts, stats?.stitches, planning]);
  // what the machine will show for each colour block
  useEffect(() => {
    let live = true;
    setColours(null);
    if (!stats?.stitches) return;
    engine
      .machineColors(doc, format)
      .then((c) => live && setColours(c))
      .catch(() => live && setColours([]));
    return () => {
      live = false;
    };
  }, [doc, stats?.stitches, format]);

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
  const fmt = exportFormatInfo(format);
  const saveName = stitchFileName(fileName, format);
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
    format,
    planning,
    planError,
    formatError: formatProblem,
  });
  const errors = checks.filter((c) => c.level === "error").length;
  const warnings = checks.filter((c) => c.level === "warn").length;
  const exportDisabled = !hasStitches || planning || formatChecking || !!formatProblem;
  const exportTitle = !hasStitches
    ? planning
      ? "The engine is planning the stitches…"
      : "Add stitched objects to the design before exporting"
    : formatChecking
      ? "Checking that the chosen format can hold this design…"
      : formatProblem
        ? "The chosen format cannot hold this design — choose another format"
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
    void exportStitchFile(opts, fileName, format);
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
          <span className={`xp-verdict ${planning || formatChecking ? "ok" : errors ? "error" : warnings ? "warn" : "ok"}`}>
            {icon(planning || formatChecking ? "ok" : errors ? "error" : warnings ? "warn" : "ok")}
            {planning
              ? "Planning stitches…"
              : formatChecking
                ? "Checking the format…"
                : errors
                  ? `${errors} problem${errors === 1 ? "" : "s"}`
                  : warnings
                    ? `${warnings} note${warnings === 1 ? "" : "s"}`
                    : "Ready for the machine"}
          </span>
          <div className="spacer" />
          <Btn
            onClick={() => {
              onClose();
              useStore.getState().setDialog("groupexport");
            }}
            title="Write one file per group instead — one per hoop, each with its crosses, and each starting the needle on its start crosshair"
          >
            Each group…
          </Btn>
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn variant="primary" className={errors ? "danger" : ""} disabled={exportDisabled} onClick={doExport} title={exportTitle}>
            {planning
              ? "Planning stitches…"
              : formatChecking
                ? "Checking format…"
                : formatProblem
                  ? "Cannot write this format"
                  : errors
                    ? "Export anyway"
                    : `Export ${saveName}`}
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
            <SelectBox
              value={format}
              onChange={(e) => {
                setFormatChecking(true);
                setFormat(e.target.value as ExportFormat);
              }}
              title={`The machine file to write — ${fmt.hint}`}
            >
              {EXPORT_FORMATS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label} — {f.name}
                </option>
              ))}
            </SelectBox>
            <p className="hint">{fmt.note}</p>
          </section>

          <section className="xp-sec">
            <h4>File</h4>
            <label className="xp-name">
              <TextInput value={name} onChange={(e) => setName(e.target.value)} spellCheck={false} aria-label="Export file name" />
              <span className="stat">.{fmt.ext}</span>
            </label>
            {fileName !== name.trim() && (
              <p className="hint">
                Saved as “{saveName}”{machine.fileNames === "brother" ? " — Brother machines hide files with spaces or special characters" : ""}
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
          {colours && colours.length > 0 && <MachineColours colours={colours} note={fmt.note} />}
          <section className="xp-sec xp-send">
            <h4>Send to machine</h4>
            <SendToMachinePanel
              name={saveName}
              opts={opts}
              format={format}
              disabled={!!formatProblem || formatChecking}
              disabledReason={
                formatChecking
                  ? "Checking whether the chosen format can hold this design…"
                  : formatProblem
                    ? `${formatProblem} Choose another format before sending.`
                    : undefined
              }
            />
          </section>
        </div>
      </div>
    </Dialog>
  );
}

/** The colour sequence the chosen format stores, and what to load in the machine. */
function MachineColours({ colours, note }: { colours: MachineColorInfo[]; note: string }) {
  return (
    <div className="exp-colours">
      <div className="exp-colours-head">
        <b>Colour sequence on the machine</b>
        <span className="stat">{note}</span>
      </div>
      <div className="exp-colours-list">
        {colours.map((c) => {
          const shown = c.shown && !c.exact ? c.shown : null;
          return (
            <div key={c.block} className="exp-colour">
              <span className="ec-n">{c.block + 1}</span>
              <i style={{ background: c.color }} title={`Design thread: ${[c.brand, c.code, c.name].filter(Boolean).join(" ")}`} />
              {shown && (
                <i
                  className="ec-shown"
                  style={{ background: shown.color }}
                  title={`Machine table: ${[shown.brand, shown.code, shown.name].filter(Boolean).join(" ")}`}
                />
              )}
              <span className="ec-name" title={[c.brand, c.code, c.name].filter(Boolean).join(" ")}>
                {[c.brand, c.code].filter(Boolean).join(" ")} <span className="stat">{c.name}</span>
                {shown && <span className="stat"> · machine {[shown.brand, shown.code].filter(Boolean).join(" ")}</span>}
              </span>
            </div>
          );
        })}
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
