// Cross stitch for shapes: fill shapes get cross stitch settings and can be
// snapped to the grid, and the canvas grid goes on the cells. Pictures become
// cross stitch in Auto-digitize (Cross stitch output), which shares the colour
// work of every other style.

import { ArrowUpFromSquare as ImageUp } from "@gravity-ui/icons";
import { useState } from "react";
import { crossParams, gridOver, pixelate } from "../lib/crossStitch";
import { ringsToPaths } from "../lib/regions";
import { openDigitizer } from "../lib/actions";
import { flatten, objectBounds, unionBoxes } from "../lib/geometry";
import { useStore } from "../store";
import type { CrossKind, DesignObject, FillParams } from "../types";
import { Dialog, Num, Row, Seg, Slider, Toggle, Btn } from "./ui";

export const CROSS_KINDS: [CrossKind, string, string][] = [
  ["cross", "×", "Regular cross (×) — both diagonals; classic full cross-stitch coverage"],
  ["half", "/", "Half cross (/) — single diagonal; lighter density and half the thread"],
  ["upright", "+", "Upright cross (+) — vertical and horizontal arms; medium density with a woven look"],
  ["double", "✳", "Double cross — diagonal plus upright cross; denser, fuller coverage"],
  ["smyrna", "⁜", "Smyrna cross — regular cross topped with a raised upright cross; heaviest, most textured coverage"],
];

export function CrossStitchDialog({ onClose }: { onClose: () => void }) {
  const doc = useStore((s) => s.doc);
  const selection = useStore((s) => s.selection);
  const fills = doc.objects.filter((o) => selection.includes(o.id) && o.stitch.type === "fill" && o.paths.some((p) => p.closed));
  const [sx, setSx] = useState(2.5);
  const [sy, setSy] = useState(2.5);
  const [square, setSquare] = useState(true);
  const [kind, setKind] = useState<CrossKind>("cross");
  const [coverage, setCoverage] = useState(0.5);
  const [pixel, setPixel] = useState(true);
  const [noOverlap, setNoOverlap] = useState(true);
  const [grid, setGrid] = useState(true);
  const cellY = square ? sx : sy;
  const params: Partial<FillParams> = crossParams(sx, cellY, kind, coverage);

  const apply = () => {
    const s = useStore.getState();
    const ids = fills.map((o) => o.id);
    let dropped = 0;
    if (!pixel) {
      s.commit((d) => ({
        ...d,
        objects: d.objects.map((o) => (ids.includes(o.id) && o.stitch.type === "fill" ? { ...o, stitch: { ...o.stitch, ...params } } : o)),
      }));
    } else {
      const b = unionBoxes(fills.map(objectBounds));
      if (!b) return;
      const g = gridOver(b.x, b.y, b.w, b.h, sx, cellY);
      const shapes = fills.map((o) => ({ rings: o.paths.filter((p) => p.closed).map((p) => flatten(p, 12)) }));
      const cut = pixelate(shapes, g, coverage, noOverlap);
      dropped = cut.filter((c) => !c.length).length;
      s.commit((d) => ({
        ...d,
        objects: d.objects
          .map((o) => {
            const k = ids.indexOf(o.id);
            if (k < 0 || o.stitch.type !== "fill") return o;
            return cut[k].length ? { ...o, paths: ringsToPaths(cut[k]), stitch: { ...o.stitch, ...params } } : null;
          })
          .filter((o): o is DesignObject => !!o),
      }));
    }
    if (grid) s.set({ showGrid: true, gridStep: sx });
    if (dropped > 0) {
      const kept = fills.length - dropped;
      s.toast(
        kept
          ? `${kept} shape${kept === 1 ? "" : "s"} set as cross stitch, snapped to the grid (${dropped} tiny shape${dropped === 1 ? "" : "s"} dropped — smaller than one cell)`
          : `All ${dropped} shape${dropped === 1 ? "" : "s"} were smaller than one cell and dropped — undo and try a smaller cell size or lower coverage`,
        "info",
      );
    } else {
      s.toast(`${fills.length} shape${fills.length === 1 ? "" : "s"} set as cross stitch${pixel ? ", snapped to the grid" : ""}`, "success");
    }
    onClose();
  };

  return (
    <Dialog
      title="Cross stitch shapes"
      onClose={onClose}
      footer={
        <>
          <Btn
            variant="subtle"
            title="Convert a photo or artwork into cross stitch in Auto-digitize"
            onClick={() => {
              onClose();
              openDigitizer("cross");
            }}
          >
            <ImageUp width={14} height={14} /> From a picture…
          </Btn>
          <div className="flex-1" />
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn
            variant="primary"
            disabled={!fills.length}
            title={
              !fills.length
                ? "Select at least one closed fill shape on the canvas first"
                : `Convert ${fills.length} closed fill shape${fills.length === 1 ? "" : "s"} to cross stitch${pixel ? " and snap to the grid" : ""}`
            }
            onClick={apply}
          >
            {fills.length ? `Make cross stitch (${fills.length})` : "Make cross stitch"}
          </Btn>
        </>
      }
    >
      {!fills.length && <p className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]">Select one or more closed fill shapes to stitch as crosses — or convert a picture in Auto-digitize.</p>}
      <Row label="Cell size" title="Physical width and height of one cross-stitch cell in millimetres — larger cells use fewer, bolder crosses">
        <span className="flex min-w-0 flex-wrap items-center gap-[var(--sp-1-5)]">
          <span className={`flex min-w-0 items-center gap-[var(--sp-1-5)] ${square ? "flex-1" : "min-w-[calc(var(--sp-unit)*18)] flex-1"}`}>
            <span className="min-w-0 flex-1" title={square ? "Width and height of each square cross cell" : "Cell width (horizontal size of each cross)"}>
              <Num value={sx} step={0.1} min={0.8} max={12} unit="mm" onChange={setSx} />
            </span>
            {!square && (
              <>
                <span className="whitespace-nowrap text-[length:var(--fs-sm)] tabular-nums text-[var(--muted)]">×</span>
                <span className="min-w-0 flex-1" title="Cell height (vertical size of each cross)">
                  <Num value={sy} step={0.1} min={0.8} max={12} unit="mm" onChange={setSy} />
                </span>
              </>
            )}
          </span>
          <span className="flex shrink-0 items-center gap-[var(--sp-1-5)]">
            <span className="whitespace-nowrap text-[length:var(--fs-sm)] tabular-nums text-[var(--muted)]" title="Lock cell width and height together for square crosses">
              Square
            </span>
            <Toggle on={square} onChange={setSquare} title="Lock cell width and height together for square crosses" />
          </span>
        </span>
      </Row>
      <Row label="Stitches" title="Cross stitch pattern — denser styles cover more fabric and use more thread">
        <Seg value={kind} options={CROSS_KINDS} onChange={(k) => setKind(k)} />
      </Row>
      <p className="text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]" style={{ margin: "var(--sp-0-5) 0 var(--sp-1)"}}>
        {CROSS_KINDS.find(([k]) => k === kind)?.[2]}
      </p>
      <Row
        label="Coverage"
        title="How much of a grid cell must sit inside a shape to receive a cross — lower includes more edge cells, higher trims jagged edges"
      >
        <Slider min={10} max={100} step={5} digits={0} unit="%" value={Math.round(coverage * 100)} onChange={(v) => setCoverage(v / 100)} />
      </Row>
      <Row label="Snap to grid" title="Replace smooth outlines with the exact grid cells that will be sewn — makes each cross area editable as stepped shapes">
        <Toggle on={pixel} onChange={setPixel} />
      </Row>
      {pixel && (
        <Row label="No overlaps" title="When shapes overlap on the same grid cell, keep only the one in front — prevents double-dense stacked crosses">
          <Toggle on={noOverlap} onChange={setNoOverlap} />
        </Row>
      )}
      <Row label="Grid on the cells" title="Turn on the canvas grid at this cell size so you can align and edit crosses cleanly">
        <Toggle on={grid} onChange={setGrid} />
      </Row>
    </Dialog>
  );
}
