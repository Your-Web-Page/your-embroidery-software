// In-the-hoop templates: pick a project, adjust its size and options, see the
// real placement/tack-down/rim geometry and the operator steps, then add the
// whole template to the design in one undo step.

import { useMemo, useState } from "react";
import { buildIth, ITH_TEMPLATES, ithPresetSize, type IthOptions, type IthTemplate } from "../lib/ith";
import { flatten } from "../lib/geometry";
import { ensureNeedleThread, withNeedleThread } from "../lib/needleBoardStore";
import { setupOfDesign, spoolsOf, useMachineSetups } from "../lib/needleSetup";
import { useStore } from "../store";
import type { DesignObject } from "../types";
import { NeedleSelect } from "./NeedleSelect";
import { Btn, Dialog, Num, Row, Seg, Toggle } from "./ui";

function pathData(o: DesignObject): string {
  return o.paths
    .map((sp) => {
      const pts = flatten(sp, 7);
      if (!pts.length) return "";
      return `M${pts.map((p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`).join("L")}${sp.closed ? "Z" : ""}`;
    })
    .join(" ");
}

const previewStroke = (o: DesignObject, color: string): { stroke: string; dash?: string; width: number } => {
  if (o.name === "Placement outline") return { stroke: "var(--muted)", dash: "1.5 1.5", width: 0.45 };
  if (o.name === "Tack-down line") return { stroke: "var(--guide-gold)", dash: "2 1.3", width: 0.4 };
  if (o.name === "Hardware mark") return { stroke: "var(--guide-tan)", dash: "0.8 0.8", width: 0.35 };
  if (o.name === "Centre guideline") return { stroke: "var(--muted)", dash: "3 2", width: 0.3 };
  return { stroke: color, width: o.stitch.type === "satin" ? Math.max(1.5, o.stitch.width) : 0.45 };
};

export function IthDialog({ onClose }: { onClose: () => void }) {
  const doc = useStore((s) => s.doc);
  useMachineSetups();
  const spools = spoolsOf(setupOfDesign(doc.machine.profile), doc.threads);
  const [needle, setNeedle] = useState(0);
  const safeNeedle = spools.length ? Math.min(Math.max(0, needle), spools.length - 1) : 0;
  const base = useMemo(() => withNeedleThread(doc, safeNeedle), [doc, safeNeedle]);
  const thread = base?.threadId ?? "";
  const first = ITH_TEMPLATES[0];
  const [template, setTemplate] = useState<IthTemplate>(first.id);
  const [width, setWidth] = useState(() => ithPresetSize(first, doc, 3).width);
  const [height, setHeight] = useState(() => ithPresetSize(first, doc, 3).height);
  const [borderWidth, setBorderWidth] = useState(3);
  const [placement, setPlacement] = useState(true);
  const [hardware, setHardware] = useState(first.hardware);
  const [guideline, setGuideline] = useState(false);
  const opts: IthOptions = { template, width, height, borderWidth, thread, placement, hardware, guideline };
  const built = buildIth(base?.doc ?? doc, opts);
  const preset = ITH_TEMPLATES.find((p) => p.id === template) ?? first;
  const color = spools[safeNeedle]?.color ?? "#1f2a56";
  const view = { x: built.box.x - 5, y: built.box.y - 5, w: built.box.w + 10, h: built.box.h + 10 };

  const choose = (id: IthTemplate) => {
    const p = ITH_TEMPLATES.find((x) => x.id === id) ?? first;
    const size = ithPresetSize(p, doc, borderWidth);
    setTemplate(id);
    setWidth(size.width);
    setHeight(size.height);
    setHardware(p.hardware);
  };

  const resetSize = () => {
    const size = ithPresetSize(preset, doc, borderWidth);
    setWidth(size.width);
    setHeight(size.height);
  };

  const apply = () => {
    const s = useStore.getState();
    const threadId = ensureNeedleThread(safeNeedle, true) ?? thread;
    const made = buildIth(useStore.getState().doc, { ...opts, thread: threadId });
    if (!made.objects.length) return s.toast("Nothing was made for this template", "error");
    s.addObjects(made.objects, made.threads);
    s.select(made.objects.map((o) => o.id));
    s.toast(`${preset.label} template added · ${made.objects.length} objects`, "success");
    onClose();
  };

  return (
    <Dialog
      wide
      title="In-the-hoop project"
      onClose={onClose}
      footer={
        <>
          <span className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">
            {Math.round(built.box.w * 10) / 10} × {Math.round(built.box.h * 10) / 10} mm · {built.objects.length} objects
          </span>
          <div className="flex-1" />
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn
            variant="primary"
            disabled={!built.fits || !built.objects.length}
            onClick={apply}
            title={built.fits ? "Add the template and its sewing steps" : "The template is larger than the hoop"}
          >
            Add template
          </Btn>
        </>
      }
    >
      <div className="grid grid-cols-[minmax(260px,1fr)_230px] items-start gap-[var(--sp-4)] [&>*]:min-w-0 max-[700px]:grid-cols-[minmax(0,1fr)]">
        <div>
          <Row label="Project">
            <Seg value={template} options={ITH_TEMPLATES.map((p) => [p.id, p.label, p.hint] as const)} onChange={choose} full />
          </Row>
          <p className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]" style={{ marginTop: "0"}}>
            {preset.hint}
          </p>
          <Row label="Width" title="Finished width of the project, before the satin rim">
            <Num value={width} unit="mm" step={1} min={20} max={190} digits={0} onChange={(v) => setWidth(Math.max(20, Math.round(v)))} />
          </Row>
          <Row label="Height" title="Finished height of the project, before the satin rim">
            <Num value={height} unit="mm" step={1} min={20} max={190} digits={0} onChange={(v) => setHeight(Math.max(20, Math.round(v)))} />
          </Row>
          <Row label="Rim width" title="Width of the finishing satin border that seals the edge">
            <Num value={borderWidth} unit="mm" step={0.5} min={1.5} max={6} onChange={setBorderWidth} />
          </Row>
          <Row label="Placement outline" title="Sew a line first, stop, and place the fabric inside it">
            <Toggle on={placement} onChange={setPlacement} />
          </Row>
          <Row label="Hardware mark" title="Mark an eyelet / split-ring position near the top">
            <Toggle on={hardware} onChange={setHardware} />
          </Row>
          <Row label="Centre guideline" title="A light vertical line to help place a name or monogram">
            <Toggle on={guideline} onChange={setGuideline} />
          </Row>
          <Row label="Needle" title="The machine needle that sews the project">
            <NeedleSelect value={safeNeedle} onChange={setNeedle} title="The machine needle that sews the project" />
          </Row>
          <div style={{ display: "flex", gap: "var(--sp-2)", alignItems: "center", marginTop: "var(--sp-1)"}}>
            <Btn size="small" onClick={resetSize} title="Use the project's standard size again" disabled={width === preset.width && height === preset.height}>
              Reset size
            </Btn>
            <span className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">Centred in the current hoop.</span>
          </div>
          {!built.fits && (
            <p className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--warning-text)]">
              This project does not fit the current hoop. Reduce its width or height, choose a smaller project, or use a larger hoop. The template is still
              previewed at its real size so you can check the proportions.
            </p>
          )}
          <div style={{ marginTop: "var(--sp-3)"}}>
            <strong style={{ fontSize: "var(--fs-md)"}}>Operator steps</strong>
            <ol style={{ margin: "var(--sp-1-5) 0 0", paddingLeft: "calc(var(--sp-unit) * 5)", fontSize: "var(--fs-sm)", lineHeight: "var(--lh-relaxed)"}}>
              {built.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </div>
        </div>
        <div>
          <div style={{ border: "1px solid var(--border)", borderRadius: "var(--r-lg)", background: "var(--canvas, var(--bg))", padding: "var(--sp-1-5)"}}>
            <svg
              viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
              width="100%"
              height={290}
              preserveAspectRatio="xMidYMid meet"
              role="img"
              aria-label="In-the-hoop template preview"
            >
              {built.objects.map((o) => {
                const st = previewStroke(o, color);
                return (
                  <path
                    key={o.id}
                    d={pathData(o)}
                    fill="none"
                    stroke={st.stroke}
                    strokeWidth={st.width}
                    strokeDasharray={st.dash}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                );
              })}
            </svg>
          </div>
          <p className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]" style={{ marginBottom: "0"}}>
            Placement is dashed grey, tack-down amber, hardware brown and the finishing rim in the selected thread. The hoop is {Math.round(doc.hoop.width)} ×{" "}
            {Math.round(doc.hoop.height)} mm.
          </p>
          <p className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]" style={{ marginTop: "var(--sp-2)"}}>
            The tack-down and hardware objects stop the machine so the operator can place or trim fabric. The finishing satin rim is sewn last.
          </p>
        </div>
      </div>
    </Dialog>
  );
}
