// Export for a large design: the design is cut into rows and columns of pieces
// that each fit the hoop. Every piece is one machine file; each piece ends with
// its frame line, and it sews the entry mark of the next pieces, so the fabric
// carries the target of the next hoop (lib/largeDesign.ts does the work).

import { useMemo, useState } from "react";
import { engine } from "../engine/client";
import { countsPerBox, entryPoint, planBounds, sewOrderText, splitBoxes, splitPieces, SPLIT_DEFAULTS, type SplitOptions } from "../lib/largeDesign";
import { cleanFileName } from "../lib/machines";
import { setupOfDesign, useMachineSetups } from "../lib/needleSetup";
import { saveFile } from "../lib/platform";
import { zip } from "../lib/zip";
import { useStore } from "../store";
import { FLAG, type DstPattern } from "../types";
import { Btn, Dialog, Num, Row, Toggle } from "./ui";

/** The biggest hoop of the design's machine: pieces are split to fit it. */
function biggestHoop() {
  const doc = useStore.getState().doc;
  const hoops = setupOfDesign(doc.machine.profile).hoops;
  const here = doc.hoop ? hoops.find((h) => h.width === doc.hoop.width && h.height === doc.hoop.height) : undefined;
  if (here) return here;
  return [...hoops].sort((a, b) => b.width * b.height - a.width * a.height)[0] ?? { name: "Hoop", width: doc.hoop.width, height: doc.hoop.height };
}

const mm = (v: number) => (Math.round(v * 10) / 10).toFixed(1);

export function LargeDesignDialog({ onClose }: { onClose: () => void }) {
  const doc = useStore((s) => s.doc);
  const plan = useStore((s) => s.plan);
  const toast = useStore((s) => s.toast);
  useMachineSetups();
  const hoop = useMemo(biggestHoop, [doc.hoop, doc.machine.profile]);
  const [opts, setOpts] = useState<SplitOptions>(SPLIT_DEFAULTS);
  const [sel, setSel] = useState(0);
  const [busy, setBusy] = useState("");

  const set = (patch: Partial<SplitOptions>) => setOpts((o) => ({ ...o, ...patch }));
  const bounds = useMemo(() => (plan ? planBounds(plan) : null), [plan]);
  const boxes = useMemo(() => (bounds ? splitBoxes(bounds, opts) : []), [bounds, opts]);
  const counts = useMemo(() => (plan && boxes.length ? countsPerBox(plan, boxes) : []), [plan, boxes]);
  const selected = boxes[Math.min(sel, Math.max(0, boxes.length - 1))];
  const tooBig = (b: { x1: number; x0: number; y1: number; y0: number }) => b.x1 - b.x0 > hoop.width + 0.01 || b.y1 - b.y0 > hoop.height + 0.01;
  const big = boxes.filter(tooBig).length;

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

  const view = bounds ? { x0: bounds.x0 - 10, y0: bounds.y0 - 10, w: bounds.x1 - bounds.x0 + 20, h: bounds.y1 - bounds.y0 + 20 } : null;
  const base = cleanFileName(doc.name || "design") || "design";
  const fileName = (b: { row: number; col: number }) => `${base}_r${b.row + 1}c${b.col + 1}.dst`;

  const doExport = async () => {
    if (!plan || !bounds) return;
    setBusy("Cutting the design into pieces…");
    try {
      const pieces = splitPieces(plan, opts);
      const write = {
        trimJumps: doc.machine.dstTrimJumps ?? 3,
        trimSize: doc.machine.dstTrimSize ?? 0.2,
        terminator: doc.machine.dstTerminator ?? false,
        pad: doc.machine.dstPad ?? false,
      };
      const entries: { name: string; bytes: Uint8Array }[] = [];
      for (const p of pieces) {
        setBusy(`Writing piece ${p.n + 1} of ${pieces.length}…`);
        const pattern: DstPattern = { name: fileName(p.box).replace(/\.dst$/, ""), stitches: p.stitches, threads: plan.threads };
        entries.push({ name: fileName(p.box), bytes: await engine.writeDst(pattern, write) });
      }
      setBusy("Writing the sew order…");
      entries.push({
        name: `${base}_sew-order.txt`,
        bytes: new TextEncoder().encode(sewOrderText(base, pieces, opts, `${hoop.name} — ${hoop.width} × ${hoop.height} mm`)),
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

  const canExport = !!plan && boxes.length > 0 && !busy;

  return (
    <Dialog
      live
      wide
      title="Export for a large design"
      onClose={onClose}
      footer={
        <>
          <span className={`xp-verdict ${big ? "warn" : "ok"}`}>
            {big
              ? `${big} piece${big === 1 ? "" : "s"} bigger than the hoop`
              : boxes.length
                ? `${boxes.length} pieces — every piece fits ${hoop.width} × ${hoop.height} mm`
                : "No stitches to split"}
          </span>
          <div className="spacer" />
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn
            variant="primary"
            disabled={!canExport}
            onClick={doExport}
            title={big ? "Some pieces are bigger than the hoop — add a row or a column" : "Write one machine file for each piece, in a ZIP"}
          >
            {busy || `Export ${boxes.length || ""} pieces`}
          </Btn>
        </>
      }
    >
      <div className="xp">
        <div className="xp-side">
          <section className="xp-sec">
            <h4>Machine</h4>
            <p>
              <b>{hoop.name}</b> — {hoop.width} × {hoop.height} mm
            </p>
            <p className="hint">Every piece is split to fit this hoop. The outside of the design sets the split; the inside seams overlap.</p>
          </section>

          <section className="xp-sec">
            <h4>Split</h4>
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

          <section className="xp-sec">
            <h4>Frame line and marks</h4>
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

          <section className="xp-sec">
            <h4>Pieces</h4>
            <div className="xp-origin-row" style={{ flexWrap: "wrap", gap: 6 }}>
              {boxes.map((b, i) => (
                <Btn
                  key={`${b.row}-${b.col}`}
                  size="small"
                  variant={i === sel ? "primary" : undefined}
                  className={tooBig(b) ? "danger" : ""}
                  onClick={() => setSel(i)}
                  title={`Row ${b.row + 1}, column ${b.col + 1} — ${mm(b.x1 - b.x0)} × ${mm(b.y1 - b.y0)} mm`}
                >
                  {i + 1} · {mm(b.x1 - b.x0)}×{mm(b.y1 - b.y0)}
                </Btn>
              ))}
            </div>
            <p className="hint">
              {counts.length ? `${counts.reduce((a, b) => a + b, 0).toLocaleString()} stitches in ${boxes.length} pieces. ` : ""}
              Each piece sews the design, then the marks, then the frame line last.
            </p>
          </section>
        </div>

        <div className="xp-main">
          {view && (
            <div className="stat-card" style={{ padding: 0, overflow: "hidden" }}>
              <svg
                viewBox={`${view.x0} ${view.y0} ${view.w} ${view.h}`}
                style={{ width: "100%", height: "auto", display: "block", background: "var(--canvas)" }}
              >
                <path d={cloud} fill="none" stroke="var(--muted)" strokeWidth={Math.max(0.4, view.w / 900)} strokeLinejoin="round" />
                {boxes.map((b, i) => (
                  <g key={`${b.row}-${b.col}`}>
                    <rect
                      x={b.x0}
                      y={b.y0}
                      width={b.x1 - b.x0}
                      height={b.y1 - b.y0}
                      fill={i === sel ? "var(--accent-soft)" : "transparent"}
                      stroke={tooBig(b) ? "var(--danger)" : i === sel ? "var(--accent)" : "var(--border-strong)"}
                      strokeWidth={Math.max(0.6, view.w / 400)}
                      strokeDasharray={i === sel ? undefined : `${view.w / 60} ${view.w / 90}`}
                    />
                    <text
                      x={b.x0 + view.w / 90}
                      y={b.y0 + view.w / 55}
                      fontSize={view.w / 34}
                      fontWeight={600}
                      fill={i === sel ? "var(--accent-text)" : "var(--faint)"}
                    >
                      {i + 1}
                    </text>
                  </g>
                ))}
              </svg>
            </div>
          )}

          <div className="xp-checks">
            <div className={`xp-check ${big ? "warn" : "ok"}`}>
              <div>
                <b>{big ? "Pieces bigger than the hoop" : "Every piece fits the hoop"}</b>
                <span>
                  {big
                    ? "Add a row or a column until each piece is inside the hoop."
                    : `Largest piece: ${mm(Math.max(...boxes.map((b) => b.x1 - b.x0)))} × ${mm(Math.max(...boxes.map((b) => b.y1 - b.y0)))} mm.`}
                </span>
              </div>
            </div>
            <div className="xp-check ok">
              <div>
                <b>Each piece builds the next template</b>
                <span>
                  The frame line and the entry marks are sewn last. When you hoop the next piece, put the needle on its entry mark and run the laser along the
                  sewn frame line — X and Y — before you sew.
                </span>
              </div>
            </div>
            {selected && (
              <div className="xp-check ok">
                <div>
                  <b>Piece {sel + 1}</b>
                  <span>
                    {mm(selected.x1 - selected.x0)} × {mm(selected.y1 - selected.y0)} mm, {counts[sel]?.toLocaleString() ?? 0} design stitches
                    {opts.marks ? `, entry mark at ${mm(entryPoint(selected, opts)[0] - selected.x0)} mm from the left` : ""}
                    {opts.frame ? ", frame line last" : ""}.
                  </span>
                </div>
              </div>
            )}
          </div>

          <section className="xp-sec">
            <h4>What the archive holds</h4>
            <p className="hint">
              One DST for each piece ({fileName(boxes[0])}
              {boxes.length > 1 ? ` … ${fileName(boxes[boxes.length - 1])}` : ""}) and a text sheet with the order, the sizes and the steps at the machine.
            </p>
          </section>
        </div>
      </div>
    </Dialog>
  );
}
