// Divide a design for hoops: a design bigger than the frame is cut along a
// grid of seams. The sections move apart with a gap between them, and each
// side of every seam gets two registration crosses at the ends of that side,
// set a small distance from the design, so the next hoop lines up on them.

import { useState } from "react";
import { objectBounds, unionBoxes } from "../lib/geometry";
import { crossReach, DEFAULT_HOOP_SPLIT, gapMinimum, gridFor, splitForHoops, wholeCrossingSeams, type HoopSplitOptions } from "../lib/hoopSplit";
import { loadMerged, safeSetItem } from "../lib/storage";
import { useStore } from "../store";
import { Dialog, Num, Row, Toggle, Btn } from "./ui";

const KEY = "yes.hoopSplit";

export function openHoopSplit() {
  useStore.getState().setDialog("hoopsplit");
}

/** The section size the grid gives, mm. */
const each = (size: number, parts: number) => Math.round((size / parts) * 10) / 10;

export function HoopSplitDialog({ onClose }: { onClose: () => void }) {
  const doc = useStore((s) => s.doc);
  const box = unionBoxes(doc.objects.filter((x) => x.visible).map(objectBounds));
  const hasDesign = !!box;
  const [o, setO] = useState<HoopSplitOptions>(() => {
    const saved = loadMerged(KEY, DEFAULT_HOOP_SPLIT);
    // settings from a smaller cross keep a gap that is too small for this one
    const start = { ...saved, gap: saved.marks ? Math.max(saved.gap ?? DEFAULT_HOOP_SPLIT.gap!, gapMinimum(saved.markSize)) : saved.gap };
    // a design that needs dividing starts at the grid that fits its hoop with room for the crosses
    const fit = box ? gridFor(box, doc.hoop, saved.marks ? crossReach(saved.markSize) : 0) : null;
    return fit && fit.cols * fit.rows > 1 ? { ...start, ...fit } : start;
  });
  const set = (p: Partial<HoopSplitOptions>) =>
    setO((v) => {
      const next = { ...v, ...p };
      if (next.marks) next.gap = Math.max(next.gap ?? DEFAULT_HOOP_SPLIT.gap!, gapMinimum(next.markSize));
      safeSetItem(KEY, JSON.stringify(next));
      return next;
    });
  // a section plus the crosses on its four sides, mm: its footprint in the frame
  const grow = o.marks ? 2 * crossReach(o.markSize) : 0;
  const withMarksW = box ? Math.round((each(box.w, o.cols) + grow) * 10) / 10 : 0;
  const withMarksH = box ? Math.round((each(box.h, o.rows) + grow) * 10) / 10 : 0;
  const tooBig = !!box && (withMarksW > doc.hoop.width + 1e-6 || withMarksH > doc.hoop.height + 1e-6);
  const whole = box ? wholeCrossingSeams(doc, o.cols, o.rows) : 0;
  const blocked = !hasDesign || tooBig || whole > 0;
  const divide = () => {
    const s = useStore.getState();
    const r = splitForHoops(s.doc, o);
    if (!r) {
      s.toast("Nothing visible to divide — draw or open a design first", "error");
      return;
    }
    s.commit(() => r.doc);
    s.select([]);
    const parts = [`${r.sections.length} hoops`];
    if (r.cut) parts.push(`${r.cut} fill${r.cut === 1 ? "" : "s"} cut`);
    if (r.marks) parts.push(`${r.marks} registration cross${r.marks === 1 ? "" : "es"}`);
    if (r.gap) parts.push(`${r.gap} mm apart`);
    s.toast(`Divided into ${parts.join(" · ")}`, "success");
    if (r.whole) s.toast(`${r.whole} shape${r.whole === 1 ? "" : "s"} still cross a seam — cut those with the cutter (C) if they must be divided`, "info");
    onClose();
  };
  return (
    <Dialog
      live
      title="Divide for hoops"
      onClose={onClose}
      footer={
        <>
          <div className="spacer" />
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn
            variant="primary"
            disabled={blocked}
            onClick={divide}
            title={
              !hasDesign
                ? "Draw or open a design first"
                : tooBig
                  ? "The section with its crosses is bigger than the hoop — add a column or row, or pick a bigger hoop"
                  : whole > 0
                    ? `Cut the ${whole === 1 ? "shape" : "shapes"} that cross a seam with the cutter (C) first`
                    : "Cut the design into these sections, one group per hoop"
            }
          >
            Divide
          </Btn>
        </>
      }
    >
      <Row label="Columns" title="Sections across the design — more columns for a wide design">
        <Num value={o.cols} step={1} min={1} max={12} digits={0} onChange={(v) => set({ cols: Math.round(v) })} />
      </Row>
      <Row label="Rows" title="Sections down the design — more rows for a tall design">
        <Num value={o.rows} step={1} min={1} max={12} digits={0} onChange={(v) => set({ rows: Math.round(v) })} />
      </Row>
      <Row
        label="Gap between sections"
        title="How far apart the sections move after the split, so the seam and its crosses are easy to see — at least enough to keep the two crosses off the artwork and a clear space between their tips"
      >
        <Num
          value={o.gap ?? DEFAULT_HOOP_SPLIT.gap!}
          step={5}
          min={o.marks ? gapMinimum(o.markSize) : 0}
          max={400}
          unit="mm"
          onChange={(v) => set({ gap: v })}
        />
      </Row>
      <Row
        label="Registration crosses"
        title="Stitch two small crosses on each side of every seam, one at each end, in the gap between the sections — line the next hoop up on them and measure the alignment"
      >
        <Toggle on={o.marks} onChange={(v) => set({ marks: v })} />
      </Row>
      {o.marks && (
        <Row label="Cross size" title="Arm length of the cross — long enough to find on the fabric, short enough not to show beside the design">
          <Num value={o.markSize} step={1} min={1} max={50} unit="mm" onChange={(v) => set({ markSize: v })} />
        </Row>
      )}
      {box && (
        <p className="hint">
          {`Design ${Math.round(box.w * 10) / 10} × ${Math.round(box.h * 10) / 10} mm in a ${doc.hoop.width} × ${doc.hoop.height} mm hoop — `}
          {`${o.cols} × ${o.rows} sections of ${each(box.w, o.cols)} × ${each(box.h, o.rows)} mm`}
          {grow ? `, or ${withMarksW} × ${withMarksH} mm with their crosses.` : "."}
        </p>
      )}
      {tooBig && (
        <p className="hint warn">
          {`A section with its crosses is ${withMarksW} × ${withMarksH} mm, which is bigger than the ${doc.hoop.width} × ${doc.hoop.height} mm hoop. Add a column or row, or pick a bigger hoop. Divide is blocked until it fits.`}
        </p>
      )}
      {whole > 0 && (
        <p className="hint warn">
          {`${whole} shape${whole === 1 ? "" : "s"} cross a seam and will stay whole — a satin, a line or a locked fill. Cut ${whole === 1 ? "it" : "them"} with the cutter (C) at each seam first. Divide is blocked until you do, or a hoop would sew across the gap.`}
        </p>
      )}
      {!box && <p className="hint warn">Draw or open a design first.</p>}
      <p className="hint">
        Each section becomes a group named for its hoop, sewn in order, and moves out on its own with the gap between it and its neighbours. Each side of every
        seam gets two crosses, one at each end, sewn first in their hoop. Fills are cut along the seams; satins, running lines, appliqué and locked objects keep
        their shape and go whole into the hoop their middle falls in, so cut those across a seam with the cutter (C) first if they must be divided. Sew the
        first hoop, then line the next one up on its crosses before you start it.
      </p>
    </Dialog>
  );
}
