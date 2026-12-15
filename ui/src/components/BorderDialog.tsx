// Border & frame generator dialog: choose a classic satin frame, a leafy
// wreath, scrollwork, a geometric edge or scallops, preview it against the
// selection/hoop, and add it as real stitch objects.

import { useMemo, useState } from "react";
import { buildBorder, borderContentBox, type BorderShape, type BorderStyle } from "../lib/borders";
import { flatten } from "../lib/geometry";
import { needleOfThread } from "../lib/needleBoard";
import { ensureNeedleThread, withNeedleThread } from "../lib/needleBoardStore";
import { setupOfDesign, spoolsOf, useMachineSetups } from "../lib/needleSetup";
import { RAISED_MIN_WIDTH, RELIEF_OPTIONS, type Relief } from "../lib/relief";
import { useStore } from "../store";
import type { DesignObject } from "../types";
import { NeedleSelect } from "./NeedleSelect";
import { Btn, Dialog, Num, Row, Seg, Toggle } from "./ui";

const STYLES: [BorderStyle, string, string][] = [
  ["satin", "Satin frame", "A clean satin column around the design — classic patch and badge border"],
  ["wreath", "Wreath", "A vine with leaves repeated around the frame, like a floral wreath"],
  ["scroll", "Scrollwork", "Elegant corner scrolls with optional edge curls"],
  ["geometric", "Geometric", "A square-wave / zig-zag key edge around the design"],
  ["scallop", "Scalloped", "A soft repeating scalloped edge"],
];

function previewPath(o: DesignObject): string {
  return o.paths
    .map((sp) => {
      const pts = flatten(sp, 10);
      if (!pts.length) return "";
      return `M${pts.map((p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`).join("L")}${sp.closed ? "Z" : ""}`;
    })
    .join(" ");
}

export function BorderDialog({ onClose }: { onClose: () => void }) {
  const doc = useStore((s) => s.doc);
  const selection = useStore((s) => s.selection);
  useMachineSetups();
  const spools = spoolsOf(setupOfDesign(doc.machine.profile), doc.threads);
  const pickedThread = doc.objects.find((o) => selection.includes(o.id))?.thread;
  const pickedNeedle = needleOfThread(doc.threads.find((t) => t.id === pickedThread));
  const [needle, setNeedle] = useState(() => Math.max(0, pickedNeedle));
  const safeNeedle = spools.length ? Math.min(Math.max(0, needle), spools.length - 1) : 0;
  const base = useMemo(() => withNeedleThread(doc, safeNeedle), [doc, safeNeedle]);
  const thread = base?.threadId ?? "";
  const [style, setStyle] = useState<BorderStyle>("satin");
  const [shape, setShape] = useState<BorderShape>("rect");
  const [margin, setMargin] = useState(5);
  const [width, setWidth] = useState(4);
  const [relief, setRelief] = useState<Relief>("flat");
  const [repeats, setRepeats] = useState(18);
  const [ornaments, setOrnaments] = useState(false);
  const ids = useMemo(() => selection.filter((id) => doc.objects.some((o) => o.id === id && o.visible)), [selection, doc.objects]);
  const built = useMemo(
    () => buildBorder(base?.doc ?? doc, ids, { style, shape, margin, width, thread, ornaments, repeats, relief }),
    [base, doc, ids, style, shape, margin, width, thread, ornaments, repeats, relief],
  );
  const content = borderContentBox(doc, ids);
  const color = spools[safeNeedle]?.color ?? "#1f2a56";
  const view = { x: -2, y: -2, w: doc.hoop.width + 4, h: doc.hoop.height + 4 };
  const pathCount = built.objects.reduce((n, o) => n + o.paths.length, 0);
  const size = built.box;

  const apply = () => {
    const s = useStore.getState();
    const current = s.selection.filter((id) => s.doc.objects.some((o) => o.id === id && o.visible));
    const threadId = ensureNeedleThread(safeNeedle, true) ?? thread;
    const now = useStore.getState();
    const made = buildBorder(now.doc, current, { style, shape, margin, width, thread: threadId, ornaments, repeats, relief });
    if (!made.objects.length) return s.toast("Nothing was made — choose another style", "error");
    s.addObjects(made.objects, made.threads);
    s.select(made.objects.map((o) => o.id));
    const n = made.objects.length;
    s.toast(
      `${style === "satin" ? "Satin" : style === "wreath" ? "Wreath" : style === "scroll" ? "Scroll" : style === "geometric" ? "Geometric" : "Scalloped"} frame added · ${n} object${n === 1 ? "" : "s"}${made.clipped ? " · fitted inside the hoop" : ""}`,
      "success",
    );
    onClose();
  };

  return (
    <Dialog
      wide
      title="Border & frame"
      onClose={onClose}
      footer={
        <>
          <span className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">
            {Math.round(size.w * 10) / 10} × {Math.round(size.h * 10) / 10} mm · {pathCount} path{pathCount === 1 ? "" : "s"}
          </span>
          <div className="flex-1" />
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn variant="primary" disabled={!built.objects.length} onClick={apply} title="Add the frame as new stitch objects">
            Add frame
          </Btn>
        </>
      }
    >
      <div className="grid grid-cols-[minmax(260px,1fr)_230px] items-start gap-[var(--sp-4)] [&>*]:min-w-0 max-[700px]:grid-cols-[minmax(0,1fr)]">
        <div>
          <Row label="Style">
            <Seg value={style} options={STYLES} onChange={setStyle} full />
          </Row>
          <Row label="Shape" title="A rectangle follows the selection's box; an oval is softer and rounder">
            <Seg
              value={shape}
              options={
                [
                  ["rect", "Rectangle", "A clean rectangular frame"],
                  ["oval", "Oval", "A smooth oval / elliptical frame"],
                ] as const
              }
              onChange={setShape}
            />
          </Row>
          <Row label="Margin" title="Space between the selection and the inside edge of the frame">
            <Num value={margin} unit="mm" step={0.5} min={0} max={60} onChange={setMargin} />
          </Row>
          <Row label={style === "geometric" ? "Weight" : "Width"} title="Satin column width, or the weight of a decorative line">
            <Num value={width} unit="mm" step={0.1} min={0.4} max={8} onChange={setWidth} />
          </Row>
          {style === "satin" && (
            <Row label="Relief" title="Flat on the fabric; Raised, built up from inner layers under the frame; or Raised over foam, sewn over a foam sheet">
              <Seg
                full
                value={relief}
                options={RELIEF_OPTIONS}
                onChange={(v) => {
                  setRelief(v);
                  if (v === "raised" && width < RAISED_MIN_WIDTH) setWidth(RAISED_MIN_WIDTH);
                }}
              />
            </Row>
          )}
          {(style === "wreath" || style === "scallop") && (
            <Row label={style === "wreath" ? "Leaves" : "Scallops"} title="How many repeats go around the frame">
              <Num value={repeats} step={1} min={6} max={48} digits={0} onChange={(v) => setRepeats(Math.max(6, Math.round(v)))} />
            </Row>
          )}
          <Row label="Corner ornaments" title="Add little stitched flowers at the corners (or compass points on an oval)">
            <Toggle on={ornaments} onChange={setOrnaments} />
          </Row>
          <Row label="Needle" title="The machine needle that sews the frame">
            <NeedleSelect value={safeNeedle} onChange={setNeedle} title="The machine needle that sews the frame" />
          </Row>
          <p className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">
            {ids.length
              ? `Framing ${ids.length} selected object${ids.length === 1 ? "" : "s"}${content ? ` (${Math.round(content.w * 10) / 10} × ${Math.round(content.h * 10) / 10} mm)` : ""}.`
              : "Nothing is selected — the frame goes around the hoop."}{" "}
            The new frame is added above the design and selected, so you can move or change it. Dimensions include the stitched width and ornaments.
          </p>
          {built.clipped && (
            <p className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--warning-text)]">
              The design is already close to the edge of the hoop. The frame was fitted inside the hoop; reduce the margin or the border width for more
              breathing room.
            </p>
          )}
        </div>
        <div>
          <div style={{ border: "1px solid var(--border)", borderRadius: "var(--r-lg)", background: "var(--canvas, var(--bg))", padding: "var(--sp-1-5)"}}>
            <svg
              viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
              width="100%"
              height={220}
              preserveAspectRatio="xMidYMid meet"
              role="img"
              aria-label="Border preview"
            >
              <rect
                x={0}
                y={0}
                width={doc.hoop.width}
                height={doc.hoop.height}
                fill="transparent"
                stroke="var(--muted)"
                strokeWidth={Math.max(0.25, Math.min(view.w, view.h) / 450)}
                strokeDasharray={`${Math.max(0.8, Math.min(view.w, view.h) / 80)} ${Math.max(0.8, Math.min(view.w, view.h) / 80)}`}
              />
              {content && (
                <rect
                  x={content.x}
                  y={content.y}
                  width={content.w}
                  height={content.h}
                  fill="var(--preview-fill)"
                  stroke="var(--muted)"
                  strokeWidth={Math.max(0.2, Math.min(view.w, view.h) / 600)}
                />
              )}
              {built.objects.map((o) => (
                <path
                  key={o.id}
                  d={previewPath(o)}
                  fill="none"
                  stroke={color}
                  strokeWidth={o.stitch.type === "satin" ? Math.max(0.5, o.stitch.width) : Math.max(0.35, width * 0.5)}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity={o.name === "Corner ornaments" || o.name === "Wreath leaves" ? 0.82 : 1}
                />
              ))}
            </svg>
          </div>
          <p className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]" style={{ marginBottom: "0"}}>
            Preview shows the stitched frame in the selected needle's colour. The dashed line is the hoop; the shaded box is the current selection.
          </p>
        </div>
      </div>
    </Dialog>
  );
}
