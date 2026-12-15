// Arrange toolbar (align / distribute / mirror) and the arranging
// dialogs: Wreath · Kaleidoscope · Mirror-merge · Grid, Outlines & offsets, Colour
// blending.

import { ArrowsExpandHorizontal as FlipHorizontal2, ArrowsExpandVertical as FlipVertical2, ObjectsAlignBottom as AlignEndHorizontal, ObjectsAlignCenterHorizontal as AlignCenterHorizontal, ObjectsAlignCenterVertical as AlignCenterVertical, ObjectsAlignJustifyHorizontal as AlignHorizontalDistributeCenter, ObjectsAlignJustifyVertical as AlignVerticalDistributeCenter, ObjectsAlignLeft as AlignStartVertical, ObjectsAlignRight as AlignEndVertical, ObjectsAlignTop as AlignStartHorizontal, Target as Crosshair } from "@gravity-ui/icons";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  align,
  distribute,
  gridSelection,
  mirrorSelection,
  outlineObject,
  repeatSelection,
  repeatTransforms,
  withOutline,
  type OutlineKind,
  type OutlineOptions,
  type RepeatMode,
} from "../lib/arrange";
import { colourChanges, gridBox, gridCells, gridSequence, MAX_PIECES, type GridColours, type GridOrder } from "../lib/grid";
import { centerInHoop } from "../lib/actions";
import { applyMat, objectBounds, unionBoxes } from "../lib/geometry";
import { needleOfThread } from "../lib/needleBoard";
import { withNeedleThread } from "../lib/needleBoardStore";
import { setupOfDesign, spoolsOf, useMachineSetups } from "../lib/needleSetup";
import { useStore } from "../store";
import type { DesignObject, Vec2 } from "../types";
import { NeedleSelect } from "./NeedleSelect";
import { Dialog, Num, Row, Seg, Toggle, Btn } from "./ui";
import { RAISED_MIN_WIDTH, RELIEF_OPTIONS, type Relief } from "../lib/relief";
import { loadMerged, safeSetItem } from "../lib/storage";

/** Align / distribute / mirror buttons for the context bar. */
export function ArrangeButtons({ count }: { count: number }) {
  const b = (title: string, icon: React.ReactNode, run: () => void, disabled = false) => (
    <Btn variant="subtle" size="small" iconOnly className="size-8 p-0" title={title} onClick={run} disabled={disabled}>
      {icon}
    </Btn>
  );
  const mirror = (axis: "h" | "v") => {
    const s = useStore.getState();
    const hadText = s.doc.objects.some((o) => s.selection.includes(o.id) && !o.locked && !!o.text);
    mirrorSelection(axis);
    if (hadText) s.toast("Mirrored lettering converted to shapes (Undo restores editable text)");
  };
  const to = count > 1 ? "selection" : "hoop";
  return (
    <>
      <div className="flex items-center gap-1" role="group" aria-label="Align">
        {b(`Align left edges to the ${to}`, <AlignStartVertical width={14} height={14} />, () => align("left"))}
        {b(`Centre horizontally in the ${to}`, <AlignCenterVertical width={14} height={14} />, () => align("hcenter"))}
        {b(`Align right edges to the ${to}`, <AlignEndVertical width={14} height={14} />, () => align("right"))}
        {b(`Align top edges to the ${to}`, <AlignStartHorizontal width={14} height={14} />, () => align("top"))}
        {b(`Centre vertically in the ${to}`, <AlignCenterHorizontal width={14} height={14} />, () => align("vcenter"))}
        {b(`Align bottom edges to the ${to}`, <AlignEndHorizontal width={14} height={14} />, () => align("bottom"))}
      </div>
      {count > 2 && (
        <div className="flex items-center gap-1" role="group" aria-label="Distribute">
          {b("Distribute horizontally with equal gaps", <AlignHorizontalDistributeCenter width={14} height={14} />, () => distribute("h"))}
          {b("Distribute vertically with equal gaps", <AlignVerticalDistributeCenter width={14} height={14} />, () => distribute("v"))}
        </div>
      )}
      <div className="flex items-center gap-1" role="group" aria-label="Mirror">
        {b("Mirror horizontally — flips left-to-right in place", <FlipHorizontal2 width={14} height={14} />, () => mirror("h"))}
        {b("Mirror vertically — flips top-to-bottom in place", <FlipVertical2 width={14} height={14} />, () => mirror("v"))}
        {b("Centre the selection in the hoop", <Crosshair width={14} height={14} />, centerInHoop)}
      </div>
    </>
  );
}

const selectionBox = () => {
  const s = useStore.getState();
  return unionBoxes(s.doc.objects.filter((o) => s.selection.includes(o.id)).map(objectBounds));
};

/** Small schematic of where the copies of a repeat go. */
function RepeatPreview({ mode, copies, center }: { mode: RepeatMode; copies: number; center: Vec2 }) {
  const box = selectionBox();
  const shapes = useMemo(() => {
    if (!box) return [];
    const pts: Vec2[] = [
      [box.x, box.y],
      [box.x + box.w, box.y],
      [box.x + box.w, box.y + box.h],
      [box.x + box.w * 0.25, box.y + box.h],
    ];
    return [{ pts, orig: true }, ...repeatTransforms({ mode, copies, center }).map(({ m }) => ({ pts: pts.map((p) => applyMat(m, p)), orig: false }))];
  }, [box, mode, copies, center]);
  const all = shapes.flatMap((s) => s.pts);
  if (!all.length) return null;
  const xs = all.map((p) => p[0]);
  const ys = all.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs, center[0]), Math.max(...xs, center[0]), Math.min(...ys, center[1]), Math.max(...ys, center[1])];
  const pad = Math.max(x1 - x0, y1 - y0) * 0.08 + 1;
  return (
    <svg className="size-[calc(var(--sp-unit)*50)] rounded-[var(--r-md)] border border-[var(--border)] bg-[var(--bg-2)]" viewBox={`${x0 - pad} ${y0 - pad} ${x1 - x0 + 2 * pad} ${y1 - y0 + 2 * pad}`}>
      {shapes.map((s, i) => (
        <polygon
          key={i}
          points={s.pts.map((p) => p.join(",")).join(" ")}
          fill={s.orig ? "color-mix(in srgb, var(--accent) 45%, transparent)" : "color-mix(in srgb, var(--select) 18%, transparent)"}
          stroke={s.orig ? "var(--accent)" : "var(--select)"}
          strokeWidth={0.4}
          vectorEffect="non-scaling-stroke"
        />
      ))}
      <circle cx={center[0]} cy={center[1]} r={pad * 0.25} fill="var(--text)" />
    </svg>
  );
}

/** Where the pieces of a grid go in the hoop, numbered in their sewing order. */
function GridPreview({ rows, cols, gap, order, hoop, shift }: { rows: number; cols: number; gap: Vec2; order: GridOrder; hoop: Vec2; shift: Vec2 }) {
  const box = selectionBox();
  if (!box) return null;
  const all = gridBox(box, { rows, cols, gap });
  const [x0, y0] = [Math.min(0, all.x + shift[0]), Math.min(0, all.y + shift[1])];
  const [x1, y1] = [Math.max(hoop[0], all.x + shift[0] + all.w), Math.max(hoop[1], all.y + shift[1] + all.h)];
  const pad = Math.max(x1 - x0, y1 - y0) * 0.04 + 1;
  const numbered = rows * cols <= 60;
  return (
    <svg className="size-[calc(var(--sp-unit)*50)] rounded-[var(--r-md)] border border-[var(--border)] bg-[var(--bg-2)]" viewBox={`${x0 - pad} ${y0 - pad} ${x1 - x0 + 2 * pad} ${y1 - y0 + 2 * pad}`}>
      <rect fill="none" stroke="var(--muted)" strokeWidth={0.6} strokeDasharray="3 2" vectorEffect="non-scaling-stroke" x={0} y={0} width={hoop[0]} height={hoop[1]} />
      {gridCells(rows, cols, order).map(({ row, col }, k) => {
        const [x, y] = [box.x + shift[0] + col * (box.w + gap[0]), box.y + shift[1] + row * (box.h + gap[1])];
        const orig = !(row || col);
        return (
          <g key={k}>
            <polygon
              points={`${x},${y} ${x + box.w},${y} ${x + box.w},${y + box.h} ${x},${y + box.h}`}
              fill={orig ? "color-mix(in srgb, var(--accent) 45%, transparent)" : "color-mix(in srgb, var(--select) 18%, transparent)"}
              stroke={orig ? "var(--accent)" : "var(--select)"}
              strokeWidth={0.4}
              vectorEffect="non-scaling-stroke"
            />
            {numbered && (
              <text fill="var(--text)" x={x + box.w / 2} y={y + box.h / 2} fontSize={Math.min(box.w, box.h) * 0.45} textAnchor="middle" dominantBaseline="central">
                {k + 1}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

type RepeatKind = RepeatMode | "grid";

export function RepeatDialog({ onClose }: { onClose: () => void }) {
  const doc = useStore((s) => s.doc);
  const selection = useStore((s) => s.selection);
  const [mode, setMode] = useState<RepeatKind>("wreath");
  const [copies, setCopies] = useState(6);
  const [around, setAround] = useState<"hoop" | "radius">("radius");
  const [radius, setRadius] = useState(25);
  const [rows, setRows] = useState(2);
  const [cols, setCols] = useState(3);
  const [gap, setGap] = useState<Vec2>([5, 5]);
  const [order, setOrder] = useState<GridOrder>("serpentine");
  const [colours, setColours] = useState<GridColours>("byColour");
  const [centred, setCentred] = useState(false);
  const box = selectionBox();
  const grid = mode === "grid";
  const ring: RepeatMode = grid ? "wreath" : mode;
  const center: Vec2 =
    around === "hoop" || !box
      ? [doc.hoop.width / 2, doc.hoop.height / 2]
      : [box.x + box.w / 2, box.y + box.h / 2 + (ring.startsWith("mirror") ? box.h / 2 + radius / 5 : radius)];
  const rotational = ring === "wreath" || ring === "kaleidoscope";
  const total = grid ? rows * cols : repeatTransforms({ mode: ring, copies, center }).length + 1;
  // the grid: where it lies, whether it fits in the hoop, and its colour changes
  const all = box && gridBox(box, { rows, cols, gap });
  const shift: Vec2 = all && centred ? [doc.hoop.width / 2 - (all.x + all.w / 2), doc.hoop.height / 2 - (all.y + all.h / 2)] : [0, 0];
  const beyond =
    !!all &&
    (all.x + shift[0] < -0.05 ||
      all.y + shift[1] < -0.05 ||
      all.x + shift[0] + all.w > doc.hoop.width + 0.05 ||
      all.y + shift[1] + all.h > doc.hoop.height + 0.05);
  const tooMany = rows * cols < 2 || rows * cols > MAX_PIECES;
  const changes = useMemo(() => {
    const piece = doc.objects.filter((o) => selection.includes(o.id) && !o.locked);
    const pieces = Array.from({ length: Math.min(rows * cols, MAX_PIECES) }, () => piece);
    return { byColour: colourChanges(gridSequence(pieces, "byColour")), byPiece: colourChanges(gridSequence(pieces, "byPiece")) };
  }, [doc.objects, selection, rows, cols]);
  return (
    <Dialog
      live
      title="Repeat pattern"
      onClose={onClose}
      footer={
        <>
          <span className="px-0.5 py-2.5 text-sm leading-normal text-[var(--muted)]">
            {grid
              ? `${total} pieces · ${changes[colours]} colour change${changes[colours] === 1 ? "" : "s"}`
              : `${total} objects in total (including the original)`}
          </span>
          <div className="flex-1" />
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn
            variant="primary"
            disabled={!box || (grid && tooMany)}
            title={!box ? "Select one or more objects first" : grid && tooMany ? `Choose between 2 and ${MAX_PIECES} pieces` : "Create the repeated copies"}
            onClick={() => {
              const n = grid ? gridSelection({ rows, cols, gap, order, colours }, shift) : repeatSelection({ mode: ring, copies, center });
              useStore.getState().toast(`Created ${n} object${n === 1 ? "" : "s"}`, "success");
              onClose();
            }}
          >
            Create
          </Btn>
        </>
      }
    >
      {!box && <p className="px-0.5 py-2.5 text-sm leading-normal text-[var(--warning-text)]">Select the objects to repeat first.</p>}
      <Seg
        style={{ marginBottom: "var(--sp-2-5)"}}
        value={mode}
        options={
          [
            ["wreath", "Wreath", "Rotates copies evenly around the centre — ideal for floral wreaths, rings and round borders"],
            ["kaleidoscope", "Kaleidoscope", "Rotates copies and adds their mirror images for snowflake-like symmetry"],
            ["mirrorH", "Mirror ↔", "Adds a left-to-right mirrored copy across the vertical axis"],
            ["mirrorV", "Mirror ↕", "Adds a top-to-bottom mirrored copy across the horizontal axis"],
            ["mirrorHV", "Mirror 4×", "Mirrors both ways to create four symmetrical quarters around the centre"],
            ["grid", "Grid", "Lays copies out in rows and columns so several pieces sew in one hooping"],
          ] as [RepeatKind, string, string][]
        }
        onChange={(id) => setMode(id)}
      />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 200px", gap: "calc(var(--sp-unit) * 4)", alignItems: "start"}}>
        {grid ? (
          <div>
            <Row label="Rows">
              <Num value={rows} step={1} min={1} max={40} digits={0} onChange={(v) => setRows(Math.max(1, Math.round(v)))} />
            </Row>
            <Row label="Columns">
              <Num value={cols} step={1} min={1} max={40} digits={0} onChange={(v) => setCols(Math.max(1, Math.round(v)))} />
            </Row>
            <Row label="Gap across" title="Space between the edges of pieces side by side">
              <Num value={gap[0]} unit="mm" step={0.5} onChange={(v) => setGap([v, gap[1]])} />
            </Row>
            <Row label="Gap down" title="Space between the edges of pieces above and below each other">
              <Num value={gap[1]} unit="mm" step={0.5} onChange={(v) => setGap([gap[0], v])} />
            </Row>
            <Row label="Order" title="The order the machine sews the pieces in">
              <Seg
                value={order}
                options={
                  [
                    ["rows", "Row by row", "Every row sews from left to right"],
                    ["serpentine", "Serpentine", "Every second row sews right to left, so the needle travels less between rows"],
                  ] as const
                }
                onChange={(v) => setOrder(v)}
              />
            </Row>
            <Row label="Colours">
              <Seg
                value={colours}
                options={
                  [
                    [
                      "byColour",
                      "One at a time",
                      `Sew each colour on every piece before the next colour — ${changes.byColour} colour change${changes.byColour === 1 ? "" : "s"}`,
                    ],
                    [
                      "byPiece",
                      "Piece by piece",
                      `Finish each piece before starting the next — ${changes.byPiece} colour change${changes.byPiece === 1 ? "" : "s"}`,
                    ],
                  ] as const
                }
                onChange={(v) => setColours(v)}
              />
            </Row>
            <Row label="Centre in hoop" title="Move the whole grid, the original too, into the middle of the hoop">
              <Toggle on={centred} onChange={setCentred} />
            </Row>
            {tooMany && <p className="px-0.5 py-2.5 text-sm leading-normal text-[var(--warning-text)]">Choose between 2 and {MAX_PIECES} pieces.</p>}
            {!tooMany && beyond && (
              <p className="px-0.5 py-2.5 text-sm leading-normal text-[var(--warning-text)]">The grid goes beyond the hoop — use fewer rows or columns, or smaller gaps, so every piece fits.</p>
            )}
            <p className="px-0.5 py-2.5 text-sm leading-normal text-[var(--muted)]">
              The selection stays as the first piece, top left. One colour at a time sews each colour on every piece before the next one, and every piece keeps
              its own layering.
            </p>
          </div>
        ) : (
          <div>
            {rotational && (
              <Row label="Copies" title="Number of repeats arranged around the centre (including the original)">
                <Num value={copies} step={1} min={2} max={36} digits={0} onChange={(v) => setCopies(Math.round(v))} />
              </Row>
            )}
            <Row label="Centre" title="Pivot point that copies rotate or mirror around">
              <Seg
                value={around}
                options={
                  [
                    [
                      "radius",
                      rotational ? "Below selection" : "Next to selection",
                      rotational ? "Place the pivot below the selection at the radius set below" : "Place the mirror line beside the selection",
                    ],
                    ["hoop", "Hoop centre", "Rotate or mirror around the middle of the hoop"],
                  ] as const
                }
                onChange={(v) => setAround(v)}
              />
            </Row>
            {around === "radius" && rotational && (
              <Row label="Radius" title="Distance from the selection's centre to the wreath pivot">
                <Num value={radius} unit="mm" step={1} min={1} onChange={setRadius} />
              </Row>
            )}
            <p className="px-0.5 py-2.5 text-sm leading-normal text-[var(--muted)]">
              {ring === "wreath" && "Copies rotate around the centre — rings, flowers and borders."}
              {ring === "kaleidoscope" && "Rotated copies plus their mirror images — snowflake-like symmetry."}
              {ring.startsWith("mirror") && "Mirror images joined across the centre line."} Fill angles follow every copy; mirrored lettering becomes shapes.
            </p>
          </div>
        )}
        {grid ? (
          <GridPreview rows={rows} cols={cols} gap={gap} order={order} hoop={[doc.hoop.width, doc.hoop.height]} shift={shift} />
        ) : (
          <RepeatPreview mode={ring} copies={copies} center={center} />
        )}
      </div>
    </Dialog>
  );
}

/** Remembered settings of the outline dialog. */
const OUTLINE_KEY = "yes.outline";
export interface OutlineSettings {
  kind: OutlineKind;
  offset: number;
  width: number;
  bridge: number;
  outerOnly: boolean;
  relief: Relief;
}
const OUTLINE_DEFAULTS: OutlineSettings = { kind: "triple", offset: 1.5, width: 3, bridge: 0, outerOnly: false, relief: "flat" };
const loadOutline = (): OutlineSettings => {
  return loadMerged(OUTLINE_KEY, OUTLINE_DEFAULTS);
};

/** The starting point of the Thickness command: a satin border on the shape's own edge. */
export const THICKNESS_PRESET: Partial<OutlineSettings> = { kind: "satin", offset: 0, width: 3, relief: "flat", bridge: 0, outerOnly: false };

/** A preset for the next Outlines & offsets dialog (the Thickness command uses a satin border on the edge). */
let pendingOutline: Partial<OutlineSettings> | null = null;

/** Open Outlines & offsets with a starting point, such as a satin border for the Thickness command. */
export function openOutline(preset: Partial<OutlineSettings>): void {
  pendingOutline = { ...preset };
  useStore.getState().setDialog("outline");
}

/**
 * Outlines & offsets: a running, triple or satin outline, a
 * backing fill or an appliqué around the selection — previewed live with its
 * stitches. Patch borders: Bridge gaps joins pieces that don't touch into one
 * border, Outer edge only leaves the holes out.
 */
export function OutlineDialog({ onClose }: { onClose: () => void }) {
  // the design and selection as they were when the dialog opened (the preview is added to it)
  const [orig] = useState(() => useStore.getState().doc);
  useMachineSetups();
  const spools = spoolsOf(setupOfDesign(orig.machine.profile), orig.threads);
  const [ids] = useState(() => useStore.getState().selection.filter((id) => orig.objects.some((o) => o.id === id && o.visible)));
  const firstThread = orig.objects.find((o) => ids.includes(o.id))?.thread ?? orig.threads[0]?.id ?? "";
  const firstNeedle = needleOfThread(orig.threads.find((t) => t.id === firstThread));
  const [needle, setNeedle] = useState(() => Math.max(0, firstNeedle));
  const safeNeedle = spools.length ? Math.min(Math.max(0, needle), spools.length - 1) : 0;
  const base = useMemo(() => withNeedleThread(orig, safeNeedle), [orig, safeNeedle]);
  const baseDoc = base?.doc ?? orig;
  const thread = base?.threadId ?? firstThread;
  const [o, setO] = useState<OutlineSettings>(() => ({ ...loadOutline(), ...(pendingOutline ?? {}) }));
  const [behind, setBehind] = useState(o.kind === "fill" || o.kind === "applique");
  const [preview, setPreview] = useState<DesignObject | null>(null);
  const [busy, setBusy] = useState(false);
  const created = useRef(false);
  const creating = useRef(false);
  const stopPreview = useRef(false);
  useEffect(() => {
    pendingOutline = null;
  }, []);
  const set = (p: Partial<OutlineSettings>) =>
    setO((v) => {
      const next = { ...v, ...p };
      safeSetItem(OUTLINE_KEY, JSON.stringify(next));
      return next;
    });
  const opt: OutlineOptions = { kind: o.kind, offset: o.offset, width: o.width, thread, behind, bridge: o.bridge, outerOnly: o.outerOnly, relief: o.relief };

  // live preview: the outline object itself, with its stitches
  useEffect(() => {
    if (!ids.length) return;
    let live = true;
    const t = setTimeout(async () => {
      const obj = await outlineObject(baseDoc, ids, opt);
      if (!live || stopPreview.current) return;
      setPreview(obj);
      useStore.getState().liveUpdate(() => (obj ? withOutline(baseDoc, ids, obj, behind) : orig));
    }, 120);
    return () => {
      live = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [o, thread, behind]);
  // closing without Create takes the preview away
  useEffect(
    () => () => {
      if (!created.current && ids.length) useStore.getState().liveUpdate(() => orig);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const create = async () => {
    if (creating.current) return;
    creating.current = true;
    // a preview still in flight must not paint over the committed outline
    stopPreview.current = true;
    setBusy(true);
    try {
      // always build from the settings on screen: the live preview lags behind a
      // field that was just changed, and Create must not commit the old width
      const obj = await outlineObject(baseDoc, ids, opt);
      if (!obj) {
        useStore.getState().toast("Nothing to outline", "error");
        creating.current = false;
        stopPreview.current = false;
        setBusy(false);
        return;
      }
      created.current = true;
      const s = useStore.getState();
      s.liveUpdate(() => orig);
      s.commit(() => withOutline(baseDoc, ids, obj, behind));
      s.select([obj.id]);
      s.toast(`${obj.name}: ${obj.paths.length} outline${obj.paths.length > 1 ? "s" : ""}`, "success");
      onClose();
    } catch (e) {
      useStore.getState().toast(String((e as Error).message ?? e), "error");
      creating.current = false;
      stopPreview.current = false;
      setBusy(false);
    }
  };

  const kinds: [OutlineKind, string, string][] = [
    ["running", "Run", "Single running-stitch outline around the selection"],
    ["triple", "Triple run", "Bold triple-stitch outline — sewn back and forth three times per step"],
    ["satin", "Satin border", "Satin column along the outline — the classic finished patch border"],
    ["fill", "Backing fill", "Solid fill behind the design — creates a fabric-covering patch backing"],
    ["applique", "Appliqué", "Appliqué border — placement outline → tack-down → satin cover border"],
  ];
  // how many separate outlines the result has (outer edges and holes)
  const pieces = preview?.paths.length ?? 0;
  const patchKind = o.kind === "satin" || o.kind === "fill" || o.kind === "applique";
  return (
    <Dialog
      live
      title="Outlines & offsets"
      onClose={onClose}
      footer={
        <>
          <span className="whitespace-nowrap text-sm tabular-nums text-[var(--muted)]">{ids.length ? (pieces ? `${pieces} outline${pieces > 1 ? "s" : ""}` : "Computing…") : ""}</span>
          <div className="flex-1" />
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn
            variant="primary"
            disabled={!ids.length || busy || !preview}
            title={!ids.length ? "Select one or more objects first" : !preview ? "Waiting for outline preview…" : "Create the outline"}
            onClick={create}
          >
            {busy ? "Working…" : "Create"}
          </Btn>
        </>
      }
    >
      {!ids.length && <p className="px-0.5 py-2.5 text-sm leading-normal text-[var(--warning-text)]">Select the objects to outline first.</p>}
      <Seg
        value={o.kind}
        options={kinds}
        className="mb-2.5 flex-wrap"
        onChange={(id) => {
          // patch borders: one border around the whole art by default
          set(id === "satin" || id === "fill" || id === "applique" ? { kind: id, outerOnly: true, bridge: Math.max(o.bridge, 2) } : { kind: id });
          setBehind(id === "fill" || id === "applique");
        }}
      />
      <Row label="Offset" title="Distance outside the design — use a negative value to inset inside">
        <Num value={o.offset} unit="mm" step={0.5} min={-10} max={50} onChange={(v) => set({ offset: v })} />
      </Row>
      {(o.kind === "satin" || o.kind === "applique") && (
        <Row
          label={o.kind === "satin" ? "Thickness" : "Cover width"}
          title={
            o.kind === "satin"
              ? "Thickness of the satin border — the width of the column"
              : "Width of the satin cover border that seals the appliqué fabric edge"
          }
        >
          <Num value={o.width} unit="mm" step={0.1} min={0.5} max={12} onChange={(v) => set({ width: v })} />
        </Row>
      )}
      {o.kind === "satin" && (
        <p className="px-0.5 py-2.5 text-sm leading-normal text-[var(--muted)]" style={{ margin: "var(--sp-0-5) 0 var(--sp-1-5)"}}>
          Thickness is the width of the satin border. Offset 0 puts it on the shape's edge; a positive value moves it outside.
        </p>
      )}
      {o.kind === "satin" && (
        <Row label="Relief" title="Flat on the fabric; Raised, built up from inner layers under the border; or Raised over foam, sewn over a foam sheet">
          <Seg
            full
            value={o.relief}
            options={RELIEF_OPTIONS}
            onChange={(relief) => set(relief === "raised" && o.width < RAISED_MIN_WIDTH ? { relief, width: RAISED_MIN_WIDTH } : { relief })}
          />
        </Row>
      )}
      <Row
        label="Bridge gaps"
        title="Closes gaps between separate pieces (up to twice this distance) and fills narrow notches so one border wraps around everything — set to 0 to follow every gap"
      >
        <Num value={o.bridge} unit="mm" step={0.5} min={0} max={50} onChange={(v) => set({ bridge: v })} />
      </Row>
      <Row label="Outer edge only" title="Skip inner holes (such as the insides of letters) and keep only the outer silhouette">
        <Toggle on={o.outerOnly} onChange={(v) => set({ outerOnly: v })} />
      </Row>
      <Row label="Needle" title="The machine needle that sews the new outline or backing">
        <NeedleSelect value={safeNeedle} onChange={setNeedle} title="The machine needle that sews the new outline or backing" />
      </Row>
      <Row label="Sew it first" title="Place the new object behind the selection in stitch order (for backings and appliqué) instead of on top (for borders)">
        <Toggle on={behind} onChange={setBehind} />
      </Row>
      {o.kind === "satin" && o.relief === "raised" && (
        <p className="px-0.5 py-2.5 text-sm leading-normal text-[var(--muted)]">
          Raised: inner layers under the border lift it off the fabric, so it needs at least {RAISED_MIN_WIDTH} mm of width to rise. Change the layers and their
          colour in the satin's 3D settings afterwards.
        </p>
      )}
      {o.kind === "satin" && o.relief === "foam" && (
        <p className="px-0.5 py-2.5 text-sm leading-normal text-[var(--muted)]">
          Raised over foam: the machine stops first so you can lay a foam sheet, then sews a denser border over it. Sew it last, and tear the rest of the foam
          away afterwards.
        </p>
      )}
      {pieces > 1 && patchKind ? (
        <p className="px-0.5 py-2.5 text-sm leading-normal text-[var(--warning-text)]">
          {pieces} separate outlines: parts of the art don't touch{o.outerOnly ? "" : " or have holes"}. For one patch border, raise Bridge gaps
          {o.outerOnly ? "" : " and turn on Outer edge only"}.
        </p>
      ) : (
        <p className="px-0.5 py-2.5 text-sm leading-normal text-[var(--muted)]">
          Follows the combined outline of everything selected — lettering, satins and fills — so one border hugs the whole group. Pieces under 1 mm² are left
          out.
        </p>
      )}
    </Dialog>
  );
}
