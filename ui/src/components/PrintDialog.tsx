// Print / PDF: client and operator views of the design with the job's details,
// per-colour estimates and notes, previewed page by page and printed from an
// iframe — "Save as PDF" in the system print dialog makes the PDF. Layout,
// branding and time factors are kept as defaults.

import { Picture as FileImage, Printer } from "@gravity-ui/icons";
import { useEffect, useMemo, useRef, useState } from "react";
import { engine } from "../engine/client";
import { blockPlan, renderPicture } from "../lib/planImage";
import { planBounds } from "../lib/planBounds";
import { fabricInfo, threadWeightInfo } from "../lib/materials";
import { openFile } from "../lib/platform";
import { blockStats, CUT_OFFSET_MM, cutLinePath, duration, jobSeconds, PAPERS, planTiles, PRINT_DEFAULTS, sheetHtml, type PrintSettings, type PrintView } from "../lib/printSheet";
import { useStore } from "../store";
import { CheckBox, Dialog, Num, Row, Section, Seg, Toggle, Btn, TextArea, TextInput } from "./ui";
import { safeSetItem, storedItem } from "../lib/storage";

const KEY = "yes.print";
const VIEWS: [PrintView, string, string][] = [
  ["clientOverview", "Client overview", "The design, its colours and a line for the client's signature"],
  ["clientDetailed", "Client detailed view", "One page per colour"],
  ["operatorOverview", "Operator overview", "Job details, estimated time, fabric and stabiliser"],
  ["operatorDetailed", "Operator detailed view", "Every colour block with colour, stitches, time, trims, stops and your notes"],
  ["pattern", "Full page pattern", "The design printed as large as the page allows, with a cut line 10 mm around its shape and a cross at its centre"],
  ["actualSize", "Actual-size pattern", "The design at true size (1:1) on a grid. Splits over several sheets with cut and join marks when it is larger than the paper"],
  ["info", "Information sheet", "A page of your own text (care instructions, contact details, terms…)"],
];

function loadSettings(): PrintSettings {
  try {
    const v = JSON.parse(storedItem(KEY) ?? "{}");
    return { ...PRINT_DEFAULTS, ...v, views: { ...PRINT_DEFAULTS.views, ...(v.views ?? {}) } };
  } catch {
    return PRINT_DEFAULTS;
  }
}

/** Keep everything but the machine speed and time factors, which come from the design's machine. */
function saveSettings(s: PrintSettings): boolean {
  const { spm: _a, timeTrim: _b, timeColorChange: _c, ...rest } = s;
  void _a;
  void _b;
  void _c;
  try {
    return safeSetItem(KEY, JSON.stringify(rest));
  } catch {
    /* a large logo may not fit */
    return false;
  }
}

export function PrintDialog({ onClose }: { onClose: () => void }) {
  const doc = useStore((s) => s.doc);
  const plan = useStore((s) => s.plan);
  const fabricColor = useStore((s) => s.fabricColor);
  const [s, setS] = useState<PrintSettings>(() => ({
    ...loadSettings(),
    spm: doc.machine.spm,
    timeTrim: doc.machine.trimSeconds,
    timeColorChange: doc.machine.colorChangeSeconds,
  }));
  const machine = (p: Partial<typeof doc.machine>) => useStore.getState().commit((d) => ({ ...d, machine: { ...d.machine, ...p } }));
  const [title, setTitle] = useState(doc.name || "");
  const [client, setClient] = useState("");
  const [po, setPo] = useState("");
  const [notes, setNotes] = useState<string[]>([]);
  const [cutPath, setCutPath] = useState("");
  const frame = useRef<HTMLIFrameElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const set = (p: Partial<PrintSettings>) =>
    setS((x) => {
      const n = { ...x, ...p };
      const saved = saveSettings(n);
      if (!saved && p.logo) {
        useStore.getState().toast("Logo applied for this session, but it's too large to remember across sessions — try a smaller image");
      }
      return n;
    });

  const blocks = useMemo(() => (plan ? blockStats(plan) : []), [plan]);
  // pictures: the whole design and every colour block on its own
  const pictures = useMemo(() => {
    if (!plan || !plan.flags.length) return null;
    const opts = {
      kind: s.realistic ? ("realistic" as const) : ("simple" as const),
      lineWidth: 0.3,
      background: "transparent" as const,
      fabricColor,
      threadWeight: doc.options?.threadWeight,
      maxSide: 1800,
    };
    const url = (p: typeof plan, dpi: number, margin = 1) => renderPicture(p, { ...opts, margin, dpi }).toDataURL("image/png");
    const big = Math.max(plan.stats.width, plan.stats.height, 1);
    return {
      overview: url(plan, Math.min(300, (1600 / big) * 25.4)),
      pattern: url(plan, Math.min(300, (1600 / big) * 25.4), 0),
      blocks: plan.threads.map((_, i) => url(blockPlan(plan, i), Math.min(200, (700 / big) * 25.4))),
    };
  }, [plan, s.realistic, fabricColor, doc.options?.threadWeight]);

  // actual-size sheet: one cropped picture per sheet, at up to 300 dpi
  const actualPictures = useMemo(() => {
    if (!plan || !plan.flags.length || !s.views.actualSize) return null;
    const W = Math.max(0.1, plan.stats.width);
    const H = Math.max(0.1, plan.stats.height);
    const L = planTiles(W, H, s.paper, s.actualOverlap);
    const dpi = Math.min(300, (6000 / Math.max(W, H)) * 25.4);
    const src = renderPicture(plan, {
      kind: s.realistic ? "realistic" : "simple",
      lineWidth: 0.3,
      background: "transparent",
      fabricColor,
      threadWeight: doc.options?.threadWeight,
      margin: 0,
      dpi,
      maxSide: 6000,
    });
    return L.tiles.map((t) => {
      const cw = Math.min(W - t.x, L.tileW);
      const ch = Math.min(H - t.y, L.tileH);
      const cv = document.createElement("canvas");
      cv.width = Math.max(1, Math.round((cw / W) * src.width));
      cv.height = Math.max(1, Math.round((ch / H) * src.height));
      const ctx = cv.getContext("2d");
      if (!ctx) return "";
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(
        src,
        (t.x / W) * src.width,
        (t.y / H) * src.height,
        (cw / W) * src.width,
        (ch / H) * src.height,
        0,
        0,
        cv.width,
        cv.height,
      );
      return cv.toDataURL("image/png");
    });
  }, [plan, s.views.actualSize, s.realistic, s.paper, s.actualOverlap, fabricColor, doc.options?.threadWeight]);

  // dashed cut line 10 mm around the drawing's shape (not a box), for the pattern layouts
  useEffect(() => {
    let dead = false;
    if (!plan || !plan.flags.length || !(s.views.pattern || s.views.actualSize)) {
      setCutPath("");
      return;
    }
    const ids = doc.objects.filter((o) => o.visible).map((o) => o.id);
    const box = planBounds(plan);
    if (!ids.length || !box) {
      setCutPath("");
      return;
    }
    void engine
      .outlineShapes(doc, ids, CUT_OFFSET_MM, { bridge: 0, outerOnly: false, minArea: 0.5 })
      .then((shapes) => {
        if (!dead) setCutPath(cutLinePath(shapes, box.x, box.y));
      })
      .catch(() => {
        if (!dead) setCutPath("");
      });
    return () => {
      dead = true;
    };
  }, [doc, plan, s.views.pattern, s.views.actualSize]);

  const tileLayout = useMemo(
    () =>
      plan && s.views.actualSize
        ? planTiles(Math.max(0.1, plan.stats.width), Math.max(0.1, plan.stats.height), s.paper, s.actualOverlap)
        : null,
    [plan, s.views.actualSize, s.paper, s.actualOverlap],
  );

  const html = useMemo(() => {
    if (!plan || !pictures) return "";
    const fabric = fabricInfo(doc.fabric);
    const weight = threadWeightInfo(doc.options?.threadWeight);
    return sheetHtml(
      {
        name: doc.name,
        width: plan.stats.width,
        height: plan.stats.height,
        blocks,
        threadM: plan.stats.threadM,
        bobbinM: plan.stats.bobbinM,
        handTrims: plan.uncut?.count,
        overview: pictures.overview,
        patternPicture: pictures.pattern,
        cutPath: cutPath || undefined,
        blockPictures: pictures.blocks,
        actualPictures: actualPictures ?? undefined,
        needles: doc.needles ?? [],
        materials: [
          ["Hoop", doc.hoop.name],
          ["Fabric", fabric.label],
          ["Backing", fabric.backing],
          ["Topping", fabric.topping],
          ["Thread", `No. ${weight.weight}`],
          ["Needle", fabric.needle + (weight.weight !== 40 ? ` · thread: ${weight.needle}` : "")],
        ],
      },
      { title, client, purchaseOrder: po, notes, date: new Date() },
      s,
    );
  }, [plan, pictures, cutPath, actualPictures, blocks, doc.name, doc.fabric, doc.hoop.name, doc.needles, doc.options?.threadWeight, title, client, po, notes, s]);

  // the preview: pages zoomed to the box width, the frame as tall as its pages
  useEffect(() => {
    const f = frame.current;
    if (!f) return;
    const fit = () => {
      const d = f.contentDocument;
      if (!d?.body || !box.current) return;
      const pagePx = ((PAPERS[s.paper] ?? PAPERS.a4).w / 25.4) * 96;
      const zoom = Math.min(1, (box.current.clientWidth - 32) / pagePx);
      d.documentElement.style.setProperty("--zoom", String(zoom));
      f.style.height = `${Math.ceil(d.documentElement.scrollHeight) + 4}px`;
    };
    f.onload = fit;
    f.srcdoc = html;
  }, [html, s.paper]);

  const print = () => {
    const w = frame.current?.contentWindow;
    if (!w) return;
    w.focus();
    w.print();
  };
  const pickLogo = async () => {
    const f = await openFile([{ name: "Pictures", extensions: ["png", "jpg", "jpeg", "svg", "webp", "gif"] }]);
    if (!f) return;
    const ext = f.name.split(".").pop()?.toLowerCase();
    const type = ext === "svg" ? "image/svg+xml" : ext === "jpg" ? "image/jpeg" : `image/${ext}`;
    const url = await new Promise<string>((res) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result));
      r.readAsDataURL(new Blob([f.bytes as BlobPart], { type }));
    });
    set({ logo: url });
  };
  // no plan yet (the stitches are still being worked out): say so rather than
  // leaving the dialog open with nothing in it
  if (!plan)
    return (
      <Dialog
        title={`Print — ${doc.name || "design"}`}
        onClose={onClose}
        footer={
          <>
            <div className="flex-1" />
            <Btn onClick={onClose}>Close</Btn>
          </>
        }
      >
        <p className="px-0.5 py-2.5 text-sm leading-normal text-[var(--muted)]" style={{ marginTop: "0"}}>
          The stitches are still being worked out, so there is nothing to print yet. Close this and try again in a moment.
        </p>
      </Dialog>
    );
  const pages = VIEWS.filter(([v]) => s.views[v]).length;
  const printTitle = !pages
    ? "Select at least one layout on the left to print"
    : !html
      ? "The design has no stitches to print yet"
      : "Opens the system print dialog — choose “Save as PDF” there to save a PDF";

  return (
    <Dialog
      live
      xwide
      title={`Print — ${doc.name || "design"}`}
      onClose={onClose}
      footer={
        <>
          <span className="whitespace-nowrap text-sm tabular-nums text-[var(--muted)]" title={`Estimated sew time at ${s.spm} stitches per minute`}>
            {blocks.length} colour block{blocks.length === 1 ? "" : "s"} · {duration(jobSeconds(blocks, s))} at {s.spm} stitches/min
          </span>
          <div className="flex-1" />
          <Btn onClick={onClose}>Close</Btn>
          <Btn variant="primary" disabled={!pages || !html} onClick={print} title={printTitle}>
            <Printer width={14} height={14} /> Print / Save as PDF
          </Btn>
        </>
      }
    >
      <div className="grid min-h-[calc(var(--sp-unit)*105)] grid-cols-[300px_minmax(0,1fr)] items-start gap-[var(--sp-4-5)] max-[820px]:grid-cols-1">
        <div className="flex min-w-0 flex-col gap-3">
          <Section title="Layouts">
            {VIEWS.map(([v, l, hint]) => (
              <CheckBox
                key={v}
                className="flex-row items-center gap-2"
                checked={s.views[v]}
                label={l}
                title={hint}
                onChange={(_, d) => set({ views: { ...s.views, [v]: !!d.checked } })}
              />
            ))}
            <Row label="Paper" title="Page size for the print preview and PDF output">
              <Seg
                value={s.paper}
                options={
                  [
                    ["a4", "A4", "International A4 (210 × 297 mm)"],
                    ["a3", "A3", "International A3 (297 × 420 mm)"],
                    ["letter", "Letter", "US Letter (8.5 × 11 in)"],
                  ] as const
                }
                onChange={(v) => set({ paper: v })}
              />
            </Row>
            <Row label="Pictures" title="Realistic: shows the embroidery as sewn · Stitches: draws every stitch as a crisp line">
              <Seg
                value={!!s.realistic}
                options={
                  [
                    [true, "Realistic"],
                    [false, "Stitches"],
                  ] as const
                }
                onChange={(v) => set({ realistic: v })}
              />
            </Row>
            {s.views.operatorDetailed && (
              <Row label="Thumbnails" title="Size of each colour preview in the operator detailed view (10–110 mm)">
                <Num value={s.thumbnail} unit="mm" step={5} min={10} max={110} digits={0} onChange={(v) => set({ thumbnail: v })} />
              </Row>
            )}
          </Section>
          {s.views.actualSize && (
            <Section title="Actual-size pattern">
              <Row label="Overlap" title="Extra design printed on both sides of each join so the sheets line up (0–30 mm)">
                <Num value={s.actualOverlap} unit="mm" step={1} min={0} max={30} digits={0} onChange={(v) => set({ actualOverlap: v })} />
              </Row>
              <Row label="Marks" title="Print the crop corners, dashed cut line (10 mm around the drawing's shape), centre cross and + join marks on the actual-size sheets">
                <Toggle on={s.actualMarks} onChange={(v) => set({ actualMarks: v })} />
              </Row>
              <Row label="Grid" title="Spacing of the grid on the actual-size pattern (1–100 mm)">
                <Num value={s.alignGrid} unit="mm" step={1} min={1} max={100} digits={0} onChange={(v) => set({ alignGrid: v })} />
              </Row>
              {tileLayout && (
                <p className="px-0.5 py-1 text-sm leading-normal text-[var(--muted)]" style={{ margin: 0 }}>
                  {tileLayout.tiles.length === 1
                    ? "Fits on 1 sheet at true size"
                    : `Prints on ${tileLayout.tiles.length} sheets (${tileLayout.rows} × ${tileLayout.cols}) at true size`}
                </p>
              )}
            </Section>
          )}
          <Section title="Job">
            <label className="mb-2 flex flex-col gap-1 text-sm text-[var(--muted)]">
              <span className="whitespace-nowrap text-sm tabular-nums text-[var(--muted)]">Title</span>
              <TextInput value={title} placeholder={doc.name || "Job title"} onChange={(e) => setTitle(e.target.value)} />
            </label>
            <label className="mb-2 flex flex-col gap-1 text-sm text-[var(--muted)]">
              <span className="whitespace-nowrap text-sm tabular-nums text-[var(--muted)]">Client</span>
              <TextInput value={client} placeholder="Client name" onChange={(e) => setClient(e.target.value)} />
            </label>
            <label className="mb-2 flex flex-col gap-1 text-sm text-[var(--muted)]">
              <span className="whitespace-nowrap text-sm tabular-nums text-[var(--muted)]">Purchase order #</span>
              <TextInput value={po} onChange={(e) => setPo(e.target.value)} />
            </label>
          </Section>
          {s.views.operatorDetailed && (
            <Section title="Operator notes" defaultOpen={false}>
              {blocks.map((b, i) => (
                <label key={i} className="mb-1.5 flex items-center gap-1.5">
                  <i className="size-4 flex-none border border-[var(--swatch-edge)]" style={{ background: b.thread.color}} />
                  <TextInput
                    value={notes[i] ?? ""}
                    placeholder={`${i + 1}. ${b.thread.name}`}
                    onChange={(e) => setNotes((n) => Object.assign([...n], { [i]: e.target.value }))}
                  />
                </label>
              ))}
            </Section>
          )}
          <Section title="Estimated time" defaultOpen={false}>
            {/* the design's own values (Design ▸ Time estimates): one place, saved with the design */}
            <Row label="Speed" title="Rated machine speed in stitches per minute — saved with the design (Design ▸ Time estimates)">
              <Num value={s.spm} unit="spm" step={50} min={100} max={2000} digits={0} onChange={(v) => (set({ spm: v }), machine({ spm: v }))} />
            </Row>
            <Row label="Trim time" title="Estimated seconds added for every thread trim — saved with the design">
              <Num value={s.timeTrim} unit="s" step={1} min={0} max={120} digits={0} onChange={(v) => (set({ timeTrim: v }), machine({ trimSeconds: v }))} />
            </Row>
            <Row label="Colour change" title="Estimated seconds added for every colour change — saved with the design">
              <Num
                value={s.timeColorChange}
                unit="s"
                step={1}
                min={0}
                max={600}
                digits={0}
                onChange={(v) => (set({ timeColorChange: v }), machine({ colorChangeSeconds: v }))}
              />
            </Row>
            <Row label="Add to total" title="Extra time for hooping, preparing the machine, thread breaks or bobbin changes">
              <Num value={s.timeAdditional} unit="s" step={30} min={0} max={36000} digits={0} onChange={(v) => set({ timeAdditional: v })} />
            </Row>
            <Row label="Client pages" title="Include the estimated sew time on the client pages as well">
              <Toggle on={s.clientTimes} onChange={(v) => set({ clientTimes: v })} />
            </Row>
          </Section>
          <Section title="Branding" defaultOpen={false}>
            <Row label="Logo" title="Studio or company logo printed in the header of each page">
              <span style={{ display: "flex", gap: "var(--sp-1-5)", alignItems: "center"}}>
                {s.logo && <img src={s.logo} alt="" style={{ maxHeight: "calc(var(--sp-unit) * 6)", maxWidth: "calc(var(--sp-unit) * 17.5)"}} />}
                <Btn size="small" onClick={pickLogo} title="Choose a logo image to print in the page header">
                  <FileImage width={12} height={12} /> Choose…
                </Btn>
                {s.logo && (
                  <Btn variant="subtle" size="small" onClick={() => set({ logo: "" })} title="Remove the header logo">
                    Remove
                  </Btn>
                )}
              </span>
            </Row>
            <Row label="Footer" title="Print a custom footer line (such as your website or contact details) at the bottom of each page">
              <Toggle on={s.showFooter} onChange={(v) => set({ showFooter: v })} />
            </Row>
            {s.showFooter && <TextInput value={s.footer} onChange={(e) => set({ footer: e.target.value })} placeholder="Contact, website…" />}
            {s.views.info && (
              <>
                <span className="whitespace-nowrap text-sm tabular-nums text-[var(--muted)]">Information sheet</span>
                <TextArea value={s.infoText} onChange={(e) => set({ infoText: e.target.value })} placeholder="Care instructions, terms, contact…" />
              </>
            )}
          </Section>
        </div>
        <div className="min-w-0 rounded-[var(--r-lg)] border border-[var(--border-strong)] bg-[var(--bg-2)] p-2" ref={box}>
          {!pages ? (
            <p className="px-0.5 py-2.5 text-sm leading-normal text-[var(--muted)]" style={{ padding: "calc(var(--sp-unit) * 6)", textAlign: "center"}}>
              Select at least one layout on the left to preview and print your production sheet.
            </p>
          ) : !html ? (
            <p className="px-0.5 py-2.5 text-sm leading-normal text-[var(--muted)]" style={{ padding: "calc(var(--sp-unit) * 6)", textAlign: "center"}}>
              Add stitched objects to the design to preview and print a production sheet.
            </p>
          ) : null}
          <iframe ref={frame} title="Print preview" className="block w-full border-0" style={{ display: pages && html ? undefined : "none"}} />
        </div>
      </div>
    </Dialog>
  );
}
