// Quilting stitch designer: echo lines that follow a shape inward, or a
// meander fill laid inside it. Both make new objects; the source artwork is
// left exactly as it was.

import { useMemo, useState } from "react";
import { createQuilt, maxEchoRings, quiltSources, type QuiltMode } from "../lib/quilting";
import { flatten, objectBounds, unionBoxes } from "../lib/geometry";
import { needleOfThread } from "../lib/needleBoard";
import { ensureNeedleThread, withNeedleThread } from "../lib/needleBoardStore";
import { setupOfDesign, spoolsOf, useMachineSetups } from "../lib/needleSetup";
import { useStore } from "../store";
import type { DesignObject } from "../types";
import { NeedleSelect } from "./NeedleSelect";
import { Btn, Dialog, Num, Row, Seg } from "./ui";

function pathData(o: DesignObject): string {
  return o.paths
    .map((sp) => {
      const pts = flatten(sp, 8);
      if (!pts.length) return "";
      return `M${pts.map((p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`).join("L")}${sp.closed ? "Z" : ""}`;
    })
    .join(" ");
}

export function QuiltDialog({ onClose }: { onClose: () => void }) {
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
  const [mode, setMode] = useState<QuiltMode>("echo");
  const [rings, setRings] = useState(4);
  const [spacing, setSpacing] = useState(5);
  const [angle, setAngle] = useState(0);
  const [smoothness, setSmoothness] = useState(0.25);
  const [busy, setBusy] = useState(false);
  const sources = useMemo(() => quiltSources(doc, selection), [doc, selection]);
  const box = useMemo(() => unionBoxes(sources.map(objectBounds)), [sources]);
  const maxRings = maxEchoRings(box, spacing);
  const effectiveRings = Math.max(1, Math.min(rings, Math.max(1, maxRings)));
  const tooMany = maxRings > 0 && rings > maxRings;
  const color = spools[safeNeedle]?.color ?? "#2f6b4f";
  const view = box
    ? { x: box.x - Math.max(6, spacing * 2), y: box.y - Math.max(6, spacing * 2), w: box.w + Math.max(12, spacing * 4), h: box.h + Math.max(12, spacing * 4) }
    : { x: 0, y: 0, w: doc.hoop.width, h: doc.hoop.height };
  const echoLines = Array.from({ length: mode === "echo" ? effectiveRings : 0 }, (_, i) => i + 1);
  const meanderLines = Array.from({ length: 8 }, (_, row) => {
    if (!box) return "";
    const y = box.y + (box.h * (row + 0.5)) / 8;
    const amp = Math.min(4, box.h / 18);
    const pts: string[] = [];
    for (let i = 0; i <= 32; i++) {
      const x = box.x + (box.w * i) / 32;
      const yy = y + Math.sin((i / 32) * Math.PI * 4 + row * 0.7) * amp;
      pts.push(`${x.toFixed(2)},${yy.toFixed(2)}`);
    }
    return `M${pts.join("L")}`;
  });

  const apply = async () => {
    setBusy(true);
    try {
      const s = useStore.getState();
      const current = s.selection.filter((id) => s.doc.objects.some((o) => o.id === id && o.visible));
      const threadId = ensureNeedleThread(safeNeedle, true) ?? thread;
      const result = await createQuilt(useStore.getState().doc, current, {
        mode,
        rings: effectiveRings,
        spacing,
        angle,
        smoothness,
        thread: threadId,
      });
      if (!result.objects.length) {
        s.toast("No quilting was made — select a closed shape with enough room inside", "error");
        setBusy(false);
        return;
      }
      s.addObjects(result.objects, result.threads);
      s.select(result.objects.map((o) => o.id));
      s.toast(
        mode === "echo"
          ? `${result.objects.length} echo line${result.objects.length === 1 ? "" : "s"} added${result.fallback ? " (scaled inside the shape)" : ""}`
          : "Meander fill added",
        "success",
      );
      onClose();
    } catch (e) {
      useStore.getState().toast(`Quilting failed: ${(e as Error).message}`, "error");
      setBusy(false);
    }
  };

  return (
    <Dialog
      wide
      title="Quilting designer"
      onClose={onClose}
      footer={
        <>
          <span className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">
            {sources.length
              ? mode === "echo"
                ? `${effectiveRings} ring${effectiveRings === 1 ? "" : "s"} · ${spacing} mm apart`
                : `meander · ${spacing} mm scale`
              : "No closed shapes"}
          </span>
          <div className="flex-1" />
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn
            variant="primary"
            disabled={!sources.length || busy || !box || (mode === "echo" && maxRings < 1)}
            title={!sources.length ? "Select one or more closed shapes first" : maxRings < 1 ? "The shape is too small for this spacing" : "Add the quilting"}
            onClick={() => void apply()}
          >
            {busy ? "Building…" : mode === "echo" ? "Add echo lines" : "Add meander"}
          </Btn>
        </>
      }
    >
      <div className="grid grid-cols-[minmax(260px,1fr)_230px] items-start gap-[var(--sp-4)] [&>*]:min-w-0 max-[700px]:grid-cols-[minmax(0,1fr)]">
        <div>
          <Row label="Quilting">
            <Seg
              value={mode}
              options={
                [
                  ["echo", "Echo", "Lines that follow the shape inward at an even spacing"],
                  ["meander", "Meander", "A free-flowing stipple fill inside the shape"],
                ] as const
              }
              onChange={setMode}
              full
            />
          </Row>
          {mode === "echo" ? (
            <>
              <Row label="Rings" title="Number of echo lines inside the shape">
                <Num value={rings} step={1} min={1} max={20} digits={0} onChange={(v) => setRings(Math.max(1, Math.round(v)))} />
              </Row>
              <Row label="Spacing" title="Distance between neighbouring echo lines">
                <Num value={spacing} unit="mm" step={0.5} min={1} max={30} onChange={setSpacing} />
              </Row>
              {tooMany && (
                <p className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--warning-text)]">
                  Only about {maxRings} rings fit inside this shape at {spacing} mm; {effectiveRings} will be made.
                </p>
              )}
              <p className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">Echo lines are inset from the selected outline and sewn as running stitches. The original shape is not changed.</p>
            </>
          ) : (
            <>
              <Row label="Scale" title="Size of the meander curves; smaller is denser and slower to sew">
                <Num value={spacing} unit="mm" step={0.5} min={1} max={12} onChange={setSpacing} />
              </Row>
              <Row label="Angle" title="Direction the meander rows work across the shape">
                <Num value={angle} unit="°" step={15} min={-90} max={90} digits={0} onChange={setAngle} />
              </Row>
              <Row label="Smoothness" title="0 is angular meander; 1 is loose flowing curves">
                <Num value={smoothness} step={0.05} min={0} max={1} onChange={setSmoothness} />
              </Row>
              <p className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">Adds a new meander fill over the selected closed shapes. The original artwork stays underneath untouched.</p>
            </>
          )}
          <Row label="Needle" title="The machine needle that sews the quilting">
            <NeedleSelect value={safeNeedle} onChange={setNeedle} title="The machine needle that sews the quilting" />
          </Row>
          {!sources.length && (
            <p className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--warning-text)]">
              Select one or more closed shapes, or draw a shape first. With nothing selected, the designer uses every closed shape in the design.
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
              aria-label="Quilting preview"
            >
              {sources.map((o) => (
                <path key={o.id} d={pathData(o)} fill="var(--preview-fill-strong)" stroke="var(--muted)" strokeWidth={Math.max(0.25, view.w / 500)} />
              ))}
              {mode === "echo" &&
                box &&
                echoLines.map((k) => (
                  <rect
                    key={k}
                    x={box.x + spacing * k}
                    y={box.y + spacing * k}
                    width={Math.max(0, box.w - spacing * 2 * k)}
                    height={Math.max(0, box.h - spacing * 2 * k)}
                    rx={Math.min(box.w, box.h) * 0.2}
                    fill="none"
                    stroke={color}
                    strokeWidth={Math.max(0.3, view.w / 440)}
                  />
                ))}
              {mode === "meander" &&
                meanderLines.map((d, i) => <path key={i} d={d} fill="none" stroke={color} strokeWidth={Math.max(0.3, view.w / 420)} opacity={0.85} />)}
            </svg>
          </div>
          <p className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]" style={{ marginBottom: "0"}}>
            {box ? `Source area ${Math.round(box.w * 10) / 10} × ${Math.round(box.h * 10) / 10} mm.` : "The preview appears once there is a closed shape."} Echo
            rings follow the real outline when created; the preview is schematic.
          </p>
        </div>
      </div>
    </Dialog>
  );
}
