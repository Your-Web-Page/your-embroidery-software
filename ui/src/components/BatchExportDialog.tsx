// File ▸ Batch export: one design in several machine formats at once. The
// engine writes each chosen format, then the archive is saved as one ZIP so the
// shop does not have to answer a save dialog for every file.

import { useMemo, useState } from "react";
import { useStore } from "../store";
import { batchArchiveName, buildBatchArchive, estimateBatchBytes, formatBytes } from "../lib/batchExport";
import { DEFAULT_EXPORT_FORMAT, EXPORT_FORMATS, stitchFileName } from "../lib/exportPolicy";
import { cleanFileName } from "../lib/machines";
import { saveFile } from "../lib/platform";
import { Btn, Dialog } from "./ui";

export function BatchExportDialog({ onClose }: { onClose: () => void }) {
  const doc = useStore((s) => s.doc);
  const plan = useStore((s) => s.plan);
  const planning = useStore((s) => s.planning);
  const [formats, setFormats] = useState<string[]>([DEFAULT_EXPORT_FORMAT]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number; format: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const hasStitches = (plan?.stats.stitches ?? 0) > 0;
  const chosen = useMemo(() => new Set(formats), [formats]);
  const estimate = estimateBatchBytes(plan?.stats ?? null, formats.length);
  const archive = batchArchiveName(doc.name || "design");
  // the same name the archive holds: buildBatchFiles cleans the name the same way
  const fileBase = cleanFileName(doc.name || "design") || "design";

  const toggle = (id: string) => {
    setDone(null);
    setError(null);
    setFormats((old) => (old.includes(id) ? old.filter((f) => f !== id) : [...old, id]));
  };

  const choose = (ids: string[]) => {
    setDone(null);
    setError(null);
    setFormats(ids);
  };
  const all = () => choose(EXPORT_FORMATS.map((f) => f.id));
  const none = () => choose([]);

  const run = async () => {
    if (!formats.length || busy) return;
    setBusy(true);
    setError(null);
    setDone(null);
    setProgress({ done: 0, total: formats.length, format: formats[0] });
    try {
      const result = await buildBatchArchive(doc, formats, {}, (count, total, formatId) => setProgress({ done: count, total, format: formatId }));
      const path = await saveFile(result.name, result.bytes, [{ name: "ZIP archive", extensions: ["zip"] }]);
      if (path) {
        const sizes = result.files.reduce((n, f) => n + f.bytes.length, 0);
        setDone(`${result.files.length} machine file${result.files.length === 1 ? "" : "s"} · ${formatBytes(sizes)} · ${result.name}`);
        useStore.getState().toast(`Exported ${result.files.length} formats to ${result.name}`, "success");
      } else {
        setDone("Save cancelled — nothing was written");
      }
    } catch (e) {
      const message = (e as Error).message;
      setError(message);
      useStore.getState().toast(`Batch export failed: ${message}`, "error");
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  const activeFormat = progress ? EXPORT_FORMATS.find((f) => f.id === progress.format) : null;
  const exportTitle = !hasStitches
    ? planning
      ? "The engine is still planning the stitches"
      : "Add stitched objects before exporting"
    : !formats.length
      ? "Choose at least one machine format"
      : busy
        ? "The files are being written"
        : `Write ${formats.length} file${formats.length === 1 ? "" : "s"} into ${archive}`;

  return (
    <Dialog
      wide
      title={`Batch export — ${doc.name || "design"}`}
      onClose={onClose}
      footer={
        <>
          <span className="hint">
            {formats.length} format{formats.length === 1 ? "" : "s"} · approx. {formatBytes(estimate)}
          </span>
          <div className="spacer" />
          <Btn onClick={onClose} disabled={busy}>
            Close
          </Btn>
          <Btn variant="primary" onClick={run} disabled={!hasStitches || !formats.length || busy || planning} title={exportTitle}>
            {busy ? (progress ? `Writing ${Math.min(progress.total, progress.done + 1)} of ${progress.total}…` : "Writing…") : "Export ZIP"}
          </Btn>
        </>
      }
    >
      <p className="hint" style={{ marginTop: 0 }}>
        Write this design in every format a customer or machine might ask for. The files go into one ZIP; the design and its colour order stay the same in every
        file, while formats that store thread tables use their own brand colours.
      </p>

      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
        <b style={{ flex: 1 }}>
          Machine formats{" "}
          <span className="hint">
            ({formats.length} of {EXPORT_FORMATS.length})
          </span>
        </b>
        <Btn size="small" onClick={all} disabled={busy}>
          All
        </Btn>
        <Btn size="small" onClick={none} disabled={busy || !formats.length}>
          None
        </Btn>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: 8 }}>
        {EXPORT_FORMATS.map((f) => {
          const on = chosen.has(f.id);
          return (
            <label
              key={f.id}
              className={`fmt${on ? " on" : ""}`}
              style={{ display: "flex", gap: 10, alignItems: "flex-start", cursor: busy ? "default" : "pointer", opacity: busy ? 0.7 : 1 }}
            >
              <input type="checkbox" checked={on} disabled={busy} onChange={() => toggle(f.id)} style={{ marginTop: 3 }} />
              <span style={{ flex: 1 }}>
                <b style={{ display: "block" }}>{f.label}</b>
                <span>{f.name}</span>
                <div className="hint" style={{ marginTop: 2 }}>
                  {f.hint}
                </div>
              </span>
            </label>
          );
        })}
      </div>

      <div style={{ marginTop: 12, padding: 10, border: "1px solid var(--border)", borderRadius: 8, background: "var(--bg)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <span>
            Archive <b>{archive}</b>
          </span>
          <span className="hint">
            {hasStitches
              ? `${plan?.stats.stitches.toLocaleString()} stitches · ${(plan?.stats.width ?? 0).toFixed(1)} × ${(plan?.stats.height ?? 0).toFixed(1)} mm`
              : planning
                ? "Planning stitches…"
                : "No stitches yet"}
          </span>
        </div>
        <p className="hint" style={{ margin: "6px 0 0" }}>
          File names: {formats.length ? formats.map((id) => stitchFileName(fileBase, id)).join(", ") : "none chosen"}
        </p>
      </div>

      {busy && (
        <div style={{ marginTop: 10 }} role="status" aria-live="polite">
          <p className="hint" style={{ margin: 0 }}>
            Writing {activeFormat?.name ?? progress?.format ?? "format"} — {progress?.done ?? 0} of {progress?.total ?? formats.length} done.
          </p>
          <div style={{ height: 6, borderRadius: 4, background: "var(--bg)", overflow: "hidden", marginTop: 6 }}>
            <div
              style={{
                height: "100%",
                width: `${progress && progress.total ? Math.round((progress.done / progress.total) * 100) : 5}%`,
                background: "var(--accent)",
                transition: "width .2s ease",
              }}
            />
          </div>
        </div>
      )}

      {error && (
        <p className="hint warn" role="alert" style={{ marginBottom: 0 }}>
          {error}
        </p>
      )}
      {done && !error && (
        <p className="hint" style={{ marginBottom: 0 }}>
          {done}
        </p>
      )}
      {!hasStitches && !planning && (
        <p className="hint warn" style={{ marginBottom: 0 }}>
          The design has no stitched objects to export.
        </p>
      )}
    </Dialog>
  );
}
