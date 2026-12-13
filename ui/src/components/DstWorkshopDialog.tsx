// DST workshop: work on the exact records a Tajima machine will read. The
// normal export goes through the editable design; this dialog is for the file
// itself — trim profiles, record-level surgery, needles, preflight and QC.

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ArrowLeftRight,
  Copy,
  Download,
  FileDown,
  FlipHorizontal2,
  FlipVertical2,
  FolderOpen,
  GitCompareArrows,
  Home,
  Merge,
  MoreHorizontal,
  Play,
  RotateCcw,
  RotateCw,
  Scissors,
  Square,
  Trash2,
  Undo2,
  Redo2,
  Gauge,
} from "lucide-react";
import { engine } from "../engine/client";
import { useStore } from "../store";
import { machineById } from "../lib/machines";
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
import { Btn, Dialog, Num, Row, Seg, SelectBox, Toggle } from "./ui";
import { DstStudio, type DstBookmark } from "./DstStudio";

const DST_FILTER = [{ name: "Tajima DST", extensions: ["dst", "tbf"] }];
const JSON_FILTER = [{ name: "Thread manifest", extensions: ["json"] }];

type Tab = "file" | "stitches" | "studio" | "transform" | "threads" | "qc" | "compare";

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
    const head = Math.max(1, machineById(doc.machine.profile ?? "").needles ?? 1);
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
    const body = document.querySelector<HTMLElement>('[role="dialog"][aria-label="DST workshop"] .dialog-body');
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
      const current = await engine.writeDst(prepared, {
        trimJumps: doc.machine.dstTrimJumps ?? 3,
        trimSize: doc.machine.dstTrimSize ?? 0.2,
        terminator: doc.machine.dstTerminator ?? false,
        pad: doc.machine.dstPad ?? false,
      });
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
      const bytes = await engine.writeDst(prepared, {
        trimJumps: doc.machine.dstTrimJumps ?? 3,
        trimSize: doc.machine.dstTrimSize ?? 0.2,
        terminator: doc.machine.dstTerminator ?? false,
        pad: doc.machine.dstPad ?? false,
      });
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
    if (!pattern || guardDraft("saving the thread manifest")) return;
    const sidecar = sidecarOf(pattern, needles, name);
    const json = new TextEncoder().encode(`${JSON.stringify(sidecar, null, 2)}\n`);
    const path = await saveFile(`${baseName(name)}.threads.json`, json, JSON_FILTER);
    if (path) toast("Saved the thread manifest", "success");
  };

  const saveBoth = async () => {
    if (!pattern || !splitPart || guardDraft("exporting both parts")) return;
    setBusy("Writing both parts…");
    try {
      const opts = {
        trimJumps: doc.machine.dstTrimJumps ?? 3,
        trimSize: doc.machine.dstTrimSize ?? 0.2,
        terminator: doc.machine.dstTerminator ?? false,
        pad: doc.machine.dstPad ?? false,
      };
      const preparedA = autoTrim ? insertTrimsForLongJumps(pattern, autoJump).pattern : pattern;
      const preparedB = autoTrim ? insertTrimsForLongJumps(splitPart, autoJump).pattern : splitPart;
      const a = await engine.writeDst(preparedA, opts);
      const b = await engine.writeDst(preparedB, opts);
      const entries = [
        { name: `${baseName(name)}_a.dst`, bytes: a },
        { name: `${baseName(name)}_b.dst`, bytes: b },
        // the thread manifests only when they were asked for: the ZIP is two DSTs by default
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
        <div className="dst-empty">
          <p>{busy || "No DST records loaded."}</p>
          <div className="dst-actions">
            <Btn variant="primary" onClick={() => void loadDesign()}>
              Load the design
            </Btn>
            <Btn onClick={() => void openDst()}>
              <FolderOpen size={14} /> Open a DST
            </Btn>
          </div>
        </div>
        {busy ? <p className="hint">{busy}</p> : null}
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
          <span className="dst-foot-note">
            {busy || `${stats?.records.toLocaleString()} logical records · ${fmt(stats?.width ?? 0)} × ${fmt(stats?.height ?? 0)} mm`}
          </span>
          <Btn onClick={() => void saveSidecar()} disabled={recordDirty} title={recordDirty ? "Apply or Revert the record draft first" : undefined}>
            <FileDown size={14} /> Thread manifest
          </Btn>
          <Btn
            variant="primary"
            onClick={() => void exportDst()}
            disabled={!!busy || recordDirty}
            title={recordDirty ? "Apply or Revert the record draft first" : undefined}
          >
            <Download size={14} /> Export DST
          </Btn>
        </>
      }
    >
      <div className="dst-top">
        <Seg
          className="dst-tabs"
          value={tab}
          onChange={(v) => changeTab(v as Tab)}
          label="DST workshop section"
          options={[
            ["file", "File"],
            ["stitches", "Records"],
            ["studio", "Studio"],
            ["transform", "Transform"],
            ["threads", "Threads"],
            ["qc", "QC"],
            ["compare", "Compare"],
          ]}
        />
        <div className="dst-edit-buttons">
          <Btn
            size="small"
            onClick={undo}
            disabled={!past.length || recordDirty}
            title={recordDirty ? "Apply or Revert the record draft first" : "Undo the last record edit"}
          >
            <Undo2 size={14} />
          </Btn>
          <Btn size="small" onClick={redo} disabled={!future.length || recordDirty} title={recordDirty ? "Apply or Revert the record draft first" : "Redo"}>
            <Redo2 size={14} />
          </Btn>
          <Btn
            size="small"
            onClick={reset}
            disabled={!initial || recordDirty}
            title={recordDirty ? "Apply or Revert the record draft first" : "Discard every edit and reload the records this workshop opened"}
          >
            <RotateCcw size={14} />
          </Btn>
        </div>
      </div>

      {tab === "file" ? (
        <div className="dst-panel">
          <div className="dst-source">
            <div>
              <b>{name}.dst</b>
              <div className="hint">Source: {source}. Header fields are recomputed on every export.</div>
            </div>
            <div className="dst-actions">
              <Btn size="small" onClick={() => void loadDesign()}>
                <RotateCw size={14} /> From design
              </Btn>
              <Btn size="small" onClick={() => void openDst()}>
                <FolderOpen size={14} /> Open DST
              </Btn>
              <Btn size="small" onClick={() => void compare()}>
                <GitCompareArrows size={14} /> Compare…
              </Btn>
            </div>
          </div>

          <div className="stats-grid dst-stats">
            <Stat label="Stitches" value={stats!.stitches.toLocaleString()} />
            <Stat label="Jumps" value={stats!.jumps.toLocaleString()} />
            <Stat label="Trims" value={stats!.trims.toLocaleString()} />
            <Stat label="Colour changes" value={stats!.colorChanges.toLocaleString()} />
            <Stat label="Size" value={`${fmt(stats!.width)} × ${fmt(stats!.height)} mm`} />
            <Stat label="Run time" value={fmtDuration(stats!.seconds)} />
            <Stat label="Logical records" value={stats!.records.toLocaleString()} />
            <Stat label="Colours" value={String(stats!.threads)} />
          </div>

          <div className="dst-split">
            <div>
              <h3 className="dst-h">Header</h3>
              {headerDirty ? (
                <p className="hint">Records were edited: these are the values read on load. The export rebuilds every field from the records.</p>
              ) : null}
              {header ? (
                <table className="dst-table dst-header-table">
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
                <p className="hint">No header report: this pattern was built here, so the export will write every field from its records.</p>
              )}
              {inspection?.warnings.length ? (
                <ul className="dst-warnings">
                  {inspection.warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              ) : (
                <p className="hint">{inspection ? "Header and records agree." : "A written file will be checked against its header."}</p>
              )}
            </div>
            <div>
              <h3 className="dst-h">Merge and split</h3>
              <Row label="Offset X">
                <Num value={mergeOffset[0]} unit="mm" onChange={(v) => setMergeOffset([v, mergeOffset[1]])} />
              </Row>
              <Row label="Offset Y">
                <Num value={mergeOffset[1]} unit="mm" onChange={(v) => setMergeOffset([mergeOffset[0], v])} />
              </Row>
              <div className="dst-actions">
                <Btn onClick={() => void merge()}>
                  <Merge size={14} /> Merge a DST…
                </Btn>
              </div>
              {splitPart ? (
                <div className="dst-split-part">
                  <p>
                    Split at record <b>{splitAtRecord}</b>: this part has {stats!.stitches.toLocaleString()} stitches, the second has{" "}
                    {statsOf(splitPart).stitches.toLocaleString()}.
                  </p>
                  <div className="dst-actions">
                    <Btn size="small" onClick={() => void exportDst(splitPart, "_b", splitBlock)}>
                      <Download size={14} /> Export second part
                    </Btn>
                    <Btn size="small" onClick={() => void saveBoth()}>
                      <FileDown size={14} /> Both as ZIP
                    </Btn>
                  </div>
                </div>
              ) : null}
            </div>
          </div>

          <div className="dst-split">
            <div>
              <h3 className="dst-h">Playback</h3>
              <Playback pattern={pattern} at={at} setAt={setAt} playing={playing} setPlaying={setPlaying} />
            </div>
            <div>
              <h3 className="dst-h">Density</h3>
              <Heatmap pattern={pattern} />
            </div>
          </div>

          <Row
            label="Save thread manifest"
            title="Off by default, so an export asks for one file only. When it is on, a JSON file with each colour block's thread and needle is saved beside the DST, because DST stores no colours."
          >
            <Toggle on={withSidecar} onChange={setWithSidecar} />
          </Row>
          <Row
            label="Auto-trim before export"
            title="Insert a trim before any jump run longer than the length beside it, so the machine cuts the loose thread instead of carrying it across the fabric."
          >
            <span className="dst-inline">
              <Toggle on={autoTrim} onChange={setAutoTrim} />
              <Num value={autoJump} unit="mm" step={0.5} min={1} max={40} onChange={setAutoJump} />
            </span>
          </Row>
          <p className="hint">
            The header, stitch count and extents are always rebuilt from the records on export. The machine's DST trim profile comes from Design ▸ Machine.
          </p>
        </div>
      ) : null}

      {tab === "stitches" ? (
        <div className="dst-panel">
          <div className="dst-actions dst-record-actions">
            <label className="dst-inline">
              From
              <Num
                value={range[0]}
                min={0}
                max={Math.max(0, pattern.stitches.length - 1)}
                digits={0}
                onChange={(v) => setRange([Math.max(0, Math.floor(v)), Math.max(Math.floor(v), range[1])])}
              />
            </label>
            <label className="dst-inline">
              To
              <Num
                value={range[1]}
                min={0}
                max={Math.max(0, pattern.stitches.length - 1)}
                digits={0}
                onChange={(v) => setRange([Math.min(range[0], Math.floor(v)), Math.floor(v)])}
              />
            </label>
            <span className="hint">Range end is exclusive.</span>
          </div>
          <div className="dst-actions dst-wrap">
            <Btn
              variant="primary"
              onClick={() => range[1] > range[0] && edit(removeRange(pattern, range[0], range[1]), `Deleted records ${range[0]}–${range[1] - 1}`)}
            >
              <Trash2 size={14} /> Delete range
            </Btn>
            <Btn onClick={() => edit(insertTrim(pattern, range[0]), `Inserted a trim at record ${range[0]}`)}>
              <Scissors size={14} /> Insert trim
            </Btn>
            <Btn onClick={split}>
              <Square size={14} /> Split at record
            </Btn>
            <Btn onClick={() => edit(convertMoves(pattern, range[0], range[1], "jump").pattern, "Converted the range to jumps")}>
              <ArrowLeftRight size={14} /> To jumps
            </Btn>
            <Btn onClick={() => edit(convertMoves(pattern, range[0], range[1], "stitch").pattern, "Converted the range to stitches")}>
              <ArrowLeftRight size={14} /> To stitches
            </Btn>
          </div>
          <div className="dst-actions dst-wrap">
            <label className="dst-inline">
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
            <label className="dst-inline">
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
            <label className="dst-inline">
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
            <p className="dst-warning-text">
              {longJumps(pattern, maxJump).length} long jump{longJumps(pattern, maxJump).length === 1 ? "" : "s"} over {maxJump} mm — check their trims.
            </p>
          ) : null}
          <h3 className="dst-h">Stitch by stitch</h3>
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
        <div className="dst-panel">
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
        <div className="dst-panel">
          <div className="dst-transform">
            <div>
              <h3 className="dst-h">Move the whole file</h3>
              <div className="dst-actions dst-wrap">
                <Btn onClick={() => edit(rotatePattern(pattern, 90), "Rotated 90°")}>
                  <RotateCw size={14} /> Rotate 90° clockwise
                </Btn>
                <Btn onClick={() => edit(rotatePattern(pattern, -90), "Rotated −90°")}>
                  <RotateCcw size={14} /> Rotate 90° anticlockwise
                </Btn>
                <Btn onClick={() => edit(mirrorPattern(pattern, "horizontal"), "Mirrored horizontally")}>
                  <FlipHorizontal2 size={14} /> Mirror horizontally
                </Btn>
                <Btn onClick={() => edit(mirrorPattern(pattern, "vertical"), "Mirrored vertically")}>
                  <FlipVertical2 size={14} /> Mirror vertically
                </Btn>
                <Btn onClick={() => edit(recenterPattern(pattern), "Centred the design at the origin")}>
                  <Gauge size={14} /> Recenter
                </Btn>
                <Btn onClick={() => edit(returnToStart(pattern), "Added a return to the origin")}>
                  <Home size={14} /> Return to start
                </Btn>
              </div>
            </div>
            <div>
              <h3 className="dst-h">Scale</h3>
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
              <p className="hint">
                Scaling raw records changes the stitch density and the spacing between rows: long stitches are re-split, but dense areas stay dense and open
                areas stay open. Re-digitise or adjust the objects if the density matters.
              </p>
            </div>
          </div>
          <CanvasPattern pattern={pattern} />
        </div>
      ) : null}

      {tab === "threads" ? (
        <div className="dst-panel">
          <p className="hint">
            DST stores no thread colours. Each colour change starts the next block below; give each block the needle loaded on the machine. The manifest is
            saved next to the DST and the production sheet prints this list in colour-change order.
          </p>
          <div className="dst-actions">
            <Btn onClick={() => chooseNeedles(defaultNeedles(blocks.length, Math.max(1, blocks.length)))}>
              <RotateCw size={14} /> Number 1…{blocks.length}
            </Btn>
            <Btn variant="primary" onClick={applyNeedles}>
              Save needles with the design
            </Btn>
          </div>
          <table className="dst-table dst-thread-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Colour</th>
                <th>Thread</th>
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
                    <span className="dst-swatch" style={{ background: block.thread.color || "#888" }} />
                    {block.thread.color || "—"}
                  </td>
                  <td>
                    <b>{block.thread.name || `Colour ${block.index + 1}`}</b>
                    <span className="hint">{[block.thread.brand, block.thread.code ? `#${block.thread.code}` : ""].filter(Boolean).join(" ")}</span>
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
          <div className="dst-manifest">
            <div className="dst-manifest-head">
              <b>Thread manifest preview</b>
              <Btn size="small" onClick={() => void saveSidecar()}>
                <FileDown size={14} /> Save JSON
              </Btn>
            </div>
            <pre>{JSON.stringify(sidecarOf(pattern, needles, name), null, 2)}</pre>
          </div>
        </div>
      ) : null}

      {tab === "qc" ? (
        <div className="dst-panel">
          <div className="dst-actions dst-wrap">
            <label className="dst-inline">
              Machine speed
              <Num value={spm} min={100} max={1500} step={50} digits={0} onChange={setSpm} />
              <span className="hint">stitches/min</span>
            </label>
            <span className="hint">Estimated time includes jumps, trims and colour changes.</span>
          </div>
          <div className="stats-grid dst-stats">
            <Stat label="Stitches" value={stats!.stitches.toLocaleString()} />
            <Stat label="Jumps" value={stats!.jumps.toLocaleString()} />
            <Stat label="Trims" value={stats!.trims.toLocaleString()} />
            <Stat label="Colour changes" value={stats!.colorChanges.toLocaleString()} />
            <Stat label="Size" value={`${fmt(stats!.width)} × ${fmt(stats!.height)} mm`} />
            <Stat label="Run time" value={fmtDuration(stats!.seconds)} />
            <Stat label="Logical records" value={stats!.records.toLocaleString()} />
            <Stat label="Stops" value={stats!.stops.toLocaleString()} />
          </div>
          <div className="dst-split">
            <div>
              <h3 className="dst-h">Preflight</h3>
              <ul className="dst-checks">
                {checks.map((c) => (
                  <li key={c.id} className={`dst-check ${c.level}`}>
                    <span className="dst-check-mark">{c.level === "ok" ? "✓" : c.level === "warn" ? "!" : "×"}</span>
                    <div>
                      <b>{c.title}</b>
                      <span>{c.detail}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="dst-h">Playback</h3>
              <Playback pattern={pattern} at={at} setAt={setAt} playing={playing} setPlaying={setPlaying} />
              <p className="hint">Orange: jumps · red: trims · blue: colour changes · purple: stops · thread colour: penetrations.</p>
            </div>
          </div>
          <h3 className="dst-h">Density heatmap</h3>
          <Heatmap pattern={pattern} />
        </div>
      ) : null}

      {tab === "compare" ? (
        <div className="dst-panel">
          <div className="dst-actions dst-wrap">
            <Btn onClick={() => void compare()}>
              <GitCompareArrows size={14} /> Choose the other DST…
            </Btn>
            {other ? (
              <span className="hint">
                Comparing with {otherName}
                {diff?.raw ? " · raw DST records" : ""}
              </span>
            ) : (
              <span className="hint">Open a second file to compare it with this one.</span>
            )}
          </div>
          {diff ? (
            <>
              <div className="stats-grid dst-stats">
                <Stat label="Same" value={diff.same && headerSame !== false ? "Yes" : "No"} />
                <Stat label="Header" value={headerSame == null ? "—" : headerSame ? "Same" : "Different"} />
                <Stat label={diff.raw ? "Raw records" : "Logical records"} value={`${diff.aRecords.toLocaleString()} / ${diff.bRecords.toLocaleString()}`} />
                <Stat label="Stitches" value={`${diff.aStitches.toLocaleString()} / ${diff.bStitches.toLocaleString()}`} />
                <Stat label="First difference" value={diff.first == null ? "—" : String(diff.first)} />
                <Stat label="Size A" value={diff.aSize} />
                <Stat label="Size B" value={diff.bSize} />
                <Stat label="Largest move" value={`${fmt(diff.displacement)} mm`} />
              </div>
              <div className="dst-split">
                <div>
                  <h3 className="dst-h">This file</h3>
                  <CanvasPattern pattern={pattern} />
                </div>
                <div>
                  <h3 className="dst-h">Other file</h3>
                  {other ? <CanvasPattern pattern={other} /> : null}
                </div>
              </div>
              {headerSame === false ? (
                <p className="dst-warning-text">
                  The records match, but the DST headers differ. The machine reads the header, so compare its label, counts and extents before sending.
                </p>
              ) : null}
              {diff.records.length ? (
                <table className="dst-table dst-diff-table">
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
                <p className="hint">
                  {diff.raw ? "The actual 3-byte records match exactly, including every trim jump." : "The logical records match exactly."}{" "}
                  {headerSame === false ? "The headers do not match." : ""}
                </p>
              )}
            </>
          ) : (
            <div className="dst-empty">
              <p>No comparison yet.</p>
              <Btn onClick={() => void compare()}>
                <GitCompareArrows size={14} /> Choose the other DST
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
    <div className="stat-card">
      <div className="v">{value}</div>
      <div className="k">{label}</div>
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

function fit(points: { x: number; y: number }[], w: number, h: number, margin = 14) {
  if (!points.length) return { sx: 1, sy: 1, ox: 0, oy: 0 };
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const q of points) {
    x0 = Math.min(x0, q.x);
    y0 = Math.min(y0, q.y);
    x1 = Math.max(x1, q.x);
    y1 = Math.max(y1, q.y);
  }
  const sx = (w - margin * 2) / Math.max(1, x1 - x0);
  const sy = (h - margin * 2) / Math.max(1, y1 - y0);
  const s = Math.min(sx, sy);
  return { sx: s, sy: s, ox: margin - x0 * s + (w - margin * 2 - (x1 - x0) * s) / 2, oy: margin - y0 * s + (h - margin * 2 - (y1 - y0) * s) / 2 };
}

function drawPattern(ctx: CanvasRenderingContext2D, pattern: DstPattern, w: number, h: number, limit?: number, selected?: number | null) {
  ctx.fillStyle = "#fbfaf7";
  ctx.fillRect(0, 0, w, h);
  // Fit jumps and command positions too: a travel outside the sewn outline
  // must stay visible, or playback appears to lose the needle.
  const pts = pattern.stitches.filter((s) => !isEnd(s));
  const f = fit(pts, w, h);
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
        ctx.strokeStyle = pattern.threads[thread]?.color || "#1f2a56";
        ctx.lineWidth = 1.15;
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(X(prev.x), Y(prev.y));
        ctx.lineTo(X(s.x), Y(s.y));
        ctx.stroke();
      } else if (isJump(s)) {
        ctx.strokeStyle = "#e58b16";
        ctx.lineWidth = 0.8;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(X(prev.x), Y(prev.y));
        ctx.lineTo(X(s.x), Y(s.y));
        ctx.stroke();
        ctx.setLineDash([]);
      }
      if (isTrim(s)) {
        ctx.fillStyle = "#d73737";
        ctx.beginPath();
        ctx.arc(X(s.x), Y(s.y), 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
      if (isColorChange(s)) {
        thread++;
        ctx.fillStyle = "#2e6dcc";
        ctx.beginPath();
        ctx.arc(X(s.x), Y(s.y), 3, 0, Math.PI * 2);
        ctx.fill();
      }
      if (isStop(s)) {
        ctx.fillStyle = "#7b4bb7";
        ctx.beginPath();
        ctx.arc(X(s.x), Y(s.y), 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (isEnd(s)) break;
    prev = s;
  }
  if (prev) {
    ctx.strokeStyle = "#1f2a56";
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
    ctx.strokeStyle = "#0b7a75";
    ctx.lineWidth = 2;
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(px, py, 5.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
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
    <div className="dst-playback">
      <canvas ref={ref} className="dst-canvas" />
      <div className="dst-play-controls">
        <Btn size="small" onClick={() => setPlaying(!playing)} title={playing ? "Pause" : "Play the stitches"}>
          {playing ? <Square size={13} /> : <Play size={13} />}
        </Btn>
        <input
          className="dst-range"
          type="range"
          min={0}
          max={Math.max(0, pattern.stitches.length)}
          value={Math.min(at, pattern.stitches.length)}
          onChange={(e) => {
            setPlaying(false);
            setAt(Number(e.target.value));
          }}
          aria-label="Stitch playback position"
        />
        <span className="hint">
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
          <RotateCcw size={13} />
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
      className="dst-canvas"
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
              const f = fit(pts, rect.width, rect.height);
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
      ctx.fillStyle = "#fbfaf7";
      ctx.fillRect(0, 0, w, h);
      if (!grid.cols || !grid.rows) return;
      const pad = 12;
      const cw = (w - pad * 2) / grid.cols;
      const ch = (h - pad * 2) / grid.rows;
      for (let y = 0; y < grid.rows; y++) {
        for (let x = 0; x < grid.cols; x++) {
          const n = grid.counts[y * grid.cols + x];
          if (!n) continue;
          const t = grid.max ? n / grid.max : 0;
          ctx.fillStyle = `rgba(211, 58, 41, ${0.12 + t * 0.82})`;
          ctx.fillRect(pad + x * cw, pad + y * ch, Math.max(1, cw - 0.5), Math.max(1, ch - 0.5));
        }
      }
      ctx.strokeStyle = "rgba(0,0,0,.18)";
      ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);
    },
    [grid],
  );
  return (
    <div>
      <canvas ref={ref} className="dst-canvas" />
      <p className="hint">
        Needle penetrations per {fmt(grid.cell, grid.cell < 1 ? 2 : 1)} mm square; darker red is denser. Max {grid.max} in one cell.
      </p>
    </div>
  );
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
    <div className={`dst-menu${open ? " open" : ""}`} ref={ref}>
      <Btn size="small" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-haspopup="menu" title={label}>
        <MoreHorizontal size={14} /> Actions
      </Btn>
      {open ? (
        <div
          className="dst-menu-pop"
          role="menu"
          aria-label={label}
          onClick={(e) => {
            // Insert items and record actions close the menu; the insert-side
            // switch and the nudge buttons stay available for repeated use.
            if ((e.target as HTMLElement).closest(".dst-menu-item")) setOpen(false);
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

  if (!record) return <p className="hint">There are no records to edit.</p>;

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
    <div className="dst-record-editor">
      <div className="dst-record-editor-main">
        <div className="dst-record-nav">
          <span className="hint">Record</span>
          <Num
            value={selected}
            min={0}
            max={Math.max(0, last)}
            digits={0}
            disabled={dirty}
            onChange={(v) => onSelect(Math.max(0, Math.min(last, Math.round(v))))}
          />
          <span className="hint">of {pattern.stitches.length.toLocaleString()}</span>
          <Btn size="small" onClick={() => onSelect(Math.max(0, selected - 1))} disabled={selected <= 0 || dirty} title="Previous record">
            Previous
          </Btn>
          <Btn size="small" onClick={() => onSelect(Math.min(last, selected + 1))} disabled={selected >= last || dirty} title="Next record">
            Next
          </Btn>
          <span className={`dst-kind ${flagName(record.flags).toLowerCase().replace(/\s/g, "-")}`}>{flagName(record.flags)}</span>
        </div>
        <div className="dst-record-fields">
          <label className="dst-inline" title={commandHint}>
            X
            <Num value={x} unit="mm" step={0.1} digits={2} live disabled={!canMove} onChange={setX} />
          </label>
          <label className="dst-inline" title={commandHint}>
            Y
            <Num value={y} unit="mm" step={0.1} digits={2} live disabled={!canMove} onChange={setY} />
          </label>
          <label className="dst-inline">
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
        <div className="dst-record-buttons">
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
            <div className="dst-menu-label">Record {selected}</div>
            <button
              type="button"
              className="dst-menu-item"
              onClick={() => {
                const next = duplicateRecord(pattern, selected);
                onChange(next, `Duplicated record ${selected}`, selected + 1, afterInsert(selected + 1));
              }}
              disabled={isEnd(record) || dirty}
            >
              <Copy size={14} /> Duplicate
            </button>
            <button
              type="button"
              className="dst-menu-item danger"
              onClick={() => {
                const next = deleteRecord(pattern, selected);
                onChange(next, `Deleted record ${selected}`, Math.max(0, Math.min(selected - 1, next.stitches.length - 1)), afterDelete(selected));
              }}
              disabled={dirty || !canDeleteRecord(pattern, selected)}
              title={isEnd(record) ? "A DST must keep its end record" : "Delete this record only; the end record is kept"}
            >
              <Trash2 size={14} /> Delete record
            </button>
            <div className="dst-menu-sep" />
            <div className="dst-menu-label">Insert {where}</div>
            <Seg
              value={where}
              onChange={(v) => setWhere(v as "before" | "after")}
              label="Insert record before or after the selection"
              options={[
                ["before", "Before"],
                ["after", "After"],
              ]}
            />
            <div className="dst-menu-list">
              {RECORD_KINDS.map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className="dst-menu-item"
                  onClick={() => insert(value)}
                  disabled={afterEnd || dirty}
                  title={afterEnd ? "A DST has no records after its end record" : `Insert a ${label.toLowerCase()} at this position`}
                >
                  + {label}
                </button>
              ))}
            </div>
            <div className="dst-menu-sep" />
            <div className="dst-menu-label">Nudge</div>
            <div className="dst-menu-row">
              <span className="dst-menu-step">Step</span>
              <Num value={nudge} unit="mm" step={0.1} min={0.1} max={5} live onChange={setNudge} />
            </div>
            <div className="dst-menu-nudge">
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
            <p className="dst-menu-hint">{commandHint}</p>
          </ActionMenu>
        </div>
        {dirty ? <p className="dst-dirty">Unsaved changes — Apply or Revert before selecting another record.</p> : null}
        <p className="hint">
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
    <div className="dst-table-wrap">
      <table className="dst-table dst-record-table">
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
                className={[index === selected ? "on" : "", index >= start && index < rangeEnd ? "range" : ""].filter(Boolean).join(" ")}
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
                  <span className={`dst-kind ${flagName(s.flags).toLowerCase().replace(/\s/g, "-")}`}>{flagName(s.flags)}</span>
                </td>
                <td>{fmt(s.x)}</td>
                <td>{fmt(s.y)}</td>
                <td>{fmt(d)} mm</td>
                <td>
                  <button
                    className="dst-link"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRange(index, "from");
                    }}
                    title="Set the range start here"
                  >
                    from
                  </button>
                  <button
                    className="dst-link"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRange(index, "to");
                    }}
                    title="Set the range end after this record"
                  >
                    to
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="hint">
        {pattern.stitches.length > to - from
          ? `Showing ${from + 1}–${to} of ${pattern.stitches.length} records around the selection.`
          : `${pattern.stitches.length} records.`}
      </p>
    </div>
  );
}
