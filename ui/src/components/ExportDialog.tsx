// Export: the design's machine, frame, origination, stops, repeats and the
// pre-flight checks. DST is the only machine file the editor writes; every
// other supported format still opens and imports.

import { CircleCheck as CheckCircle2, CircleXmark as XCircle, TriangleExclamation as AlertTriangle } from "@gravity-ui/icons";
import { exportStitchFile } from "../lib/exportFiles";
import { DEFAULT_EXPORT_FORMAT, exportFormatInfo, stitchFileName } from "../lib/exportPolicy";
import { RepeatOptions, StopPositionChoice } from "./ExportExtras";
import { SendToMachinePanel } from "./SendToMachinePanel";
import { useEffect, useMemo, useState } from "react";
import { engine } from "../engine/client";
import { defaultDesignOptions, objectBounds, objectBoundsCached, unionBoxes } from "../lib/geometry";
import { cleanFileName, exportChecks, pickFrame, type CheckLevel, type OvalReach } from "../lib/machines";
import { fieldRadius, inHoop, ovalNorm } from "../lib/materials";
import { useStore } from "../store";
import { FLAG, type ExportOptions, type MachineColorInfo, type PlanData } from "../types";
import { Btn, Dialog, fmtTime, Num, Seg, TextInput } from "./ui";
import { cutterOf } from "../lib/cuts";
import { planBounds } from "../lib/planBounds";
import { profileOfSetup, setupOfDesign } from "../lib/needleSetup";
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
    const box = planBounds(plan);
    if (!box) return undefined;
    const { coords, flags } = plan;
    const [cx, cy] = [box.x + box.w / 2, box.y + box.h / 2];
    return (w, h) => {
      let m = 0;
      for (let i = 0; i < flags.length; i++) {
        // commands (jumps too) are not needle holes: they must not stretch the reach
        if (flags[i] & FLAG.COMMANDS) continue;
        m = Math.max(m, ovalNorm(cx, cy, w, h, coords[2 * i], coords[2 * i + 1]));
      }
      return m;
    };
  }, [plan]);
  // the design's machine and hoop: set in one place, Machine settings
  const setup = setupOfDesign(doc.machine.profile);
  const machine = profileOfSetup(setup);
  const [name, setName] = useState(doc.name || "design");
  const format = DEFAULT_EXPORT_FORMAT;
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
  // A dry run through the real writer: if DST cannot hold the design, say so
  // here, before the save.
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
          for (let i = 0; i < flags.length; i++) if (!(flags[i] & FLAG.COMMANDS) && !inHoop(doc.hoop, coords[2 * i], coords[2 * i + 1], 0.5)) return true;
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
  const frame = pickFrame(machine, fileStats, copies === 1 ? reach : undefined) ?? null;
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
      ? "Checking that DST can hold this design…"
      : formatProblem
        ? "The DST writer cannot hold this design — review the problem on the right"
        : errors
          ? "The machine will probably reject this file — review the problems on the right"
          : undefined;
  const doExport = () => {
    onClose();
    void exportStitchFile(opts, fileName);
  };
  const icon = (l: CheckLevel) => (l === "ok" ? <CheckCircle2 width={15} height={15} /> : l === "warn" ? <AlertTriangle width={15} height={15} /> : <XCircle width={15} height={15} />);

  return (
    <Dialog
      live
      wide
      title="Export"
      onClose={onClose}
      footerClass="flex-wrap items-center gap-2 max-[760px]:[&>.flex-1]:hidden"
      footer={
        <>
          <span className={`inline-flex flex-wrap items-center gap-1.5 text-[length:var(--fs-sm)] font-medium ${planning || formatChecking ? "text-[var(--success-text)]" : errors ? "text-[var(--danger-text)]" : warnings ? "text-[var(--warning-text)]" : "text-[var(--success-text)]"}`}>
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
          <div className="flex-1" />
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn variant="primary" disabled={exportDisabled} onClick={doExport} title={exportTitle}>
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
      <div className="grid min-h-[calc(var(--sp-unit)*105)] grid-cols-[300px_minmax(0,1fr)] gap-[var(--sp-4-5)] max-[760px]:grid-cols-1">
        <div className="flex min-w-0 flex-col gap-3.5">
          <section className="flex flex-col gap-1.5 [&_h4]:mx-0 [&_h4]:mb-0 [&_h4]:mt-1 [&_h4]:text-[length:var(--fs-xs)] [&_h4]:font-semibold [&_h4]:uppercase [&_h4]:tracking-[var(--track-caps-wide)] [&_h4]:text-[var(--muted)]">
            <h4>Machine</h4>
            <p>
              <b>{setup.name}</b> — {setup.needles} needle{setup.needles === 1 ? "" : "s"}
            </p>
            <p className="m-0 text-[length:var(--fs-sm)] leading-normal text-[var(--muted)]">
              {setup.hoops.length
                ? `${setup.hoops.length} hoop${setup.hoops.length === 1 ? "" : "s"}: ${setup.hoops.map((h) => h.name).join(", ")}`
                : "No hoops yet"}
              . Set the machine, its hoops and its needles in one place.
            </p>
            <Btn
              size="small"
              onClick={() => {
                onClose();
                useStore.getState().setDialog("needles");
              }}
              title="Add or choose the machine, its hoops and the colour in each needle"
            >
              Machine settings…
            </Btn>
          </section>

          <section className="flex flex-col gap-1.5 [&_h4]:mx-0 [&_h4]:mb-0 [&_h4]:mt-1 [&_h4]:text-[length:var(--fs-xs)] [&_h4]:font-semibold [&_h4]:uppercase [&_h4]:tracking-[var(--track-caps-wide)] [&_h4]:text-[var(--muted)]">
            <h4>Larger than the hoop</h4>
            <p className="m-0 text-[length:var(--fs-sm)] leading-normal text-[var(--muted)]">
              Cut the design into rows and columns of pieces that fit this hoop. Each piece is one file, and it sews a frame line and the entry marks of the
              next pieces.
            </p>
            <Btn
              size="small"
              disabled={!hasStitches}
              onClick={() => {
                onClose();
                useStore.getState().setDialog("largeexport");
              }}
              title="Export for a large design: split it into pieces that fit the hoop"
            >
              Export for a large design…
            </Btn>
          </section>

          {hasStitches && (
            <section className="flex flex-col gap-1.5 [&_h4]:mx-0 [&_h4]:mb-0 [&_h4]:mt-1 [&_h4]:text-[length:var(--fs-xs)] [&_h4]:font-semibold [&_h4]:uppercase [&_h4]:tracking-[var(--track-caps-wide)] [&_h4]:text-[var(--muted)]">
              <OriginChoice />
            </section>
          )}

          {hasStitches && (
            <section className="flex flex-col gap-1.5 [&_h4]:mx-0 [&_h4]:mb-0 [&_h4]:mt-1 [&_h4]:text-[length:var(--fs-xs)] [&_h4]:font-semibold [&_h4]:uppercase [&_h4]:tracking-[var(--track-caps-wide)] [&_h4]:text-[var(--muted)]">
              <StopPositionChoice stops={stats?.stops ?? 0} />
            </section>
          )}

          <section className="flex flex-col gap-1.5 [&_h4]:mx-0 [&_h4]:mb-0 [&_h4]:mt-1 [&_h4]:text-[length:var(--fs-xs)] [&_h4]:font-semibold [&_h4]:uppercase [&_h4]:tracking-[var(--track-caps-wide)] [&_h4]:text-[var(--muted)]">
            <h4>Format</h4>
            <p title={fmt.hint}>
              <b>
                {fmt.label} — {fmt.name}
              </b>
            </p>
            <p className="m-0 text-[length:var(--fs-sm)] leading-normal text-[var(--muted)]">{fmt.note} This editor writes DST only; PES, JEF and the other supported formats still open and import.</p>
          </section>

          <section className="flex flex-col gap-1.5 [&_h4]:mx-0 [&_h4]:mb-0 [&_h4]:mt-1 [&_h4]:text-[length:var(--fs-xs)] [&_h4]:font-semibold [&_h4]:uppercase [&_h4]:tracking-[var(--track-caps-wide)] [&_h4]:text-[var(--muted)]">
            <h4>File</h4>
            <label className="flex items-center gap-1.5">
              <TextInput value={name} onChange={(e) => setName(e.target.value)} spellCheck={false} aria-label="Export file name" />
              <span className="whitespace-nowrap text-[length:var(--fs-sm)] tabular-nums text-[var(--muted)]">.{fmt.ext}</span>
            </label>
            {fileName !== name.trim() && (
              <p className="m-0 text-[length:var(--fs-sm)] leading-normal text-[var(--muted)]">
                Saved as “{saveName}”{machine.fileNames === "brother" ? " — Brother machines hide files with spaces or special characters" : ""}
              </p>
            )}
            {hasStitches && <RepeatOptions opts={repeat} set={setRepeat} width={stats?.width ?? 0} height={stats?.height ?? 0} />}
          </section>
        </div>

        <div className="flex min-w-0 flex-col gap-2.5">
          {fileStats && (
            <div className="m-0 grid grid-cols-4 gap-2.5 max-[760px]:grid-cols-2">
              <div className="rounded-[var(--r-lg)] border border-[var(--border)] bg-[var(--panel)] px-3 py-2.5 [&>*:first-child]:font-[family-name:var(--display)] [&>*:first-child]:text-[length:var(--fs-xl)] [&>*:first-child]:font-semibold [&>*:first-child]:tabular-nums [&>*:last-child]:text-[length:var(--fs-xs)] [&>*:last-child]:text-[var(--muted)]">
                <div>{fileStats.stitches.toLocaleString()}</div>
                <div>stitches{copies > 1 ? ` · ${copies} copies` : ""}</div>
              </div>
              <div className="rounded-[var(--r-lg)] border border-[var(--border)] bg-[var(--panel)] px-3 py-2.5 [&>*:first-child]:font-[family-name:var(--display)] [&>*:first-child]:text-[length:var(--fs-xl)] [&>*:first-child]:font-semibold [&>*:first-child]:tabular-nums [&>*:last-child]:text-[length:var(--fs-xs)] [&>*:last-child]:text-[var(--muted)]">
                <div>{fileStats.colorChanges + (fileStats.stitches ? 1 : 0)}</div>
                <div>colours · {fileStats.trims} trims</div>
              </div>
              <div className="rounded-[var(--r-lg)] border border-[var(--border)] bg-[var(--panel)] px-3 py-2.5 [&>*:first-child]:font-[family-name:var(--display)] [&>*:first-child]:text-[length:var(--fs-xl)] [&>*:first-child]:font-semibold [&>*:first-child]:tabular-nums [&>*:last-child]:text-[length:var(--fs-xs)] [&>*:last-child]:text-[var(--muted)]">
                <div>
                  {fileStats.width.toFixed(0)} × {fileStats.height.toFixed(0)}
                </div>
                <div>mm</div>
              </div>
              <div className="rounded-[var(--r-lg)] border border-[var(--border)] bg-[var(--panel)] px-3 py-2.5 [&>*:first-child]:font-[family-name:var(--display)] [&>*:first-child]:text-[length:var(--fs-xl)] [&>*:first-child]:font-semibold [&>*:first-child]:tabular-nums [&>*:last-child]:text-[length:var(--fs-xs)] [&>*:last-child]:text-[var(--muted)]" title={`Estimated sew time at ${doc.machine.spm} stitches per minute (Design ▸ Time estimates)`}>
                <div>{fmtTime(fileStats.seconds)}</div>
                <div>at {doc.machine.spm} stitches/min</div>
              </div>
            </div>
          )}
          <div className="flex flex-col overflow-hidden rounded-[var(--r-md)] border border-[var(--border)]">
            {checks.map((c) => (
              <div key={c.id} className={`flex items-start gap-2 px-2.5 py-2 text-[length:var(--fs-md)] [&+&]:border-t [&+&]:border-[var(--border)] [&>svg]:mt-px [&>svg]:flex-none [&_div]:flex [&_div]:min-w-0 [&_div]:flex-col [&_span]:text-[length:var(--fs-sm)] [&_span]:text-[var(--muted)] ${c.level === "ok" ? "[&>svg]:text-[var(--success-text)]" : c.level === "warn" ? "bg-[color-mix(in_srgb,var(--warning)_7%,transparent)] [&>svg]:text-[var(--warning-text)]" : "bg-[color-mix(in_srgb,var(--danger)_9%,transparent)] [&>svg]:text-[var(--danger-text)]"}`}>
                {icon(c.level)}
                <div>
                  <b>{c.title}</b>
                  <span>{c.detail}</span>
                </div>
              </div>
            ))}
          </div>
          {colours && colours.length > 0 && <MachineColours colours={colours} note={fmt.note} />}
          <section className="flex flex-col gap-1.5 [&_h4]:mx-0 [&_h4]:mb-0 [&_h4]:mt-1 [&_h4]:text-[length:var(--fs-xs)] [&_h4]:font-semibold [&_h4]:uppercase [&_h4]:tracking-[var(--track-caps-wide)] [&_h4]:text-[var(--muted)]">
            <h4>Send to machine</h4>
            <SendToMachinePanel
              name={saveName}
              opts={opts}
              disabled={!!formatProblem || formatChecking}
              disabledReason={
                formatChecking ? "Checking whether DST can hold this design…" : formatProblem ? `${formatProblem} Fix the problem before sending.` : undefined
              }
            />
          </section>
        </div>
      </div>
    </Dialog>
  );
}

/** The colour sequence the DST file stores, and what to load in the machine. */
function MachineColours({ colours, note }: { colours: MachineColorInfo[]; note: string }) {
  return (
    <div className="my-0 overflow-hidden rounded-[var(--r-md)] border border-[var(--border)]">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-b border-[var(--border)] bg-[var(--bg-2)] px-2.5 py-1.5 text-[length:var(--fs-xs)]">
        <b>Colour sequence on the machine</b>
        <span className="whitespace-normal text-[length:var(--fs-xs)] text-[var(--muted)]">{note}</span>
      </div>
      <div className="max-h-[calc(var(--sp-unit)*55)] overflow-y-auto max-[760px]:max-h-[calc(var(--sp-unit)*49)]">
        {colours.map((c) => {
          const shown = c.shown && !c.exact ? c.shown : null;
          return (
            <div key={c.block} className="flex h-7 items-center gap-2 border-t border-[var(--border)] px-2.5 text-[length:var(--fs-sm)] first:border-t-0">
              <span className="w-[var(--sp-4-5)] flex-none text-right tabular-nums text-[var(--muted)]">{c.block + 1}</span>
              <i className="size-4 flex-none rounded-[var(--r-sm)] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--text)_22%,transparent)]" style={{ background: c.color}} title={`Design colour: ${[c.brand, c.code, c.name].filter(Boolean).join(" ")}`} />
              {shown && (
                <i
                  className="-ml-1.5 size-4 flex-none rounded-[var(--r-sm)] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--text)_22%,transparent)]"
                  style={{ background: shown.color}}
                  title={`Machine table: ${[shown.brand, shown.code, shown.name].filter(Boolean).join(" ")}`}
                />
              )}
              <span className="min-w-0 truncate" title={[c.brand, c.code, c.name].filter(Boolean).join(" ")}>
                {[c.brand, c.code].filter(Boolean).join(" ")} <span className="whitespace-normal text-[length:var(--fs-sm)] text-[var(--muted)]">{c.name}</span>
                {shown && <span className="whitespace-normal text-[length:var(--fs-sm)] text-[var(--muted)]"> · machine {[shown.brand, shown.code].filter(Boolean).join(" ")}</span>}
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
      <Seg
        full
        value={origin ? "point" : "centre"}
        options={[
          ["centre", "Centre", "Centres the design on the needle start position (standard for most machines)"],
          ["point", "Point", "Sets a fixed needle start point — defaults to the design's top-left corner, or enter custom coordinates below"],
        ] as const}
        onChange={(v) => {
          if (v === "centre") set(undefined);
          else {
            const c = corner();
            if (c) set(c);
          }
        }}
      />
      <div className="mt-1.5 flex items-center gap-2.5">
        <AnchorGrid value={origin} box={box} onPick={set} label="Origin on the design" />
        {origin && (
          <div className="mt-0 flex gap-2">
            <label className="inline-flex min-w-0 items-center gap-1.5 rounded-[var(--r-sm)] border border-[var(--border)] bg-[var(--bg-3)] px-2 text-[var(--muted)]" title="Horizontal needle start position in hoop coordinates (mm from left edge)">
              X <Num value={origin[0]} unit="mm" step={1} onChange={(v) => set([v, origin[1]])} />
            </label>
            <label className="inline-flex min-w-0 items-center gap-1.5 rounded-[var(--r-sm)] border border-[var(--border)] bg-[var(--bg-3)] px-2 text-[var(--muted)]" title="Vertical needle start position in hoop coordinates (mm from top edge)">
              Y <Num value={origin[1]} unit="mm" step={1} onChange={(v) => set([origin[0], v])} />
            </label>
          </div>
        )}
      </div>
      <p className="m-0 text-[length:var(--fs-sm)] leading-normal text-[var(--muted)]">
        {origin
          ? "A corner, side or the centre of the design sets both numbers; type a point of your own anytime."
          : "Click the design's corner, side or centre to start the machine there instead of the middle; type a point of your own anytime."}
      </p>
    </>
  );
}
