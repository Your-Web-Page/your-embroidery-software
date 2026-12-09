// Divide a design for hoops: a design bigger than the frame is cut along a
// grid of seams. The sections move apart with a gap between them, so each one
// fits its hoop.

import { useState } from "react";
import { objectBounds, unionBoxes } from "../lib/geometry";
import {
  crosshairArm,
  DEFAULT_HOOP_GAP,
  DEFAULT_HOOP_SPLIT,
  gridFor,
  sectionFootprint,
  splitForHoops,
  wholeCrossingSeams,
  type HoopSplitOptions,
} from "../lib/hoopSplit";
import { loadMerged, safeSetItem } from "../lib/storage";
import { useStore } from "../store";
import { Dialog, Num, Row, Toggle, Btn } from "./ui";

const KEY = "yes.hoopSplit";

/** Millimetres to one decimal, as the dialog shows them. */
const round1 = (v: number) => Math.round(v * 10) / 10;

export function openHoopSplit() {
  useStore.getState().setDialog("hoopsplit");
}

export function HoopSplitDialog({ onClose }: { onClose: () => void }) {
  const doc = useStore((s) => s.doc);
  const box = unionBoxes(doc.objects.filter((x) => x.visible).map(objectBounds));
  const hasDesign = !!box;
  const [o, setO] = useState<HoopSplitOptions>(() => {
    // settings saved by an earlier version may still carry the crosses' fields
    const saved = loadMerged(KEY, DEFAULT_HOOP_SPLIT);
    const start: HoopSplitOptions = { cols: saved.cols, rows: saved.rows, gap: saved.gap ?? DEFAULT_HOOP_GAP, crosshairs: saved.crosshairs ?? true };
    // a design that needs dividing starts at the grid that fits its hoop
    const fit = box ? gridFor(box, doc.hoop) : null;
    return fit && fit.cols * fit.rows > 1 ? { ...start, ...fit } : start;
  });
  const set = (p: Partial<HoopSplitOptions>) =>
    setO((v) => {
      const next = { ...v, ...p };
      safeSetItem(KEY, JSON.stringify(next));
      return next;
    });
  const cell = box ? sectionFootprint(box, o.cols, o.rows) : { w: 0, h: 0 };
  const tooBig = !!box && (cell.w > doc.hoop.width + 1e-6 || cell.h > doc.hoop.height + 1e-6);
  const whole = box ? wholeCrossingSeams(doc, o.cols, o.rows) : 0;
  const blocked = !hasDesign || tooBig;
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
    if (r.cut) parts.push(`${r.cut} shape${r.cut === 1 ? "" : "s"} cut`);
    if (r.gap) parts.push(`${r.gap} mm apart`);
    if (r.crosshairs) parts.push(`${r.crosshairs} crosshair${r.crosshairs === 1 ? "" : "s"}`);
    s.toast(`Divided into ${parts.join(" · ")}`, "success");
    if (r.whole)
      s.toast(
        `${r.whole} locked shape${r.whole === 1 ? "" : "s"} still cross${r.whole === 1 ? "es" : ""} a seam and sew${r.whole === 1 ? "s" : ""} across the gap — unlock ${r.whole === 1 ? "it" : "them"} and divide again`,
        "info",
      );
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
                  ? "A section is bigger than the hoop — add a column or row, or pick a bigger hoop"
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
      <Row label="Gap between sections" title="How far apart the sections move after the split, so the seam is easy to see">
        <Num value={o.gap ?? DEFAULT_HOOP_GAP} step={5} min={0} max={400} unit="mm" onChange={(v) => set({ gap: v })} />
      </Row>
      <Row
        label="Crosshairs"
        title={`Three ${2 * crosshairArm()} mm crosses on each cut line: one for the direction, one for the alignment, one where the next section starts. The start cross is sewn first; the other two are sewn last. They sit on the cut line, so the crosses of two neighbouring sections overlap`}
      >
        <Toggle on={o.crosshairs} onChange={(v) => set({ crosshairs: v })} />
      </Row>
      {box && (
        <p className="hint">
          {`Design ${round1(box.w)} × ${round1(box.h)} mm in a ${doc.hoop.width} × ${doc.hoop.height} mm hoop — `}
          {`${o.cols} × ${o.rows} sections of ${round1(cell.w)} × ${round1(cell.h)} mm.`}
        </p>
      )}
      {tooBig && (
        <p className="hint warn">
          {`A section is ${round1(cell.w)} × ${round1(cell.h)} mm, which is bigger than the ${doc.hoop.width} × ${doc.hoop.height} mm hoop. Add a column or row, or pick a bigger hoop. Divide is blocked until it fits.`}
        </p>
      )}
      {whole > 0 && (
        <p className="hint warn">
          {`${whole} locked shape${whole === 1 ? "" : "s"} cross a seam and will stay whole. ${whole === 1 ? "It" : "They"} sew in the hoop ${whole === 1 ? "its" : "their"} middle falls in, so ${whole === 1 ? "it runs" : "they run"} across the gap. Unlock ${whole === 1 ? "it" : "them"} to divide ${whole === 1 ? "it" : "them"}.`}
        </p>
      )}
      {!box && <p className="hint warn">Draw or open a design first.</p>}
      <p className="hint">
        Each section becomes a group named for its hoop, sewn in order, and moves out on its own with the gap between it and its neighbours. Each cut side gets
        three crosses on the cut line: the <b>direction</b> cross, the <b>alignment</b> cross and the <b>start</b> cross, nearest the end of the cut. The start
        cross is sewn first, so the needle starts on its centre; the other two are sewn last, on top of the design. The section on the other side of the cut has
        crosses at the same points, so when you put the pieces back together the crosses overlap. Fills, satins and lines are cut along the seams, so no piece
        sews across the gap. A locked object keeps its shape and goes whole into the hoop its middle falls in.
      </p>
    </Dialog>
  );
}
