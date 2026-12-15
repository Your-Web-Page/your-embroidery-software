// Stitch ▸ Appliqué cutting file: cut the fabric pieces on a vinyl/fabric
// cutter from the appliqués in the design. The embroidery steps themselves
// (placement, tack-down, cover) stay in the design; this writes the piece
// outlines as SVG or DXF.

import { FileArrowDown as FileDown } from "@gravity-ui/icons";
import { useMemo, useState } from "react";
import { appliqueCutObjects, buildAppliqueCutFiles, type CutFiles } from "../lib/appliqueCut";
import { boundsOfPoints, flatten, unionBoxes } from "../lib/geometry";
import { saveFile } from "../lib/platform";
import { useStore } from "../store";
import { Btn, Dialog, Num, Row, Toggle } from "./ui";

export function AppliqueCutDialog({ onClose }: { onClose: () => void }) {
  const doc = useStore((s) => s.doc);
  const selection = useStore((s) => s.selection);
  const every = useMemo(() => appliqueCutObjects(doc), [doc]);
  const targets = useMemo(() => {
    if (!selection.length) return every;
    const picked = new Set(selection);
    return every.filter((o) => picked.has(o.id));
  }, [every, selection]);
  const hasSelection = selection.length > 0;
  const bounds = useMemo(
    () => unionBoxes(targets.map((o) => boundsOfPoints(o.paths.filter((p) => p.closed && p.nodes.length >= 3).flatMap((p) => flatten(p, 12))))),
    [targets],
  );
  const [allowance, setAllowance] = useState(0);
  const [marks, setMarks] = useState(true);
  const [busy, setBusy] = useState<"svg" | "dxf" | null>(null);

  const exportAs = async (kind: "svg" | "dxf") => {
    if (!targets.length) return;
    const s = useStore.getState();
    setBusy(kind);
    try {
      const ids = hasSelection ? targets.map((o) => o.id) : [];
      const files: CutFiles = await buildAppliqueCutFiles(s.doc, ids, { allowance, marks });
      const bytes = kind === "svg" ? files.svg : files.dxf;
      const name = `${files.baseName}-applique.${kind}`;
      const path = await saveFile(name, bytes, [
        kind === "svg" ? { name: "SVG cutting file", extensions: ["svg"] } : { name: "DXF cutting file", extensions: ["dxf"] },
      ]);
      if (!path) {
        setBusy(null);
        return;
      }
      if (files.warnings.length) {
        const more = files.warnings.length > 1 ? ` (+${files.warnings.length - 1} more)` : "";
        s.toast(files.warnings[0] + more, "info");
      }
      s.toast(`Exported ${name} · ${files.pieces} piece${files.pieces === 1 ? "" : "s"}`, "success");
      onClose();
    } catch (e) {
      s.toast(`Could not export the cutting file: ${(e as Error).message || e}`, "error");
      setBusy(null);
    }
  };

  const disabled = !targets.length || busy !== null;
  return (
    <Dialog
      wide
      title="Appliqué cutting file"
      onClose={onClose}
      footer={
        <>
          <span className="whitespace-nowrap text-[length:var(--fs-sm)] tabular-nums text-[var(--muted)]">
            {targets.length ? `${targets.length} piece${targets.length === 1 ? "" : "s"}${hasSelection ? " selected" : " in the design"}` : "No appliqués"}
          </span>
          <div className="flex-1" />
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn
            disabled={disabled}
            onClick={() => void exportAs("svg")}
            title={!targets.length ? "Run Stitch ▸ Make appliqué on a closed shape first" : "Save SVG cut outlines"}
          >
            <FileDown width={14} height={14} /> {busy === "svg" ? "Saving…" : "Export SVG"}
          </Btn>
          <Btn
            variant="primary"
            disabled={disabled}
            onClick={() => void exportAs("dxf")}
            title={!targets.length ? "Run Stitch ▸ Make appliqué on a closed shape first" : "Save DXF cut outlines"}
          >
            <FileDown width={14} height={14} /> {busy === "dxf" ? "Saving…" : "Export DXF"}
          </Btn>
        </>
      }
    >
      {hasSelection && !targets.length ? (
        <p className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--warning-text)]" style={{ marginTop: "0"}}>
          The selection has no appliqué shapes. Run <b>Stitch ▸ Make appliqué</b> on the closed shapes first, or clear the selection to cut every appliqué in
          the design.
        </p>
      ) : !every.length ? (
        <p className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--warning-text)]" style={{ marginTop: "0"}}>
          This design has no appliqués yet. Select a closed shape and run <b>Stitch ▸ Make appliqué</b>; its placement, tack-down and cover stitches stay in the
          design, while this dialog writes only the fabric piece for a cutter.
        </p>
      ) : (
        <>
          <p style={{ marginTop: "0"}}>
            Cut <b>{targets.length}</b> fabric piece{targets.length === 1 ? "" : "s"} as SVG or DXF. The cutter file holds the piece outline and optional
            registration marks, not the embroidery placement, tack-down or cover stitches.
          </p>
          <div className="grid min-h-[var(--sp-8)] grid-cols-[100px_minmax(0,1fr)] items-center gap-[var(--sp-2)]">
            <span className="flex-1">Pieces</span>
            <span className="whitespace-nowrap text-[length:var(--fs-sm)] tabular-nums text-[var(--muted)]" title="The objects this file will contain">
              {targets.length} appliqué{targets.length === 1 ? "" : "s"}
              {bounds ? ` · ${bounds.w.toFixed(1)} × ${bounds.h.toFixed(1)} mm` : ""}
            </span>
          </div>
          <div className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]" style={{ marginBottom: "var(--sp-2-5)"}}>
            {targets
              .slice(0, 6)
              .map((o) => o.name || "Appliqué")
              .join(" · ")}
            {targets.length > 6 ? ` · +${targets.length - 6} more` : ""}
          </div>
          <Row
            label="Seam allowance"
            title="Extra fabric outside the appliqué outline for turning under. 0 cuts the outline exactly; a positive value grows every piece with the same shape offset as Outlines & offsets."
          >
            <Num value={allowance} unit="mm" step={0.5} min={0} max={15} onChange={(v) => setAllowance(Math.max(0, Math.min(15, v)))} />
          </Row>
          <Row
            label="Registration marks"
            title="Cut four crosses and small holes outside the pieces for lining up on the fabric or mat. They are cutter geometry, not embroidery stitches."
          >
            <Toggle on={marks} onChange={setMarks} />
          </Row>
          <p className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">
            SVG uses millimetres at 1 user unit = 1 mm. DXF is ASCII R12 with closed polylines and Y pointing up. Both are generic cutter formats; open the file
            in your cutter's software and check its cut preview before cutting. If an offset cannot be calculated, the design outline is used and the export
            reports it.
          </p>
        </>
      )}
    </Dialog>
  );
}
