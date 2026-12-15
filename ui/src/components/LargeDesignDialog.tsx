// Export for a large design: the design is cut into rows and columns of pieces
// that each fit the hoop. Every piece is one machine file; each piece ends with
// its frame line, and it sews the entry mark of the next pieces, so the fabric
// carries the target of the next hoop (lib/largeDesign.ts does the work).

import { useEffect, useMemo, useState } from "react";
import { engine } from "../engine/client";
import {
  boxFileName,
  boxHeight,
  boxWidth,
  countsPerBox,
  entryPoint,
  planBounds,
  sewArea,
  sewOrderText,
  splitBoxes,
  splitPieces,
  SPLIT_DEFAULTS,
  type SplitBox,
  type SplitOptions,
} from "../lib/largeDesign";
import { cleanFileName, dstWriteOptions } from "../lib/machines";
import { fieldRadius, hoopDistance } from "../lib/materials";
import { profileOfSetup, setupOfDesign } from "../lib/needleSetup";
import { saveFile } from "../lib/platform";
import { renderPicture } from "../lib/planImage";
import { zip } from "../lib/zip";
import { useStore } from "../store";
import { FLAG, type DstPattern } from "../types";
import { Btn, Dialog, Num, Row, Toggle } from "./ui";

/** The hoop on the design now: each piece is split to fit the frame you will sew in. */
function designHoop() {
  return useStore.getState().doc.hoop;
}

const mm = (v: number) => (Math.round(v * 10) / 10).toFixed(1);

/** The design's own picture, placed in the plan's millimetres. */
interface Picture {
  url: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export function LargeDesignDialog({ onClose }: { onClose: () => void }) {
  const doc = useStore((s) => s.doc);
  const plan = useStore((s) => s.plan);
  const planning = useStore((s) => s.planning);
  const planError = useStore((s) => s.planError);
  const toast = useStore((s) => s.toast);
  const hoop = useMemo(designHoop, [doc.hoop]);
  // a custom hoop may be larger than the machine reaches: pieces are split to the smaller area
  const area = useMemo(() => sewArea(hoop, profileOfSetup(setupOfDesign(doc.machine.profile)).field), [hoop, doc.machine.profile]);
  const [opts, setOpts] = useState<SplitOptions>(SPLIT_DEFAULTS);
  const [sel, setSel] = useState(0);
  const [busy, setBusy] = useState("");

  const set = (patch: Partial<SplitOptions>) => setOpts((o) => ({ ...o, ...patch }));
  const bounds = useMemo(() => (plan ? planBounds(plan) : null), [plan]);
  const boxes = useMemo(() => (bounds ? splitBoxes(bounds, opts) : []), [bounds, opts]);
  const counts = useMemo(() => (plan && boxes.length ? countsPerBox(plan, boxes) : []), [plan, boxes]);
  // the piece list shrinks when a row or a column goes: one chosen index serves the card and the preview
  const chosen = boxes.length ? Math.min(sel, boxes.length - 1) : -1;
  const selected = boxes[chosen];
  // A piece's file is larger than its box: it also sews the entry mark of the
  // piece to its right and the one below, which reach past the frame line. A
  // file whose stitches leave the sewing area is one the machine refuses.
  const lastRow = boxes.length ? Math.max(...boxes.map((b) => b.row)) : 0;
  const lastCol = boxes.length ? Math.max(...boxes.map((b) => b.col)) : 0;
  // The next piece starts half the overlap before the seam, so its mark lies
  // (inset + size - overlap) past this piece's edge, not past the seam.
  const markReach = opts.marks ? Math.max(0, opts.markInset + opts.markSize - opts.overlap) : 0;
  const fileW = (b: SplitBox) => boxWidth(b) + (b.col < lastCol ? markReach : 0);
  const fileH = (b: SplitBox) => boxHeight(b) + (b.row < lastRow ? markReach : 0);
  // A round or oval field holds the piece only if its four corners are inside:
  // the file is placed in the middle of the frame for that check. A machine
  // field smaller than the hoop is its own rectangle, so the hoop's shape does
  // not limit it.
  const shaped = fieldRadius(hoop) > 0.01 && area.width >= hoop.width - 0.01 && area.height >= hoop.height - 0.01;
  const inField = (w: number, h: number) => {
    if (w > area.width + 0.01 || h > area.height + 0.01) return false;
    if (!shaped) return true;
    const x0 = (hoop.width - w) / 2;
    const y0 = (hoop.height - h) / 2;
    return (
      hoopDistance(hoop, x0, y0) <= 0 && hoopDistance(hoop, x0 + w, y0) <= 0 && hoopDistance(hoop, x0 + w, y0 + h) <= 0 && hoopDistance(hoop, x0, y0 + h) <= 0
    );
  };
  const tooBig = (b: SplitBox) => !inField(fileW(b), fileH(b));
  const big = boxes.filter(tooBig).length;
  // with no stitches there are no pieces: the dialog says so rather than showing an empty size
  const largest = boxes.length ? { w: Math.max(...boxes.map(fileW)), h: Math.max(...boxes.map(fileH)) } : null;

  /** The design's stitches as one path, thinned: the preview only needs its shape. */
  const cloud = useMemo(() => {
    if (!plan || !bounds) return "";
    const step = Math.max(1, Math.floor(plan.flags.length / 6000));
    let d = "";
    let open = false;
    for (let i = 0; i < plan.flags.length; i += step) {
      if ((plan.flags[i] & FLAG.COMMANDS) !== 0) {
        open = false;
        continue;
      }
      d += `${open ? "L" : "M"}${plan.coords[2 * i].toFixed(1)} ${plan.coords[2 * i + 1].toFixed(1)}`;
      open = true;
    }
    return d;
  }, [plan, bounds]);

  // The design as it sews, in its own thread colours — the picture the designer
  // knows from the canvas. The pieces are laid over it, so the preview shows
  // which part of the design each piece carries, not a thin grey outline. It is
  // made after the first paint, so the split shows at once, and it is sized by
  // pixels: a small badge is as sharp in this box as a large quilt.
  const [picture, setPicture] = useState<Picture | null>(null);
  useEffect(() => {
    let live = true;
    setPicture(null);
    if (!plan || !bounds || !plan.flags.length) return;
    const t = setTimeout(() => {
      const long = Math.max(bounds.x1 - bounds.x0, bounds.y1 - bounds.y0, 1);
      try {
        const canvas = renderPicture(plan, {
          kind: "realistic",
          // the preview box is about 500 px wide; 1000 px keeps it sharp
          dpi: Math.min(2400, Math.max(30, (1000 / long) * 25.4)),
          margin: 0,
          background: "transparent",
          threadWeight: doc.options?.threadWeight,
          maxSide: 1000,
        });
        if (!canvas.width || !canvas.height || (canvas.width === 1 && canvas.height === 1)) return;
        if (!live) return;
        setPicture({
          url: canvas.toDataURL("image/png"),
          x: bounds.x0,
          y: bounds.y0,
          w: Math.max(0.1, bounds.x1 - bounds.x0),
          h: Math.max(0.1, bounds.y1 - bounds.y0),
        });
      } catch {
        // no canvas here: the line drawing below still shows the split
      }
    }, 30);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [plan, bounds, doc.options?.threadWeight]);

  const view = bounds ? { x0: bounds.x0 - 10, y0: bounds.y0 - 10, w: bounds.x1 - bounds.x0 + 20, h: bounds.y1 - bounds.y0 + 20 } : null;
  const base = cleanFileName(doc.name || "design") || "design";

  const doExport = async () => {
    if (!plan || !bounds) return;
    setBusy("Cutting the design into pieces…");
    try {
      const pieces = splitPieces(plan, opts);
      const write = dstWriteOptions(doc.machine);
      const entries: { name: string; bytes: Uint8Array }[] = [];
      for (const p of pieces) {
        setBusy(`Writing piece ${p.n + 1} of ${pieces.length}…`);
        const file = boxFileName(base, p.box);
        const pattern: DstPattern = { name: file.replace(/\.dst$/, ""), stitches: p.stitches, threads: plan.threads };
        entries.push({ name: file, bytes: await engine.writeDst(pattern, write) });
      }
      setBusy("Writing the sew order…");
      entries.push({
        name: `${base}_sew-order.txt`,
        bytes: new TextEncoder().encode(sewOrderText(base, pieces, opts, `${area.name} — ${area.width} × ${area.height} mm`)),
      });
      const name = `${base}_${pieces.length}-pieces.zip`;
      setBusy("Saving the archive…");
      const path = await saveFile(name, zip(entries), [{ name: "ZIP archive", extensions: ["zip"] }]);
      if (path) {
        toast(`Exported ${name}: ${pieces.length} pieces and the sew order`, "success");
        onClose();
      }
    } catch (e) {
      toast(`Export failed: ${(e as Error).message}`, "error");
    } finally {
      setBusy("");
    }
  };

  // a piece bigger than the hoop cannot be sewn in it, and a plan still being
  // worked out (or one that failed) would write the pieces of the design
  // before this one
  const canExport = !!plan && boxes.length > 0 && big === 0 && !busy && !planning && !planError;

  return (
    <Dialog
      live
      wide
      title="Export for a large design"
      onClose={onClose}
      footer={
        <>
          <span className={`text-sm ${boxes.length && !big && !planning ? "text-[var(--success-text)]" : "text-[var(--warning-text)]"}`}>
            {planning
              ? "Planning stitches…"
              : planError
                ? "The stitches could not be planned"
                : big
                  ? `${big} piece${big === 1 ? "" : "s"} bigger than the sewing area`
                  : boxes.length
                    ? `${boxes.length} piece${boxes.length === 1 ? "" : "s"} — every piece fits ${area.width} × ${area.height} mm`
                    : "No stitches to split"}
          </span>
          <div className="flex-1" />
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn
            variant="primary"
            disabled={!canExport}
            onClick={doExport}
            title={
              planning
                ? "The stitches are being worked out — the pieces follow"
                : planError
                  ? "The stitch preview failed — undo the last edit or check Issues"
                  : big
                    ? "Some pieces are bigger than the sewing area — add a row or a column"
                    : boxes.length
                      ? "Write one machine file for each piece, in a ZIP"
                      : "There are no stitches to split"
            }
          >
            {busy || (planning ? "Waiting for the stitches…" : `Export ${boxes.length} piece${boxes.length === 1 ? "" : "s"}`)}
          </Btn>
        </>
      }
    >
      <div className="grid min-h-[calc(var(--sp-unit)*105)] grid-cols-[300px_1fr] gap-[var(--sp-4-5)] max-[760px]:grid-cols-1">
        <div className="flex min-w-0 flex-col gap-3">
          <section className="flex flex-col gap-1.5">
            <h4 className="mx-0 mb-0 mt-1 text-[length:var(--fs-xs)] font-semibold uppercase tracking-[var(--track-caps-wide)] text-[var(--muted)]">Machine</h4>
            <p>
              <b>{hoop.name}</b> — {hoop.width} × {hoop.height} mm
            </p>
            {area.width < hoop.width || area.height < hoop.height ? (
              <p className="m-0 px-0.5 py-2.5 text-sm leading-normal text-[var(--warning-text)]">
                The machine's field is {area.width} × {area.height} mm, smaller than this hoop, so every piece is split to fit the field.
              </p>
            ) : (
              <p className="m-0 px-0.5 py-2.5 text-sm leading-normal text-[var(--muted)]">Every piece is split to fit this hoop. The outside of the design sets the split; the inside seams overlap.</p>
            )}
          </section>

          <section className="flex flex-col gap-1.5">
            <h4 className="mx-0 mb-0 mt-1 text-[length:var(--fs-xs)] font-semibold uppercase tracking-[var(--track-caps-wide)] text-[var(--muted)]">Split</h4>
            <Row label="Rows" title="How many pieces top to bottom">
              <Num value={opts.rows} step={1} min={1} max={20} onChange={(v) => set({ rows: Math.round(v) })} />
            </Row>
            <Row label="Columns" title="How many pieces left to right">
              <Num value={opts.cols} step={1} min={1} max={20} onChange={(v) => set({ cols: Math.round(v) })} />
            </Row>
            <Row label="Overlap" title="Doubled stitches along each shared seam: each piece reaches half of it across the seam">
              <Num value={opts.overlap} step={0.5} min={0} max={20} unit="mm" onChange={(v) => set({ overlap: v })} />
            </Row>
          </section>

          <section className="flex flex-col gap-1.5">
            <h4 className="mx-0 mb-0 mt-1 text-[length:var(--fs-xs)] font-semibold uppercase tracking-[var(--track-caps-wide)] text-[var(--muted)]">Frame line and marks</h4>
            <Row label="Frame line last" title="One running stitch around each piece, sewn after the design — you line the laser on it for the next hoop">
              <Toggle on={opts.frame} onChange={(on) => set({ frame: on })} />
            </Row>
            <Row label="Entry marks" title="A square with a cross at the start point of each piece, sewn by this piece and by the piece before it">
              <Toggle on={opts.marks} onChange={(on) => set({ marks: on })} />
            </Row>
            {opts.marks && (
              <>
                <Row label="Mark size" title="Side of the square, mm">
                  <Num value={opts.markSize} step={1} min={4} max={40} unit="mm" onChange={(v) => set({ markSize: v })} />
                </Row>
                <Row label="Mark inset" title="Distance of the mark from the piece's top-left corner, mm">
                  <Num value={opts.markInset} step={1} min={0} max={40} unit="mm" onChange={(v) => set({ markInset: v })} />
                </Row>
              </>
            )}
          </section>

          <section className="flex flex-col gap-1.5">
            <h4 className="mx-0 mb-0 mt-1 text-[length:var(--fs-xs)] font-semibold uppercase tracking-[var(--track-caps-wide)] text-[var(--muted)]">Pieces</h4>
            <div className="mt-2 flex flex-wrap items-start gap-1.5">
              {boxes.map((b, i) => (
                <Btn
                  key={`${b.row}-${b.col}`}
                  size="small"
                  variant={i === chosen ? "primary" : undefined}
                  className={tooBig(b) ? "text-[var(--danger-text)]" : undefined}
                  onClick={() => setSel(i)}
                  title={`Row ${b.row + 1}, column ${b.col + 1} — ${mm(boxWidth(b))} × ${mm(boxHeight(b))} mm${opts.marks ? `, ${mm(fileW(b))} × ${mm(fileH(b))} mm with its marks` : ""}`}
                >
                  {i + 1} · {mm(boxWidth(b))}×{mm(boxHeight(b))}
                </Btn>
              ))}
            </div>
            <p className="m-0 px-0.5 py-2.5 text-sm leading-normal text-[var(--muted)]">
              {counts.length ? `${counts.reduce((a, b) => a + b, 0).toLocaleString()} stitches sewn in ${boxes.length} pieces. ` : ""}
              Each piece sews the design, then the marks, then the frame line last.
              {opts.marks ? " A piece's file is larger than its box: it also carries the next pieces' entry marks." : ""}
            </p>
          </section>
        </div>

        <div className="flex min-w-0 flex-col gap-2.5">
          {view && (
            <div className="rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--panel)]" style={{ padding: "0", overflow: "hidden"}}>
              <svg
                viewBox={`${view.x0} ${view.y0} ${view.w} ${view.h}`}
                style={{ width: "100%", height: "auto", display: "block", background: "var(--canvas)"}}
              >
                {picture ? (
                  <image href={picture.url} x={picture.x} y={picture.y} width={picture.w} height={picture.h} preserveAspectRatio="none" />
                ) : (
                  <path d={cloud} fill="none" stroke="var(--muted)" strokeWidth={Math.max(0.4, view.w / 900)} strokeLinejoin="round" />
                )}

                {boxes.map((b, i) => (
                  <g key={`${b.row}-${b.col}`}>
                    <rect
                      x={b.x0}
                      y={b.y0}
                      width={boxWidth(b)}
                      height={boxHeight(b)}
                      fill={i === chosen ? "var(--accent-soft)" : "transparent"}
                      fillOpacity={i === chosen ? 0.1 : 1}
                      stroke={tooBig(b) ? "var(--danger)" : i === chosen ? "var(--accent)" : "var(--border-strong)"}
                      strokeWidth={Math.max(0.6, view.w / 400)}
                      strokeDasharray={i === chosen ? undefined : `${view.w / 60} ${view.w / 90}`}
                    />
                    <text
                      x={b.x0 + view.w / 90}
                      y={b.y0 + view.w / 55}
                      fontSize={view.w / 34}
                      fontWeight={600}
                      fill={i === chosen ? "var(--accent-text)" : "var(--faint)"}
                    >
                      {i + 1}
                    </text>
                  </g>
                ))}
              </svg>
              <p className="px-0.5 py-2.5 text-sm leading-normal text-[var(--muted)]" style={{ margin: "var(--sp-1-5) var(--sp-2) var(--sp-2)"}}>
                The design as it sews. The squares are the pieces; the bright one is the piece you picked.
              </p>
            </div>
          )}

          <div className="flex flex-col overflow-hidden rounded-[var(--r-md)] border border-[var(--border)]">
            <div className={`flex items-start gap-2 px-2.5 py-2 text-[length:var(--fs-md)] ${big ? "bg-[color-mix(in_srgb,var(--warning)_7%,transparent)]" : ""}`}>
              <div className="flex min-w-0 flex-col">
                <b>{big ? "Pieces bigger than the sewing area" : boxes.length ? "Every piece fits the sewing area" : "No stitches to split yet"}</b>
                <span className="text-xs text-[var(--muted)]">
                  {big
                    ? `Add a row or a column until every piece is inside ${area.width} × ${area.height} mm. A piece's file is larger than its box when it carries the next marks.`
                    : largest
                      ? `Largest piece with its marks: ${mm(largest.w)} × ${mm(largest.h)} mm.`
                      : "Draw or open a design first — the split needs stitches to cut."}
                </span>
              </div>
            </div>
            <div className="flex items-start gap-2 border-t border-[var(--border)] px-2.5 py-2 text-[length:var(--fs-md)]">
              <div className="flex min-w-0 flex-col">
                <b>Each piece builds the next template</b>
                <span className="text-xs text-[var(--muted)]">
                  The frame line and the entry marks are sewn last. When you hoop the next piece, put the needle on its entry mark and run the laser along the
                  sewn frame line — X and Y — before you sew.
                </span>
              </div>
            </div>
            {selected && (
              <div className="flex items-start gap-2 border-t border-[var(--border)] px-2.5 py-2 text-[length:var(--fs-md)]">
                <div className="flex min-w-0 flex-col">
                  <b>Piece {chosen + 1}</b>
                  <span className="text-xs text-[var(--muted)]">
                    {mm(boxWidth(selected))} × {mm(boxHeight(selected))} mm, {counts[chosen]?.toLocaleString() ?? 0} stitches
                    {opts.marks ? ` (${mm(fileW(selected))} × ${mm(fileH(selected))} mm with its marks)` : ""}
                    {opts.marks ? `, entry mark at ${mm(entryPoint(selected, opts)[0] - selected.x0)} mm from the left` : ""}
                    {opts.frame ? ", frame line last" : ""}.
                  </span>
                </div>
              </div>
            )}
          </div>

          <section className="flex flex-col gap-1.5">
            <h4 className="mx-0 mb-0 mt-1 text-[length:var(--fs-xs)] font-semibold uppercase tracking-[var(--track-caps-wide)] text-[var(--muted)]">What the archive holds</h4>
            <p className="m-0 px-0.5 py-2.5 text-sm leading-normal text-[var(--muted)]">
              {boxes.length
                ? `One DST for each piece (${boxFileName(base, boxes[0])}${boxes.length > 1 ? ` … ${boxFileName(base, boxes[boxes.length - 1])}` : ""}) and a text sheet with the order, the sizes and the steps at the machine.`
                : "The archive starts when the design has stitches: one DST for each piece and a text sheet with the sew order."}
            </p>
          </section>
        </div>
      </div>
    </Dialog>
  );
}
