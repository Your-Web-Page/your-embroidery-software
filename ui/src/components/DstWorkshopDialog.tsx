// DST workshop: work on the exact records a Tajima machine will read. The
// normal export goes through the editable design; this dialog is for the file
// itself — trim profiles, record-level surgery, needles, preflight and QC.

import { ArrowDownToLine as Download, ArrowRightArrowLeft as ArrowLeftRight, ArrowRotateLeft as RotateCcw, ArrowRotateRight as RotateCw, ArrowUturnCcwLeft as Undo2, ArrowUturnCwRight as Redo2, ArrowsExpandHorizontal as FlipHorizontal2, ArrowsExpandVertical as FlipVertical2, CodeCompare as GitCompareArrows, Copy, Ellipsis as MoreHorizontal, FileArrowDown as FileDown, FolderOpen, House as Home, MathUnionShape as Merge, Play, Scissors, Speedometer as Gauge, Square, TrashBin as Trash2 } from "@gravity-ui/icons";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { fitPoints } from "../lib/view";
import { cssToken } from "../lib/cssToken";
import { engine } from "../engine/client";
import { useStore } from "../store";
import { setupOfDesign } from "../lib/needleSetup";
import { dstWriteOptions } from "../lib/machines";
import type { DstInspection, DstPattern, DstStitch } from "../types";
import { openFile, saveFile } from "../lib/platform";
import { zip } from "../lib/zip";
import {
  addTieStitches,
  blockRanges,
  blocksOf,
  canDeleteRecord,
  clampRange,
  clampSelection,
  convertMoves,
  defaultNeedles,
  densityGrid,
  diffPatterns,
  deleteRecord,
  duplicateRecord,
  fmtDuration,
  flagsForKind,
  flagName,
  insertRecord,
  insertTrim,
  insertTrimsForLongJumps,
  isColorChange,
  isEnd,
  isJump,
  isPenetration,
  isStop,
  isTrim,
  longJumps,
  mergePatterns,
  mirrorPattern,
  normalizeEnd,
  preflight,
  rangeAfterDelete,
  rangeAfterInsert,
  recenterPattern,
  recordKind,
  recordWindow,
  replaceRecord,
  removeMicroStitches,
  removeRange,
  returnToStart,
  rotatePattern,
  scalePattern,
  sidecarOf,
  splitAt,
  statsOf,
  withNeedles,
  type DstRecordKind,
} from "../lib/dstTools";
import { Btn, Dialog, Num, RangeSlider, Row, Seg, SelectBox, Toggle } from "./ui";
import { DstStudio, type DstBookmark } from "./DstStudio";

const DST_FILTER = [{ name: "Tajima DST", extensions: ["dst", "tbf"] }];
const JSON_FILTER = [{ name: "Colour manifest", extensions: ["json"] }];

type Tab = "file" | "stitches" | "studio" | "transform" | "colours" | "qc" | "compare";

/** One undo point: the records plus the record selection they belong to. */
interface DstHistoryState {
  pattern: DstPattern;
  range: [number, number];
  selected: number;
  block: number;
  needles: number[];
}

const fmt = (n: number, d = 1) => (Number.isFinite(n) ? n.toFixed(d) : "—");
const mm = (units: number | null) => (units == null ? "—" : `${fmt(units / 10)} mm`);
const count = (n: number | null) => (n == null ? "—" : n.toLocaleString());
const baseName = (s: string) => (s || "design").replace(/[\\/:*?"<>|]+/g, "-").trim() || "design";

export function DstWorkshopDialog({ onClose }: { onClose: () => void }) {
  const doc = useStore((s) => s.doc);
  const toast = useStore((s) => s.toast);
  const commit = useStore((s) => s.commit);
  const [tab, setTab] = useState<Tab>("file");
  const [pattern, setPattern] = useState<DstPattern | null>(null);
  const [inspection, setInspection] = useState<DstInspection | null>(null);
  const [raw, setRaw] = useState<DstStitch[] | null>(null);
  const [headerDirty, setHeaderDirty] = useState(false);
  const [initial, setInitial] = useState<DstPattern | null>(null);
  const [needles, setNeedles] = useState<number[]>([]);
  const [name, setName] = useState(doc.name || "design");
  const [busy, setBusy] = useState("");
  const [source, setSource] = useState("the design");
  const [past, setPast] = useState<DstHistoryState[]>([]);
  const [future, setFuture] = useState<DstHistoryState[]>([]);
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [range, setRange] = useState<[number, number]>([0, 0]);
  const [selected, setSelected] = useState(0);
  const [recordDirty, setRecordDirty] = useState(false);
  const [bookmarks, setBookmarks] = useState<DstBookmark[]>([]);
  const [studioTool, setStudioTool] = useState("find");
  const [block, setBlock] = useState(0);
  const [spm, setSpm] = useState(doc.machine.spm || 700);
  const [other, setOther] = useState<DstPattern | null>(null);
  const [otherRaw, setOtherRaw] = useState<DstStitch[] | null>(null);
  const [otherInspection, setOtherInspection] = useState<DstInspection | null>(null);
  const [otherName, setOtherName] = useState("");
  const [splitPart, setSplitPart] = useState<DstPattern | null>(null);
  const [splitBlock, setSplitBlock] = useState(0);
  const [mergeOffset, setMergeOffset] = useState<[number, number]>([0, 0]);
  const [micro, setMicro] = useState(0.3);
  const [maxJump, setMaxJump] = useState(12.1);
  const [tieLength, setTieLength] = useState(0.6);
  const [scale, setScale] = useState(1);
  const [withSidecar, setWithSidecar] = useState(false);
  const [autoTrim, setAutoTrim] = useState(false);
  const [autoJump, setAutoJump] = useState(doc.machine.trimDistance || 12.1);
  const loaded = useRef(false);

  useEffect(() => {
    if (!pattern) return;
    setSelected((current) => clampSelection(current, pattern.stitches.length));
    setBlock((current) => Math.max(0, Math.min(current, blockRanges(pattern).length - 1)));
  }, [pattern]);

  const setFrom = (p: DstPattern, sourceLabel: string, ns?: number[]) => {
    const clean = normalizeEnd(p);
    setPattern(clean);
    setInitial(clean);
    setHeaderDirty(false);
    setPast([]);
    setFuture([]);
    setSource(sourceLabel);
    setAt(clean.stitches.length);
    setRange([0, Math.max(0, clean.stitches.length - 1)]);
    setSelected(0);
    setSplitPart(null);
    setSplitBlock(0);
    const blocks = blocksOf(clean).length;
    const head = Math.max(1, setupOfDesign(doc.machine.profile).needles);
    const nextNeedles = ns?.length ? ns.slice(0, blocks) : defaultNeedles(blocks, head);
    while (nextNeedles.length < blocks) nextNeedles.push(nextNeedles.length + 1);
    setNeedles(nextNeedles);
  };

  const loadDesign = async (quiet = false) => {
    setBusy("Reading the design…");
    try {
      const s = useStore.getState();
      const bytes = await engine.exportStitch(s.doc, "dst");
      const result = await engine.readDst(bytes);
      let threads = s.doc.threads;
      try {
        const plan = await engine.exportPlan(s.doc);
        if (plan.threads.length) threads = plan.threads;
      } catch {
        // the DST is still useful without a planned thread list
      }
      result.pattern.threads = threads;
      setName(s.doc.name || "design");
      setInspection(result.inspection);
      setRaw(await engine.readDstRaw(bytes));
      setFrom(result.pattern, "the design", s.doc.needles);
      if (!quiet) toast("Loaded the design's DST records", "success");
    } catch (e) {
      toast(`Could not read the design: ${(e as Error).message}`, "error");
    } finally {
      setBusy("");
    }
  };

  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    void loadDesign(true);
    // The workshop is a snapshot: editing the design underneath must not throw away raw edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const blocks = useMemo(() => (pattern ? withNeedles(blocksOf(pattern), needles) : []), [pattern, needles]);
  const stats = useMemo(() => (pattern ? statsOf(pattern, { spm }) : null), [pattern, spm]);
  const checks = useMemo(
    () => (pattern ? preflight(pattern, { hoop: doc.hoop, inspection: headerDirty ? null : inspection }) : []),
    [pattern, doc.hoop, inspection, headerDirty],
  );
  const diff = useMemo(
    () => (pattern && other ? diffPatterns(pattern, other, raw && otherRaw ? { aRecords: raw, bRecords: otherRaw } : undefined) : null),
    [pattern, other, raw, otherRaw],
  );
  const headerSame = useMemo(() => {
    if (headerDirty || !inspection || !otherInspection) return null;
    const key = (r: DstInspection) =>
      JSON.stringify({ header: r.header, bytes: r.headerBytes, records: r.actualRecords, colors: r.colorChanges, end: r.hasEnd, trailing: r.trailingBytes });
    return key(inspection) === key(otherInspection);
  }, [headerDirty, inspection, otherInspection]);

  useEffect(() => {
    if (!pattern) return;
    const n = pattern.stitches.length;
    setAt((a) => Math.min(a, n));
    setRange(([a, b]) => [Math.min(a, Math.max(0, n - 1)), Math.min(Math.max(b, 1), Math.max(0, n - 1))]);
  }, [pattern]);

  useEffect(() => {
    if (!playing || !pattern) return;
    const id = window.setInterval(() => {
      setAt((a) => {
        if (a >= pattern.stitches.length) {
          setPlaying(false);
          return a;
        }
        return a + 1;
      });
    }, 70);
    return () => window.clearInterval(id);
  }, [playing, pattern]);

  const edit = (next: DstPattern, label: string, ns = needles, select?: number, nextRange?: [number, number]) => {
    if (!pattern) return;
    const before: DstHistoryState = { pattern, range, selected, block, needles };
    setPast((p) => [...p.slice(-29), before]);
    setFuture([]);
    const clean = normalizeEnd(next);
    setPattern(clean);
    setRaw(null);
    setSplitPart(null);
    setSplitBlock(0);
    setHeaderDirty(true);
    const count = blocksOf(clean).length;
    const nextNeedles = ns.slice(0, count);
    while (nextNeedles.length < count) nextNeedles.push(nextNeedles.length + 1);
    setNeedles(nextNeedles);
    setSelected((current) => Math.max(0, Math.min(select ?? current, clean.stitches.length - 1)));
    if (nextRange) {
      const nextClamped = clampRange(clean, nextRange[0], nextRange[1]);
      setRange([nextClamped.from, nextClamped.to]);
    }
    toast(label);
  };

  const selectRecord = (index: number) => {
    if (recordDirty) {
      toast("Apply or revert the record draft before selecting another record", "info");
      return;
    }
    setSelected(clampSelection(index, pattern?.stitches.length ?? 0));
  };

  const guardDraft = (action: string) => {
    if (!recordDirty) return false;
    toast(`Apply or Revert the record draft before ${action}`, "info");
    return true;
  };

  const changeTab = (next: Tab) => {
    if (next !== "stitches" && guardDraft("leaving Records")) return;
    setTab(next);
  };

  // A scrolled record list should not leave a newly selected tab halfway down.
  useEffect(() => {
    const body = document.querySelector<HTMLElement>('[role="dialog"][aria-label="DST workshop"] [data-dialog-body]');
    if (body) body.scrollTop = 0;
  }, [tab, studioTool]);

  const close = () => {
    if (guardDraft("closing the workshop")) return;
    onClose();
  };

  const reset = () => {
    if (!initial || guardDraft("resetting")) return;
    setPattern(initial);
    setRaw(null);
    setSplitPart(null);
    setSplitBlock(0);
    setPast([]);
    setFuture([]);
    setHeaderDirty(false);
    setRecordDirty(false);
  };

  const undo = () => {
    if (!past.length || !pattern || guardDraft("undoing")) return;
    const prev = past[past.length - 1];
    const current: DstHistoryState = { pattern, range, selected, block, needles };
    setPast((p) => p.slice(0, -1));
    setFuture((f) => [...f, current]);
    const n = prev.pattern.stitches.length;
    const last = Math.max(0, n - 1);
    setPattern(prev.pattern);
    setRange([Math.min(prev.range[0], last), Math.min(prev.range[1], last)]);
    setSelected(Math.max(0, Math.min(prev.selected, last)));
    setBlock(Math.max(0, Math.min(prev.block, blocksOf(prev.pattern).length - 1)));
    setNeedles(prev.needles);
    setRaw(null);
    setSplitPart(null);
    setSplitBlock(0);
    setHeaderDirty(true);
  };

  const redo = () => {
    if (!future.length || !pattern || guardDraft("redoing")) return;
    const next = future[future.length - 1];
    const current: DstHistoryState = { pattern, range, selected, block, needles };
    setFuture((f) => f.slice(0, -1));
    setPast((p) => [...p, current]);
    const n = next.pattern.stitches.length;
    const last = Math.max(0, n - 1);
    setPattern(next.pattern);
    setRange([Math.min(next.range[0], last), Math.min(next.range[1], last)]);
    setSelected(Math.max(0, Math.min(next.selected, last)));
    setBlock(Math.max(0, Math.min(next.block, blocksOf(next.pattern).length - 1)));
    setNeedles(next.needles);
    setRaw(null);
    setSplitPart(null);
    setSplitBlock(0);
    setHeaderDirty(true);
  };

  const pickDst = async (what: string): Promise<{ pattern: DstPattern; inspection: DstInspection; name: string; raw: DstStitch[] } | null> => {
    const file = await openFile(DST_FILTER);
    if (!file) return null;
    setBusy(`Reading ${file.name}…`);
    try {
      const r = await engine.readDst(file.bytes);
      return { pattern: normalizeEnd(r.pattern), inspection: r.inspection, name: file.name, raw: await engine.readDstRaw(file.bytes) };
    } catch (e) {
      toast(`${what} could not be read: ${(e as Error).message}`, "error");
      return null;
    } finally {
      setBusy("");
    }
  };

  const openDst = async () => {
    const r = await pickDst("The DST");
    if (!r) return;
    setName(r.name.replace(/\.[^.]+$/, ""));
    setInspection(r.inspection);
    setRaw(r.raw);
    setFrom(r.pattern, r.name);
    toast(
      r.inspection.warnings.length
        ? `Read ${r.name} with ${r.inspection.warnings.length} warning${r.inspection.warnings.length === 1 ? "" : "s"}`
        : `Read ${r.name}`,
      r.inspection.warnings.length ? "info" : "success",
    );
  };

  const merge = async () => {
    if (!pattern) return;
    const r = await pickDst("The second DST");
    if (!r) return;
    edit(mergePatterns(pattern, r.pattern, mergeOffset[0], mergeOffset[1]), `Merged ${r.name} at the offset`);
  };

  const compare = async () => {
    if (!pattern) return;
    const r = await pickDst("The comparison DST");
    if (!r) return;
    setOther(r.pattern);
    setOtherRaw(r.raw);
    setOtherInspection(r.inspection);
    setOtherName(r.name);
    try {
      const prepared = autoTrim ? insertTrimsForLongJumps(pattern, autoJump).pattern : pattern;
      const current = await engine.writeDst(prepared, dstWriteOptions(doc.machine));
      setRaw(await engine.readDstRaw(current));
      setInspection((await engine.readDst(current)).inspection);
      setHeaderDirty(false);
    } catch {
      setRaw(null);
    }
  };

  const exportDst = async (which: DstPattern | null = pattern, suffix = "", needleOffset = 0) => {
    if (!which || (which === pattern && guardDraft("exporting"))) return;
    setBusy("Writing DST…");
    try {
      const prepared = autoTrim ? insertTrimsForLongJumps(which, autoJump).pattern : which;
      const bytes = await engine.writeDst(prepared, dstWriteOptions(doc.machine));
      const file = `${baseName(name)}${suffix}.dst`;
      const path = await saveFile(file, bytes, DST_FILTER);
      if (path) {
        toast(`Exported ${file}`, "success");
        if (withSidecar) {
          const sidecar = sidecarOf(prepared, needles.slice(needleOffset), name);
          const json = new TextEncoder().encode(`${JSON.stringify(sidecar, null, 2)}\n`);
          await saveFile(`${baseName(name)}${suffix}.threads.json`, json, JSON_FILTER);
        }
      }
    } catch (e) {
      toast(`Export failed: ${(e as Error).message}`, "error");
    } finally {
      setBusy("");
    }
  };

  const saveSidecar = async () => {
    if (!pattern || guardDraft("saving the colour manifest")) return;
    const sidecar = sidecarOf(pattern, needles, name);
    const json = new TextEncoder().encode(`${JSON.stringify(sidecar, null, 2)}\n`);
    const path = await saveFile(`${baseName(name)}.threads.json`, json, JSON_FILTER);
    if (path) toast("Saved the colour manifest", "success");
  };

  const saveBoth = async () => {
    if (!pattern || !splitPart || guardDraft("exporting both parts")) return;
    setBusy("Writing both parts…");
    try {
      const opts = dstWriteOptions(doc.machine);
      const preparedA = autoTrim ? insertTrimsForLongJumps(pattern, autoJump).pattern : pattern;
      const preparedB = autoTrim ? insertTrimsForLongJumps(splitPart, autoJump).pattern : splitPart;
      const a = await engine.writeDst(preparedA, opts);
      const b = await engine.writeDst(preparedB, opts);
      const entries = [
        { name: `${baseName(name)}_a.dst`, bytes: a },
        { name: `${baseName(name)}_b.dst`, bytes: b },
        // the colour manifests only when they were asked for: the ZIP is two DSTs by default
        ...(withSidecar
          ? [
              {
                name: `${baseName(name)}_a.threads.json`,
                bytes: new TextEncoder().encode(`${JSON.stringify(sidecarOf(preparedA, needles, `${name}_a`), null, 2)}\n`),
              },
              {
                name: `${baseName(name)}_b.threads.json`,
                bytes: new TextEncoder().encode(`${JSON.stringify(sidecarOf(preparedB, needles.slice(splitBlock), `${name}_b`), null, 2)}\n`),
              },
            ]
          : []),
      ];
      const path = await saveFile(`${baseName(name)}_split.zip`, zip(entries), [{ name: "ZIP archive", extensions: ["zip"] }]);
      if (path) toast("Exported both parts", "success");
    } catch (e) {
      toast(`Export failed: ${(e as Error).message}`, "error");
    } finally {
      setBusy("");
    }
  };

  const chooseNeedles = (values: number[]) => {
    setNeedles(values);
  };

  const applyNeedles = () => {
    commit((d) => ({ ...d, needles: needles.length ? needles : undefined }));
    toast("Saved the needle assignment with the design", "success");
  };

  const split = () => {
    if (!pattern || guardDraft("splitting")) return;
    const before: DstHistoryState = { pattern, range, selected, block, needles };
    const [a, b, atBlock] = splitAt(pattern, range[0]);
    setPattern(a);
    setSelected((current) => clampSelection(current, a.stitches.length));
    setRaw(null);
    setSplitPart(b);
    setSplitBlock(atBlock);
    setHeaderDirty(true);
    setPast((p) => [...p.slice(-29), before]);
    setFuture([]);
    toast(`Split at record ${range[0]}`);
  };

  if (!pattern) {
    return (
      <Dialog xwide title="DST workshop" onClose={close}>
        <div className="flex flex-col items-center gap-3 px-2 py-5 text-[var(--muted)]">
          <p>{busy || "No DST records loaded."}</p>
          <div className="flex flex-wrap items-center gap-[var(--sp-1-5)]">
            <Btn variant="primary" onClick={() => void loadDesign()}>
              Load the design
            </Btn>
            <Btn onClick={() => void openDst()}>
              <FolderOpen width={14} height={14} /> Open a DST
            </Btn>
          </div>
        </div>
        {busy ? <p className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]">{busy}</p> : null}
      </Dialog>
    );
  }

  const header = inspection?.header;
  const splitAtRecord = Math.max(0, Math.min(pattern.stitches.length - 1, range[0]));

  return (
    <Dialog
      xwide
      title="DST workshop"
      onClose={close}
      footer={
        <>
          <span className="mr-auto text-[length:var(--fs-sm)] text-[var(--muted)]">
            {busy || `${stats?.records.toLocaleString()} logical records · ${fmt(stats?.width ?? 0)} × ${fmt(stats?.height ?? 0)} mm`}
          </span>
          <Btn onClick={() => void saveSidecar()} disabled={recordDirty} title={recordDirty ? "Apply or Revert the record draft first" : undefined}>
            <FileDown width={14} height={14} /> Colour manifest
          </Btn>
          <Btn
            variant="primary"
            onClick={() => void exportDst()}
            disabled={!!busy || recordDirty}
            title={recordDirty ? "Apply or Revert the record draft first" : undefined}
          >
            <Download width={14} height={14} /> Export DST
          </Btn>
        </>
      }
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <Seg
          className="flex-wrap"
          value={tab}
          onChange={(v) => changeTab(v as Tab)}
          label="DST workshop section"
          options={[
            ["file", "File"],
            ["stitches", "Records"],
            ["studio", "Studio"],
            ["transform", "Transform"],
            ["colours", "Colours"],
            ["qc", "QC"],
            ["compare", "Compare"],
          ]}
        />
        <div className="flex flex-wrap items-center gap-[var(--sp-1-5)]">
          <Btn
            size="small"
            onClick={undo}
            disabled={!past.length || recordDirty}
            title={recordDirty ? "Apply or Revert the record draft first" : "Undo the last record edit"}
          >
            <Undo2 width={14} height={14} />
          </Btn>
          <Btn size="small" onClick={redo} disabled={!future.length || recordDirty} title={recordDirty ? "Apply or Revert the record draft first" : "Redo"}>
            <Redo2 width={14} height={14} />
          </Btn>
          <Btn
            size="small"
            onClick={reset}
            disabled={!initial || recordDirty}
            title={recordDirty ? "Apply or Revert the record draft first" : "Discard every edit and reload the records this workshop opened"}
          >
            <RotateCcw width={14} height={14} />
          </Btn>
        </div>
      </div>

      {tab === "file" ? (
        <div className="flex flex-col gap-2.5">
          <div className="flex items-start justify-between gap-2 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--panel)] p-3 [&_b]:text-[length:var(--fs-lg)]">
            <div>
              <b>{name}.dst</b>
              <div className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]">Source: {source}. Header fields are recomputed on every export.</div>
            </div>
            <div className="flex flex-wrap items-center gap-[var(--sp-1-5)]">
              <Btn size="small" onClick={() => void loadDesign()}>
                <RotateCw width={14} height={14} /> From design
              </Btn>
              <Btn size="small" onClick={() => void openDst()}>
                <FolderOpen width={14} height={14} /> Open DST
              </Btn>
              <Btn size="small" onClick={() => void compare()}>
                <GitCompareArrows width={14} height={14} /> Compare…
              </Btn>
            </div>
          </div>

          <div className="my-0 grid grid-cols-4 gap-2.5">
            <Stat label="Stitches" value={stats!.stitches.toLocaleString()} />
            <Stat label="Jumps" value={stats!.jumps.toLocaleString()} />
            <Stat label="Trims" value={stats!.trims.toLocaleString()} />
            <Stat label="Colour changes" value={stats!.colorChanges.toLocaleString()} />
            <Stat label="Size" value={`${fmt(stats!.width)} × ${fmt(stats!.height)} mm`} />
            <Stat label="Run time" value={fmtDuration(stats!.seconds)} />
            <Stat label="Logical records" value={stats!.records.toLocaleString()} />
            <Stat label="Colours" value={String(stats!.threads)} />
          </div>

          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start gap-3 [&>*]:min-w-0">
            <div>
              <h3 className="mb-[var(--sp-1-5)] mt-0 text-[length:var(--fs-md)] font-semibold">Header</h3>
              {headerDirty ? (
                <p className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]">Records were edited: these are the values read on load. The export rebuilds every field from the records.</p>
              ) : null}
              {header ? (
                <table className="w-full border-collapse text-[length:var(--fs-sm)] [&_th]:whitespace-nowrap [&_th]:border-b [&_th]:border-[var(--border)] [&_th]:py-1 [&_th]:pl-0 [&_th]:pr-[var(--sp-1-5)] [&_th]:text-left [&_th]:font-semibold [&_th]:text-[var(--muted)] [&_td]:border-b [&_td]:border-[var(--border)] [&_td]:py-1 [&_td]:pr-2 [&_td]:text-left [&_td]:align-middle [&_td]:tabular-nums">
                  <tbody>
                    <tr>
                      <th>Label</th>
                      <td>{header.label || "—"}</td>
                      <th>Stitch count</th>
                      <td>{count(header.stitchCount)}</td>
                    </tr>
                    <tr>
                      <th>Colour changes</th>
                      <td>{count(header.colorChanges)}</td>
                      <th>Records read</th>
                      <td>{inspection!.actualRecords.toLocaleString()}</td>
                    </tr>
                    <tr>
                      <th>+X</th>
                      <td>{mm(header.plusX)}</td>
                      <th>−X</th>
                      <td>{mm(header.minusX)}</td>
                    </tr>
                    <tr>
                      <th>+Y</th>
                      <td>{mm(header.plusY)}</td>
                      <th>−Y</th>
                      <td>{mm(header.minusY)}</td>
                    </tr>
                  </tbody>
                </table>
              ) : (
                <p className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]">No header report: this pattern was built here, so the export will write every field from its records.</p>
              )}
              {inspection?.warnings.length ? (
                <ul className="ml-0 mt-[var(--sp-1-5)] list-disc pl-3 text-[length:var(--fs-sm)] text-[var(--warning-text)]">
                  {inspection.warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]">{inspection ? "Header and records agree." : "A written file will be checked against its header."}</p>
              )}
            </div>
            <div>
              <h3 className="mb-[var(--sp-1-5)] mt-0 text-[length:var(--fs-md)] font-semibold">Merge and split</h3>
              <Row label="Offset X">
                <Num value={mergeOffset[0]} unit="mm" onChange={(v) => setMergeOffset([v, mergeOffset[1]])} />
              </Row>
              <Row label="Offset Y">
                <Num value={mergeOffset[1]} unit="mm" onChange={(v) => setMergeOffset([mergeOffset[0], v])} />
              </Row>
              <div className="flex flex-wrap items-center gap-[var(--sp-1-5)]">
                <Btn onClick={() => void merge()}>
                  <Merge width={14} height={14} /> Merge a DST…
                </Btn>
              </div>
              {splitPart ? (
                <div className="mt-2 rounded-[var(--r-md)] border border-dashed border-[var(--border)] p-2 [&_p]:mb-[var(--sp-1-5)] [&_p]:mt-0">
                  <p>
                    Split at record <b>{splitAtRecord}</b>: this part has {stats!.stitches.toLocaleString()} stitches, the second has{" "}
                    {statsOf(splitPart).stitches.toLocaleString()}.
                  </p>
                  <div className="flex flex-wrap items-center gap-[var(--sp-1-5)]">
                    <Btn size="small" onClick={() => void exportDst(splitPart, "_b", splitBlock)}>
                      <Download width={14} height={14} /> Export second part
                    </Btn>
                    <Btn size="small" onClick={() => void saveBoth()}>
                      <FileDown width={14} height={14} /> Both as ZIP
                    </Btn>
                  </div>
                </div>
              ) : null}
            </div>
          </div>

          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start gap-3 [&>*]:min-w-0">
            <div>
              <h3 className="mb-[var(--sp-1-5)] mt-0 text-[length:var(--fs-md)] font-semibold">Playback</h3>
              <Playback pattern={pattern} at={at} setAt={setAt} playing={playing} setPlaying={setPlaying} />
            </div>
            <div>
              <h3 className="mb-[var(--sp-1-5)] mt-0 text-[length:var(--fs-md)] font-semibold">Density</h3>
              <Heatmap pattern={pattern} />
            </div>
          </div>

          <Row
            label="Save colour manifest"
            title="Off by default, so an export asks for one file only. When it is on, a JSON file with each colour block's needle is saved beside the DST, because DST stores no colours."
          >
            <Toggle on={withSidecar} onChange={setWithSidecar} />
          </Row>
          <Row
            label="Auto-trim before export"
            title="Insert a trim before any jump run longer than the length beside it, so the machine cuts the loose thread instead of carrying it across the fabric."
          >
            <span className="inline-flex max-w-full min-w-0 items-center gap-1 whitespace-nowrap text-[length:var(--fs-sm)] text-[var(--muted)]">
              <Toggle on={autoTrim} onChange={setAutoTrim} />
              <Num value={autoJump} unit="mm" step={0.5} min={1} max={40} onChange={setAutoJump} />
            </span>
          </Row>
          <p className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]">
            The header, stitch count and extents are always rebuilt from the records on export. The machine's DST trim profile comes from Design ▸ Machine.
          </p>
        </div>
      ) : null}

      {tab === "stitches" ? (
        <div className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center gap-[var(--sp-1-5)]">
            <label className="inline-flex max-w-full min-w-0 items-center gap-1 whitespace-nowrap text-[length:var(--fs-sm)] text-[var(--muted)]">
              From
              <Num
                value={range[0]}
                min={0}
                max={Math.max(0, pattern.stitches.length - 1)}
                digits={0}
                onChange={(v) => setRange([Math.max(0, Math.floor(v)), Math.max(Math.floor(v), range[1])])}
              />
            </label>
            <label className="inline-flex max-w-full min-w-0 items-center gap-1 whitespace-nowrap text-[length:var(--fs-sm)] text-[var(--muted)]">
              To
              <Num
                value={range[1]}
                min={0}
                max={Math.max(0, pattern.stitches.length - 1)}
                digits={0}
                onChange={(v) => setRange([Math.min(range[0], Math.floor(v)), Math.floor(v)])}
              />
            </label>
            <span className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]">Range end is exclusive.</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-[var(--sp-1-5)] gap-y-[var(--sp-1-5)]">
            <Btn
              variant="primary"
              onClick={() => range[1] > range[0] && edit(removeRange(pattern, range[0], range[1]), `Deleted records ${range[0]}–${range[1] - 1}`)}
            >
              <Trash2 width={14} height={14} /> Delete range
            </Btn>
            <Btn onClick={() => edit(insertTrim(pattern, range[0]), `Inserted a trim at record ${range[0]}`)}>
              <Scissors width={14} height={14} /> Insert trim
            </Btn>
            <Btn onClick={split}>
              <Square width={14} height={14} /> Split at record
            </Btn>
            <Btn onClick={() => edit(convertMoves(pattern, range[0], range[1], "jump").pattern, "Converted the range to jumps")}>
              <ArrowLeftRight width={14} height={14} /> To jumps
            </Btn>
            <Btn onClick={() => edit(convertMoves(pattern, range[0], range[1], "stitch").pattern, "Converted the range to stitches")}>
              <ArrowLeftRight width={14} height={14} /> To stitches
            </Btn>
          </div>
          <div className="flex flex-wrap items-center gap-x-[var(--sp-1-5)] gap-y-[var(--sp-1-5)]">
            <label className="inline-flex max-w-full min-w-0 items-center gap-1 whitespace-nowrap text-[length:var(--fs-sm)] text-[var(--muted)]">
              Micro limit
              <Num value={micro} unit="mm" step={0.05} min={0} max={5} onChange={setMicro} />
            </label>
            <Btn
              onClick={() => {
                const r = removeMicroStitches(pattern, micro);
                edit(r.pattern, `Removed ${r.removed} micro-stitch${r.removed === 1 ? "" : "es"}`);
              }}
            >
              Remove micro-stitches
            </Btn>
            <label className="inline-flex max-w-full min-w-0 items-center gap-1 whitespace-nowrap text-[length:var(--fs-sm)] text-[var(--muted)]">
              Long jump
              <Num value={maxJump} unit="mm" step={0.5} min={1} max={40} onChange={setMaxJump} />
            </label>
            <Btn
              onClick={() => {
                const r = insertTrimsForLongJumps(pattern, maxJump);
                edit(r.pattern, `Inserted ${r.added} trim${r.added === 1 ? "" : "s"} before long jumps`);
              }}
            >
              Auto-trim long jumps
            </Btn>
            <label className="inline-flex max-w-full min-w-0 items-center gap-1 whitespace-nowrap text-[length:var(--fs-sm)] text-[var(--muted)]">
              Tie length
              <Num value={tieLength} unit="mm" step={0.1} min={0.1} max={3} onChange={setTieLength} />
            </label>
            <Btn
              onClick={() => {
                const r = addTieStitches(pattern, tieLength);
                edit(r.pattern, `Added ${r.added} tie stitches`);
              }}
            >
              Tie in and off
            </Btn>
          </div>
          {longJumps(pattern, maxJump).length ? (
            <p className="m-0 rounded-[var(--r-md)] bg-[color-mix(in_srgb,var(--warning)_12%,var(--bg-3))] px-2 py-[var(--sp-1-5)] text-[length:var(--fs-sm)] text-[var(--warning-text)]">
              {longJumps(pattern, maxJump).length} long jump{longJumps(pattern, maxJump).length === 1 ? "" : "s"} over {maxJump} mm — check their trims.
            </p>
          ) : null}
          <h3 className="mb-[var(--sp-1-5)] mt-0 text-[length:var(--fs-md)] font-semibold">Stitch by stitch</h3>
          <RecordEditor
            pattern={pattern}
            selected={selected}
            range={range}
            onSelect={selectRecord}
            onDirtyChange={setRecordDirty}
            onChange={(next, label, select, nextRange) => edit(next, label, needles, select, nextRange)}
          />
          <StitchTable
            pattern={pattern}
            start={range[0]}
            rangeEnd={range[1]}
            selected={selected}
            onSelect={selectRecord}
            onRange={(i, which) => setRange(which === "from" ? [i, Math.max(i, range[1])] : [range[0], Math.max(range[0], i + 1)])}
          />
        </div>
      ) : null}

      {tab === "studio" ? (
        <div className="flex flex-col gap-2.5">
          <DstStudio
            pattern={pattern}
            selected={selected}
            range={range}
            block={block}
            bookmarks={bookmarks}
            active={studioTool}
            onActive={setStudioTool}
            onSelect={selectRecord}
            onRange={setRange}
            onBlock={setBlock}
            onBookmarks={setBookmarks}
            onEdit={(next, label, select, nextRange) => edit(next, label, needles, select, nextRange)}
          />
        </div>
      ) : null}

      {tab === "transform" ? (
        <div className="flex flex-col gap-2.5">
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(220px,0.7fr)] items-start gap-3">
            <div>
              <h3 className="mb-[var(--sp-1-5)] mt-0 text-[length:var(--fs-md)] font-semibold">Move the whole file</h3>
              <div className="flex flex-wrap items-center gap-x-[var(--sp-1-5)] gap-y-[var(--sp-1-5)]">
                <Btn onClick={() => edit(rotatePattern(pattern, 90), "Rotated 90°")}>
                  <RotateCw width={14} height={14} /> Rotate 90° clockwise
                </Btn>
                <Btn onClick={() => edit(rotatePattern(pattern, -90), "Rotated −90°")}>
                  <RotateCcw width={14} height={14} /> Rotate 90° anticlockwise
                </Btn>
                <Btn onClick={() => edit(mirrorPattern(pattern, "horizontal"), "Mirrored horizontally")}>
                  <FlipHorizontal2 width={14} height={14} /> Mirror horizontally
                </Btn>
                <Btn onClick={() => edit(mirrorPattern(pattern, "vertical"), "Mirrored vertically")}>
                  <FlipVertical2 width={14} height={14} /> Mirror vertically
                </Btn>
                <Btn onClick={() => edit(recenterPattern(pattern), "Centred the design at the origin")}>
                  <Gauge width={14} height={14} /> Recenter
                </Btn>
                <Btn onClick={() => edit(returnToStart(pattern), "Added a return to the origin")}>
                  <Home width={14} height={14} /> Return to start
                </Btn>
              </div>
            </div>
            <div>
              <h3 className="mb-[var(--sp-1-5)] mt-0 text-[length:var(--fs-md)] font-semibold">Scale</h3>
              <Row label="Factor">
                <Num value={scale} step={0.05} min={0.1} max={5} onChange={setScale} />
              </Row>
              <Btn
                variant="primary"
                onClick={() => {
                  const r = scalePattern(pattern, scale);
                  edit(r.pattern, `Scaled to ${Math.round(scale * 100)}%; ${r.added} stitches re-split`);
                }}
              >
                Apply scale
              </Btn>
              <p className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]">
                Scaling raw records changes the stitch density and the spacing between rows: long stitches are re-split, but dense areas stay dense and open
                areas stay open. Re-digitise or adjust the objects if the density matters.
              </p>
            </div>
          </div>
          <CanvasPattern pattern={pattern} />
        </div>
      ) : null}

      {tab === "colours" ? (
        <div className="flex flex-col gap-2.5">
          <p className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]">
            DST stores no colours. Each colour change starts the next block below; give each block the needle loaded on the machine. The manifest is saved next
            to the DST and the production sheet prints this list in colour-change order.
          </p>
          <div className="flex flex-wrap items-center gap-[var(--sp-1-5)]">
            <Btn onClick={() => chooseNeedles(defaultNeedles(blocks.length, Math.max(1, blocks.length)))}>
              <RotateCw width={14} height={14} /> Number 1…{blocks.length}
            </Btn>
            <Btn variant="primary" onClick={applyNeedles}>
              Save needles with the design
            </Btn>
          </div>
          <table className="w-full border-collapse text-[length:var(--fs-sm)] [&_th]:border-b [&_th]:border-[var(--border)] [&_th]:px-[var(--sp-1-5)] [&_th]:py-1 [&_th]:text-left [&_th]:font-semibold [&_th]:text-[var(--muted)] [&_td]:border-b [&_td]:border-[var(--border)] [&_td]:px-[var(--sp-1-5)] [&_td]:py-1 [&_td]:text-left [&_td]:align-middle [&_td]:tabular-nums">
            <thead>
              <tr>
                <th>#</th>
                <th>Colour</th>
                <th>Name</th>
                <th>Needle</th>
                <th>Stitches</th>
                <th>Trims</th>
              </tr>
            </thead>
            <tbody>
              {blocks.map((block) => (
                <tr key={block.index}>
                  <td>{block.index + 1}</td>
                  <td>
                    <span className="mr-1 inline-block h-3.5 w-3.5 rounded-[var(--r-xs)] border border-[color-mix(in_srgb,var(--text)_25%,transparent)] align-[-2px]" style={{ background: block.thread.color || "#888"}} />
                    {block.thread.color || "—"}
                  </td>
                  <td>
                    <b>{block.thread.name || `Colour ${block.index + 1}`}</b>
                    <span className="block text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]">{[block.thread.brand, block.thread.code ? `#${block.thread.code}` : ""].filter(Boolean).join(" ")}</span>
                  </td>
                  <td>
                    <Num
                      value={needles[block.index] ?? block.index + 1}
                      min={1}
                      max={36}
                      digits={0}
                      onChange={(v) => {
                        const next = [...needles];
                        while (next.length < blocks.length) next.push(next.length + 1);
                        next[block.index] = Math.max(1, Math.round(v));
                        chooseNeedles(next);
                      }}
                    />
                  </td>
                  <td>{block.stitches.toLocaleString()}</td>
                  <td>{block.trims}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="overflow-hidden rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--panel)]">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--bg)] px-2 py-[var(--sp-1-5)]">
              <b>Colour manifest preview</b>
              <Btn size="small" onClick={() => void saveSidecar()}>
                <FileDown width={14} height={14} /> Save JSON
              </Btn>
            </div>
            <pre className="m-0 max-h-[calc(var(--sp-unit)*50)] overflow-auto bg-[var(--bg-3)] p-2 text-[length:var(--fs-xs)]">{JSON.stringify(sidecarOf(pattern, needles, name), null, 2)}</pre>
          </div>
        </div>
      ) : null}

      {tab === "qc" ? (
        <div className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center gap-x-[var(--sp-1-5)] gap-y-[var(--sp-1-5)]">
            <label className="inline-flex max-w-full min-w-0 items-center gap-1 whitespace-nowrap text-[length:var(--fs-sm)] text-[var(--muted)]">
              Machine speed
              <Num value={spm} min={100} max={1500} step={50} digits={0} onChange={setSpm} />
              <span className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]">stitches/min</span>
            </label>
            <span className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]">Estimated time includes jumps, trims and colour changes.</span>
          </div>
          <div className="my-0 grid grid-cols-4 gap-2.5">
            <Stat label="Stitches" value={stats!.stitches.toLocaleString()} />
            <Stat label="Jumps" value={stats!.jumps.toLocaleString()} />
            <Stat label="Trims" value={stats!.trims.toLocaleString()} />
            <Stat label="Colour changes" value={stats!.colorChanges.toLocaleString()} />
            <Stat label="Size" value={`${fmt(stats!.width)} × ${fmt(stats!.height)} mm`} />
            <Stat label="Run time" value={fmtDuration(stats!.seconds)} />
            <Stat label="Logical records" value={stats!.records.toLocaleString()} />
            <Stat label="Stops" value={stats!.stops.toLocaleString()} />
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start gap-3 [&>*]:min-w-0">
            <div>
              <h3 className="mb-[var(--sp-1-5)] mt-0 text-[length:var(--fs-md)] font-semibold">Preflight</h3>
              <ul className="m-0 flex list-none flex-col gap-[var(--sp-1-5)] p-0">
                {checks.map((c) => (
                  <li key={c.id} className={`flex items-start gap-2 rounded-[var(--r-md)] border bg-[var(--panel)] p-2 ${c.level === "error" ? "border-[color-mix(in_srgb,var(--danger)_45%,var(--border))]" : "border-[var(--border-strong)]"}`}>
                    <span className={`grid h-[var(--sp-4-5)] w-[var(--sp-4-5)] flex-none place-items-center rounded-[var(--r-full)] font-semibold ${c.level === "warn" ? "bg-[var(--warning)] text-[var(--warning-foreground)]" : c.level === "error" ? "bg-[var(--danger)] text-[var(--danger-foreground)]" : "bg-[var(--success)] text-[var(--success-foreground)]"}`}>{c.level === "ok" ? "✓" : c.level === "warn" ? "!" : "×"}</span>
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <b>{c.title}</b>
                      <span className="text-[length:var(--fs-sm)] text-[var(--muted)]">{c.detail}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="mb-[var(--sp-1-5)] mt-0 text-[length:var(--fs-md)] font-semibold">Playback</h3>
              <Playback pattern={pattern} at={at} setAt={setAt} playing={playing} setPlaying={setPlaying} />
              <p className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]">Orange: jumps · red: trims · blue: colour changes · purple: stops · colour: penetrations.</p>
            </div>
          </div>
          <h3 className="mb-[var(--sp-1-5)] mt-0 text-[length:var(--fs-md)] font-semibold">Density heatmap</h3>
          <Heatmap pattern={pattern} />
        </div>
      ) : null}

      {tab === "compare" ? (
        <div className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center gap-x-[var(--sp-1-5)] gap-y-[var(--sp-1-5)]">
            <Btn onClick={() => void compare()}>
              <GitCompareArrows width={14} height={14} /> Choose the other DST…
            </Btn>
            {other ? (
              <span className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]">
                Comparing with {otherName}
                {diff?.raw ? " · raw DST records" : ""}
              </span>
            ) : (
              <span className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]">Open a second file to compare it with this one.</span>
            )}
          </div>
          {diff ? (
            <>
              <div className="my-0 grid grid-cols-4 gap-2.5">
                <Stat label="Same" value={diff.same && headerSame !== false ? "Yes" : "No"} />
                <Stat label="Header" value={headerSame == null ? "—" : headerSame ? "Same" : "Different"} />
                <Stat label={diff.raw ? "Raw records" : "Logical records"} value={`${diff.aRecords.toLocaleString()} / ${diff.bRecords.toLocaleString()}`} />
                <Stat label="Stitches" value={`${diff.aStitches.toLocaleString()} / ${diff.bStitches.toLocaleString()}`} />
                <Stat label="First difference" value={diff.first == null ? "—" : String(diff.first)} />
                <Stat label="Size A" value={diff.aSize} />
                <Stat label="Size B" value={diff.bSize} />
                <Stat label="Largest move" value={`${fmt(diff.displacement)} mm`} />
              </div>
              <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start gap-3 [&>*]:min-w-0">
                <div>
                  <h3 className="mb-[var(--sp-1-5)] mt-0 text-[length:var(--fs-md)] font-semibold">This file</h3>
                  <CanvasPattern pattern={pattern} />
                </div>
                <div>
                  <h3 className="mb-[var(--sp-1-5)] mt-0 text-[length:var(--fs-md)] font-semibold">Other file</h3>
                  {other ? <CanvasPattern pattern={other} /> : null}
                </div>
              </div>
              {headerSame === false ? (
                <p className="m-0 rounded-[var(--r-md)] bg-[color-mix(in_srgb,var(--warning)_12%,var(--bg-3))] px-2 py-[var(--sp-1-5)] text-[length:var(--fs-sm)] text-[var(--warning-text)]">
                  The records match, but the DST headers differ. The machine reads the header, so compare its label, counts and extents before sending.
                </p>
              ) : null}
              {diff.records.length ? (
                <table className="w-full border-collapse text-[length:var(--fs-sm)] [&_th]:border-b [&_th]:border-[var(--border)] [&_th]:px-[var(--sp-1-5)] [&_th]:py-1 [&_th]:text-left [&_th]:font-semibold [&_th]:text-[var(--muted)] [&_td]:border-b [&_td]:border-[var(--border)] [&_td]:px-[var(--sp-1-5)] [&_td]:py-1 [&_td]:text-left [&_td]:align-middle [&_td]:tabular-nums [&_td:nth-child(2)]:font-mono [&_td:nth-child(2)]:text-[length:var(--fs-xs)] [&_td:nth-child(3)]:font-mono [&_td:nth-child(3)]:text-[length:var(--fs-xs)]">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>This file</th>
                      <th>Other file</th>
                    </tr>
                  </thead>
                  <tbody>
                    {diff.records.map((r) => (
                      <tr key={r.index}>
                        <td>{r.index}</td>
                        <td>{r.a ? `${flagName(r.a.flags)} · ${fmt(r.a.x)} / ${fmt(r.a.y)}` : "—"}</td>
                        <td>{r.b ? `${flagName(r.b.flags)} · ${fmt(r.b.x)} / ${fmt(r.b.y)}` : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]">
                  {diff.raw ? "The actual 3-byte records match exactly, including every trim jump." : "The logical records match exactly."}{" "}
                  {headerSame === false ? "The headers do not match." : ""}
                </p>
              )}
            </>
          ) : (
            <div className="flex flex-col items-center gap-3 px-2 py-5 text-[var(--muted)]">
              <p>No comparison yet.</p>
              <Btn onClick={() => void compare()}>
                <GitCompareArrows width={14} height={14} /> Choose the other DST
              </Btn>
            </div>
          )}
        </div>
      ) : null}
    </Dialog>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--panel)] px-3 py-2.5">
      <div className="font-[family-name:var(--display)] text-[length:var(--fs-xl)] font-semibold tabular-nums">{value}</div>
      <div className="text-[length:var(--fs-xs)] text-[var(--muted)]">{label}</div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Small canvases

function useCanvas(draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void, deps: unknown[]) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [resizeTick, setResizeTick] = useState(0);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => setResizeTick((n) => n + 1));
    // The record canvas is a grid cell, not the full panel: watch the canvas
    // itself so a reflow that changes its column gets a fresh bitmap.
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const parent = canvas.parentElement;
    const cssW = Math.max(1, canvas.getBoundingClientRect().width || parent?.clientWidth || 520);
    const cssH = 220;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    canvas.style.width = "100%";
    canvas.style.height = `${cssH}px`;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw(ctx, cssW, cssH);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, resizeTick]);
  return ref;
}

function drawPattern(ctx: CanvasRenderingContext2D, pattern: DstPattern, w: number, h: number, limit?: number, selected?: number | null) {
  ctx.fillStyle = cssToken("--dst-canvas", "#fbfaf7");
  ctx.fillRect(0, 0, w, h);
  // Fit jumps and command positions too: a travel outside the sewn outline
  // must stay visible, or playback appears to lose the needle.
  const pts = pattern.stitches.filter((s) => !isEnd(s));
  const f = fitPoints(pts, w, h);
  const X = (x: number) => f.ox + x * f.sx;
  const Y = (y: number) => f.oy + y * f.sy;
  const records = pattern.stitches.slice(0, limit ?? pattern.stitches.length);
  let prev: DstStitch | null = null;
  let thread = 0;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const s of records) {
    if (prev) {
      if (isPenetration(s)) {
        ctx.strokeStyle = pattern.threads[thread]?.color || cssToken("--dst-pen", "#1f2a56");
        ctx.lineWidth = 1.15;
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(X(prev.x), Y(prev.y));
        ctx.lineTo(X(s.x), Y(s.y));
        ctx.stroke();
      } else if (isJump(s)) {
        ctx.strokeStyle = cssToken("--dst-jump", "#e58b16");
        ctx.lineWidth = 0.8;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(X(prev.x), Y(prev.y));
        ctx.lineTo(X(s.x), Y(s.y));
        ctx.stroke();
        ctx.setLineDash([]);
      }
      if (isTrim(s)) {
        ctx.fillStyle = cssToken("--dst-trim", "#d73737");
        ctx.beginPath();
        ctx.arc(X(s.x), Y(s.y), 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
      if (isColorChange(s)) {
        thread++;
        ctx.fillStyle = cssToken("--dst-change", "#2e6dcc");
        ctx.beginPath();
        ctx.arc(X(s.x), Y(s.y), 3, 0, Math.PI * 2);
        ctx.fill();
      }
      if (isStop(s)) {
        ctx.fillStyle = cssToken("--dst-stop", "#7b4bb7");
        ctx.beginPath();
        ctx.arc(X(s.x), Y(s.y), 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (isEnd(s)) break;
    prev = s;
  }
  if (prev) {
    ctx.strokeStyle = cssToken("--dst-pen", "#1f2a56");
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(X(prev.x), Y(prev.y));
    ctx.lineTo(X(prev.x), Y(prev.y));
    ctx.stroke();
  }
  if (selected != null && selected >= 0 && selected < pattern.stitches.length) {
    const q = pattern.stitches[selected];
    const px = X(q.x);
    const py = Y(q.y);
    ctx.strokeStyle = cssToken("--dst-guide", "#0b7a75");
    ctx.lineWidth = 2;
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(px, py, 5.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = cssToken("--on-solid", "#ffffff");
    ctx.beginPath();
    ctx.arc(px, py, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function Playback({
  pattern,
  at,
  setAt,
  playing,
  setPlaying,
}: {
  pattern: DstPattern;
  at: number;
  setAt: (v: number) => void;
  playing: boolean;
  setPlaying: (v: boolean) => void;
}) {
  const ref = useCanvas((ctx, w, h) => drawPattern(ctx, pattern, w, h, at), [pattern, at]);
  return (
    <div className="flex flex-col gap-[var(--sp-1-5)]">
      <canvas ref={ref} className="block w-full rounded-[var(--r-md)] border border-[var(--border)] bg-[var(--bg)]" />
      <div className="flex flex-wrap items-center gap-[var(--sp-1-5)]">
        <Btn size="small" onClick={() => setPlaying(!playing)} title={playing ? "Pause" : "Play the stitches"}>
          {playing ? <Square width={13} height={13} /> : <Play width={13} height={13} />}
        </Btn>
        <RangeSlider
          className="flex-1"
          min={0}
          max={Math.max(0, pattern.stitches.length)}
          step={1}
          value={Math.min(at, pattern.stitches.length)}
          onChange={(_, d) => {
            setPlaying(false);
            setAt(d.value);
          }}
          aria-label="Stitch playback position"
        />
        <span className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]">
          {Math.min(at, pattern.stitches.length)} / {pattern.stitches.length}
        </span>
        <Btn
          size="small"
          onClick={() => {
            setPlaying(false);
            setAt(0);
          }}
          title="Back to the first record"
        >
          <RotateCcw width={13} height={13} />
        </Btn>
      </div>
    </div>
  );
}

function CanvasPattern({ pattern, selected, onPick }: { pattern: DstPattern; selected?: number | null; onPick?: (index: number) => void }) {
  const ref = useCanvas((ctx, w, h) => drawPattern(ctx, pattern, w, h, undefined, selected), [pattern, selected]);
  return (
    <canvas
      ref={ref}
      className="block w-full rounded-[var(--r-md)] border border-[var(--border)] bg-[var(--bg)]"
      title={onPick ? "Click a record to select it" : undefined}
      aria-label={onPick ? "Stitch map — click a record to select it" : undefined}
      onClick={
        onPick
          ? (e) => {
              const canvas = e.currentTarget;
              const rect = canvas.getBoundingClientRect();
              const px = e.clientX - rect.left;
              const py = e.clientY - rect.top;
              const pts = pattern.stitches.filter((s) => !isEnd(s));
              const f = fitPoints(pts, rect.width, rect.height);
              let best = -1;
              let closest = Infinity;
              pattern.stitches.forEach((s, i) => {
                if (isEnd(s)) return;
                const d = Math.hypot(px - (f.ox + s.x * f.sx), py - (f.oy + s.y * f.sy));
                if (d < closest) {
                  closest = d;
                  best = i;
                }
              });
              if (best >= 0 && closest <= 14) onPick(best);
            }
          : undefined
      }
    />
  );
}

function Heatmap({ pattern }: { pattern: DstPattern }) {
  const grid = useMemo(() => densityGrid(pattern, 2), [pattern]);
  const ref = useCanvas(
    (ctx, w, h) => {
      ctx.fillStyle = cssToken("--dst-canvas", "#fbfaf7");
      ctx.fillRect(0, 0, w, h);
      if (!grid.cols || !grid.rows) return;
      const pad = 12;
      const cw = (w - pad * 2) / grid.cols;
      const ch = (h - pad * 2) / grid.rows;
      ctx.fillStyle = cssToken("--dst-hotspot", "#d33a29");
      for (let y = 0; y < grid.rows; y++) {
        for (let x = 0; x < grid.cols; x++) {
          const n = grid.counts[y * grid.cols + x];
          if (!n) continue;
          const t = grid.max ? n / grid.max : 0;
          ctx.globalAlpha = 0.12 + t * 0.82;
          ctx.fillRect(pad + x * cw, pad + y * ch, Math.max(1, cw - 0.5), Math.max(1, ch - 0.5));
        }
      }
      ctx.globalAlpha = 1;
      ctx.strokeStyle = cssToken("--gradient-grid", "rgba(0,0,0,.18)");
      ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);
    },
    [grid],
  );
  return (
    <div>
      <canvas ref={ref} className="block w-full rounded-[var(--r-md)] border border-[var(--border)] bg-[var(--bg)]" />
      <p className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]">
        Needle penetrations per {fmt(grid.cell, grid.cell < 1 ? 2 : 1)} mm square; darker red is denser. Max {grid.max} in one cell.
      </p>
    </div>
  );
}

function dstKindClass(label: string) {
  const tag = label.toLowerCase().replace(/\s/g, "-");
  const color =
    tag === "stitch" || tag === "colour-change"
      ? "text-[var(--accent)]"
      : tag === "trim"
        ? "text-[var(--danger)]"
        : tag === "stop"
          ? "text-[var(--warning)]"
          : "text-[var(--muted)]";
  return `inline-block rounded-[var(--r-xs)] px-1 py-px text-[length:var(--fs-xs)] ${color}${tag === "colour-change" ? " bg-[var(--accent-soft)]" : " bg-[var(--bg)]"}`;
}

const RECORD_KINDS: [DstRecordKind, string][] = [
  ["stitch", "Stitch"],
  ["jump", "Jump"],
  ["trim", "Trim"],
  ["colour", "Colour change"],
  ["stop", "Stop"],
];

/** A small action menu: the record editor keeps one primary row and folds the
 *  rarely used actions away, so the controls never overflow the panel. */
function ActionMenu({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Close the menu first: the dialog has its own Escape listener.
      e.stopImmediatePropagation();
      e.preventDefault();
      setOpen(false);
    };
    window.addEventListener("pointerdown", away);
    window.addEventListener("keydown", esc, true);
    return () => {
      window.removeEventListener("pointerdown", away);
      window.removeEventListener("keydown", esc, true);
    };
  }, [open]);
  return (
    <div className={`relative${open ? " [&>button]:bg-[var(--accent-soft)] [&>button]:text-[var(--accent-text)]" : ""}`} ref={ref}>
      <Btn size="small" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-haspopup="menu" title={label}>
        <MoreHorizontal width={14} height={14} /> Actions
      </Btn>
      {open ? (
        <div
          className="absolute right-0 top-[calc(100%+4px)] z-[5] max-h-[62vh] w-[min(304px,calc(100vw-64px))] overflow-auto rounded-[var(--r-md)] border border-[var(--border)] bg-[var(--overlay)] p-[var(--sp-1-5)] text-[var(--overlay-foreground)] shadow-[var(--shadow-md)] max-[400px]:left-0 max-[400px]:right-auto max-[400px]:w-[min(304px,calc(100vw-32px))]"
          role="menu"
          aria-label={label}
          onClick={(e) => {
            // Insert items and record actions close the menu; the insert-side
            // switch and the nudge buttons stay available for repeated use.
            if ((e.target as HTMLElement).closest("[data-close-menu]")) setOpen(false);
          }}
        >
          {children}
        </div>
      ) : null}
    </div>
  );
}

/** The per-record controls: select one record, change its position or kind,
 * insert, duplicate and delete without touching the rest of the file. */
function RecordEditor({
  pattern,
  selected,
  range,
  onSelect,
  onDirtyChange,
  onChange,
}: {
  pattern: DstPattern;
  selected: number;
  range: [number, number];
  onSelect: (index: number) => void;
  onDirtyChange: (dirty: boolean) => void;
  onChange: (next: DstPattern, label: string, select?: number, nextRange?: [number, number]) => void;
}) {
  const record = pattern.stitches[selected] ?? null;
  const recordX = record?.x;
  const recordY = record?.y;
  const recordFlags = record?.flags;
  const [x, setX] = useState(record?.x ?? 0);
  const [y, setY] = useState(record?.y ?? 0);
  const [kind, setKind] = useState<DstRecordKind>(record ? recordKind(record) : "stitch");
  const [where, setWhere] = useState<"before" | "after">("after");
  const [nudge, setNudge] = useState(0.1);

  const cleanKind = record ? recordKind(record) : "stitch";
  const dirty = !!record && (x !== record.x || y !== record.y || kind !== cleanKind);
  const canMove = kind === "stitch" || kind === "jump";

  useEffect(() => {
    onDirtyChange(dirty);
  }, [dirty, onDirtyChange]);

  useEffect(() => () => onDirtyChange(false), [onDirtyChange]);

  useEffect(() => {
    if (recordX === undefined || recordY === undefined || recordFlags === undefined) return;
    setX(recordX);
    setY(recordY);
    setKind(recordKind({ x: recordX, y: recordY, flags: recordFlags }));
  }, [selected, recordX, recordY, recordFlags]);

  if (!record) return <p className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]">There are no records to edit.</p>;

  const last = pattern.stitches.length - 1;
  const end = pattern.stitches.findIndex(isEnd);
  const at = Math.min(end >= 0 ? end : pattern.stitches.length, Math.max(0, selected + (where === "after" ? 1 : 0)));
  const afterEnd = where === "after" && isEnd(record);
  const afterInsert = (at: number) => rangeAfterInsert(range, at);
  const afterDelete = (at: number) => rangeAfterDelete(range, at);
  const commandHint = canMove
    ? "Positions are absolute, in millimetres."
    : "Command records sit at the needle position. Change Kind to Jump to move this point.";
  const kinds: [DstRecordKind, string][] = selected === last ? [...RECORD_KINDS, ["end", "End"]] : RECORD_KINDS;
  const insert = (what: DstRecordKind) => {
    const next = insertRecord(pattern, at, { x: record.x, y: record.y, flags: flagsForKind(what) });
    onChange(next, `Inserted a ${what === "colour" ? "colour change" : what} at record ${at}`, at, afterInsert(at));
  };
  const nudgeBy = (dx: number, dy: number) => {
    const nx = +(x + dx).toFixed(4);
    const ny = +(y + dy).toFixed(4);
    setX(nx);
    setY(ny);
    onChange(replaceRecord(pattern, selected, { x: nx, y: ny, kind }), `Moved record ${selected}`, selected);
  };

  return (
    <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(220px,0.7fr)] items-start gap-3 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--panel)] p-2.5 [&_canvas]:max-h-[calc(var(--sp-unit)*75)]">
      <div className="flex min-w-0 flex-col gap-[var(--sp-1-5)]">
        <div className="flex flex-wrap items-center gap-[var(--sp-1-5)]">
          <span className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]">Record</span>
          <Num
            value={selected}
            min={0}
            max={Math.max(0, last)}
            digits={0}
            disabled={dirty}
            onChange={(v) => onSelect(Math.max(0, Math.min(last, Math.round(v))))}
          />
          <span className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]">of {pattern.stitches.length.toLocaleString()}</span>
          <Btn size="small" onClick={() => onSelect(Math.max(0, selected - 1))} disabled={selected <= 0 || dirty} title="Previous record">
            Previous
          </Btn>
          <Btn size="small" onClick={() => onSelect(Math.min(last, selected + 1))} disabled={selected >= last || dirty} title="Next record">
            Next
          </Btn>
          <span className={`ml-auto ${dstKindClass(flagName(record.flags))}`}>{flagName(record.flags)}</span>
        </div>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(132px,1fr))] gap-[var(--sp-1-5)] [&>label]:min-w-0 [&>label]:max-w-full [&>label]:justify-between [&>label]:rounded-[var(--r-sm)] [&>label]:border [&>label]:border-[var(--border)] [&>label]:bg-[var(--bg-3)] [&>label]:px-[var(--sp-1-5)] [&>label]:py-1">
          <label className="inline-flex max-w-full min-w-0 items-center gap-1 whitespace-nowrap text-[length:var(--fs-sm)] text-[var(--muted)]" title={commandHint}>
            X
            <Num value={x} unit="mm" step={0.1} digits={2} live disabled={!canMove} onChange={setX} />
          </label>
          <label className="inline-flex max-w-full min-w-0 items-center gap-1 whitespace-nowrap text-[length:var(--fs-sm)] text-[var(--muted)]" title={commandHint}>
            Y
            <Num value={y} unit="mm" step={0.1} digits={2} live disabled={!canMove} onChange={setY} />
          </label>
          <label className="inline-flex max-w-full min-w-0 items-center gap-1 whitespace-nowrap text-[length:var(--fs-sm)] text-[var(--muted)]">
            Kind
            <SelectBox value={kind} onChange={(e) => setKind(e.target.value as DstRecordKind)} aria-label="Record kind">
              {kinds.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </SelectBox>
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-[var(--sp-1-5)]">
          <Btn
            variant="primary"
            onClick={() => onChange(replaceRecord(pattern, selected, { x, y, kind }), `Edited record ${selected}`, selected)}
            disabled={!dirty}
          >
            Apply record
          </Btn>
          <Btn
            onClick={() => {
              setX(record.x);
              setY(record.y);
              setKind(recordKind(record));
            }}
            disabled={!dirty}
          >
            Revert
          </Btn>
          <ActionMenu label={`Actions for record ${selected}`}>
            <div className="px-[var(--sp-1-5)] pb-0.5 pt-1 text-[length:var(--fs-2xs)] font-semibold uppercase tracking-[var(--track-caps-wide)] text-[var(--muted)]">Record {selected}</div>
            <Btn
              variant="subtle"
              size="small"
              data-close-menu
              className="w-full justify-start gap-2"
              onClick={() => {
                const next = duplicateRecord(pattern, selected);
                onChange(next, `Duplicated record ${selected}`, selected + 1, afterInsert(selected + 1));
              }}
              disabled={isEnd(record) || dirty}
            >
              <Copy width={14} height={14} /> Duplicate
            </Btn>
            <Btn
              variant="subtle"
              size="small"
              data-close-menu
              className="w-full justify-start gap-2 text-danger"
              onClick={() => {
                const next = deleteRecord(pattern, selected);
                onChange(next, `Deleted record ${selected}`, Math.max(0, Math.min(selected - 1, next.stitches.length - 1)), afterDelete(selected));
              }}
              disabled={dirty || !canDeleteRecord(pattern, selected)}
              title={isEnd(record) ? "A DST must keep its end record" : "Delete this record only; the end record is kept"}
            >
              <Trash2 width={14} height={14} /> Delete record
            </Btn>
            <div className="my-[var(--sp-1-5)] h-px bg-[var(--border)]" />
            <div className="px-[var(--sp-1-5)] pb-0.5 pt-1 text-[length:var(--fs-2xs)] font-semibold uppercase tracking-[var(--track-caps-wide)] text-[var(--muted)]">Insert {where}</div>
            <Seg
              value={where}
              onChange={(v) => setWhere(v as "before" | "after")}
              label="Insert record before or after the selection"
              options={[
                ["before", "Before"],
                ["after", "After"],
              ]}
            />
            <div className="grid grid-cols-[repeat(2,minmax(0,1fr))] gap-0.5">
              {RECORD_KINDS.map(([value, label]) => (
                <Btn
                  key={value}
                  variant="subtle"
                  size="small"
                  data-close-menu
                  className="w-full justify-start gap-2"
                  onClick={() => insert(value)}
                  disabled={afterEnd || dirty}
                  title={afterEnd ? "A DST has no records after its end record" : `Insert a ${label.toLowerCase()} at this position`}
                >
                  + {label}
                </Btn>
              ))}
            </div>
            <div className="my-[var(--sp-1-5)] h-px bg-[var(--border)]" />
            <div className="px-[var(--sp-1-5)] pb-0.5 pt-1 text-[length:var(--fs-2xs)] font-semibold uppercase tracking-[var(--track-caps-wide)] text-[var(--muted)]">Nudge</div>
            <div className="flex items-center gap-2">
              <span className="flex-1 text-[length:var(--fs-sm)] text-[var(--muted)]">Step</span>
              <Num value={nudge} unit="mm" step={0.1} min={0.1} max={5} live onChange={setNudge} />
            </div>
            <div className="mt-1 grid grid-cols-4 gap-1">
              <Btn size="small" onClick={() => nudgeBy(-nudge, 0)} disabled={!canMove || dirty} title="Move this record left">
                ←
              </Btn>
              <Btn size="small" onClick={() => nudgeBy(nudge, 0)} disabled={!canMove || dirty} title="Move this record right">
                →
              </Btn>
              <Btn size="small" onClick={() => nudgeBy(0, -nudge)} disabled={!canMove || dirty} title="Move this record up">
                ↑
              </Btn>
              <Btn size="small" onClick={() => nudgeBy(0, nudge)} disabled={!canMove || dirty} title="Move this record down">
                ↓
              </Btn>
            </div>
            <p className="mb-0 ml-0 mr-0 mt-1 px-[var(--sp-1-5)] pb-1 pt-0 text-[length:var(--fs-xs)] leading-[var(--lh-copy)] text-[var(--muted)]">{commandHint}</p>
          </ActionMenu>
        </div>
        {dirty ? <p className="m-0 rounded-[var(--r-sm)] border border-[var(--border)] bg-[var(--bg-2)] px-2 py-[var(--sp-1-5)] text-[length:var(--fs-sm)] text-[var(--text)]">Unsaved changes — Apply or Revert before selecting another record.</p> : null}
        <p className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]">
          Apply changes one record at a time. Inserting before the end record keeps the file valid; the export rebuilds the header. DST has no stop command, so
          a Stop record is written as a colour change.
        </p>
      </div>
      <CanvasPattern pattern={pattern} selected={selected} onPick={onSelect} />
    </div>
  );
}

function StitchTable({
  pattern,
  start,
  rangeEnd,
  selected,
  onSelect,
  onRange,
}: {
  pattern: DstPattern;
  start: number;
  rangeEnd: number;
  selected: number;
  onSelect: (index: number) => void;
  onRange: (i: number, which: "from" | "to") => void;
}) {
  const window = recordWindow(pattern.stitches.length, selected);
  const { from, to } = window;
  const rows = pattern.stitches.slice(from, to);
  const body = useRef<HTMLTableSectionElement>(null);
  useEffect(() => {
    body.current?.querySelector(`tr[data-index="${selected}"]`)?.scrollIntoView({ block: "nearest" });
  }, [selected, from]);
  return (
    <div className="max-h-[calc(var(--sp-unit)*82.5)] overflow-auto rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--panel)] [&>p]:m-[6px]">
      <table className="w-full border-collapse text-[length:var(--fs-sm)] [&_th]:border-b [&_th]:border-[var(--border)] [&_th]:px-[var(--sp-1-5)] [&_th]:py-1 [&_th]:text-left [&_th]:font-semibold [&_th]:text-[var(--muted)] [&_thead_th]:sticky [&_thead_th]:top-0 [&_thead_th]:z-[1] [&_thead_th]:bg-[var(--bg-3)] [&_td]:border-b [&_td]:border-[var(--border)] [&_td]:px-[var(--sp-1-5)] [&_td]:py-1 [&_td]:text-left [&_td]:align-middle [&_td]:tabular-nums [&_tbody_tr]:cursor-pointer [&_tbody_tr:hover]:bg-[var(--bg-2)]">
        <thead>
          <tr>
            <th>#</th>
            <th>Command</th>
            <th>X (mm)</th>
            <th>Y (mm)</th>
            <th>From previous</th>
            <th>Range</th>
          </tr>
        </thead>
        <tbody ref={body}>
          {rows.map((s, i) => {
            const index = from + i;
            const prev = index > 0 ? pattern.stitches[index - 1] : null;
            const d = prev ? Math.hypot(s.x - prev.x, s.y - prev.y) : 0;
            return (
              <tr
                key={index}
                data-index={index}
                className={`${index === selected || (index >= start && index < rangeEnd) ? "bg-[var(--accent-soft)]" : ""}`}
                onClick={(e) => {
                  if ((e.target as HTMLElement).closest("button")) return;
                  onSelect(index);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelect(index);
                  }
                }}
                tabIndex={0}
                aria-current={index === selected ? "true" : undefined}
                title="Select this record to edit it stitch by stitch"
              >
                <td>{index}</td>
                <td>
                  <span className={dstKindClass(flagName(s.flags))}>{flagName(s.flags)}</span>
                </td>
                <td>{fmt(s.x)}</td>
                <td>{fmt(s.y)}</td>
                <td>{fmt(d)} mm</td>
                <td>
                  <Btn
                    variant="transparent"
                    size="small"
                    className="h-auto min-w-0 px-1.5 py-0 text-xs font-normal"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRange(index, "from");
                    }}
                    title="Set the range start here"
                  >
                    from
                  </Btn>
                  <Btn
                    variant="transparent"
                    size="small"
                    className="h-auto min-w-0 px-1.5 py-0 text-xs font-normal"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRange(index, "to");
                    }}
                    title="Set the range end after this record"
                  >
                    to
                  </Btn>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]">
        {pattern.stitches.length > to - from
          ? `Showing ${from + 1}–${to} of ${pattern.stitches.length} records around the selection.`
          : `${pattern.stitches.length} records.`}
      </p>
    </div>
  );
}
