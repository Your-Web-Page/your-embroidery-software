// Photo stitch: turn a picture into a bounded thread mosaic, preview the
// exact colour grid, then add the fill objects to the design.

import { ArrowRotateRight as RefreshCw, ArrowUpFromSquare as ImageUp, CircleDashed as Loader2, Picture as ImageIcon } from "@gravity-ui/icons";
import { useEffect, useMemo, useRef, useState } from "react";
import { objectBounds, unionBoxes } from "../lib/geometry";
import { buildPhotoStitch, photoPalette, type PhotoImage, type PhotoPalette, type PhotoStitchResult } from "../lib/photoStitch";
import { openFile } from "../lib/platform";
import { useStore } from "../store";
import { Btn, Dialog, Num, Row, Seg, Slider, Toggle } from "./ui";

type CentreOn = "hoop" | "selection";

export function PhotoStitchDialog({ onClose }: { onClose: () => void }) {
  const doc = useStore((s) => s.doc);
  const selection = useStore((s) => s.selection);
  const [image, setImage] = useState<PhotoImage | null>(null);
  const [width, setWidth] = useState(90);
  const [columns, setColumns] = useState(36);
  const [colors, setColors] = useState(6);
  const [removeBackground, setRemoveBackground] = useState(true);
  const [brightness, setBrightness] = useState(0);
  const [contrast, setContrast] = useState(0);
  const [centreOn, setCentreOn] = useState<CentreOn>(selection.length ? "selection" : "hoop");
  const [result, setResult] = useState<PhotoStitchResult | null>(null);
  const [palette, setPalette] = useState<PhotoPalette[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const paletteCache = useRef(new Map<string, PhotoPalette[]>());
  const task = useRef(0);

  const selectedBox = useMemo(() => unionBoxes(doc.objects.filter((o) => selection.includes(o.id) && o.visible).map(objectBounds)), [doc.objects, selection]);
  const resultBox = useMemo(() => (result ? unionBoxes(result.objects.map(objectBounds)) : null), [result]);
  const outsideHoop =
    !!resultBox &&
    (resultBox.x < -0.5 || resultBox.y < -0.5 || resultBox.x + resultBox.w > doc.hoop.width + 0.5 || resultBox.y + resultBox.h > doc.hoop.height + 0.5);
  const target = useMemo<[number, number]>(
    () =>
      centreOn === "selection" && selectedBox
        ? [selectedBox.x + selectedBox.w / 2, selectedBox.y + selectedBox.h / 2]
        : [doc.hoop.width / 2, doc.hoop.height / 2],
    [centreOn, selectedBox, doc.hoop.width, doc.hoop.height],
  );
  const pick = async () => {
    const f = await openFile([{ name: "Pictures", extensions: ["png", "jpg", "jpeg", "webp", "bmp", "gif"] }]);
    if (!f) return;
    setImage({ name: f.name, bytes: f.bytes });
    setResult(null);
    setPalette([]);
    setError(null);
  };

  useEffect(() => {
    if (!image) return;
    const id = ++task.current;
    let live = true;
    setResult(null);
    setError(null);
    setBusy(true);
    const timer = setTimeout(async () => {
      try {
        const key = `${image.name}:${image.bytes.length}:${colors}`;
        let pal = paletteCache.current.get(key);
        if (!pal) {
          pal = await photoPalette(image, colors);
          paletteCache.current.set(key, pal);
        }
        if (!live || id !== task.current) return;
        const r = await buildPhotoStitch(image, {
          widthMm: width,
          columns,
          colors,
          removeBackground,
          brightness,
          contrast,
          center: target,
          palette: pal.map((p) => p.rgb),
          paletteNames: pal.map((p) => p.name),
        });
        if (!live || id !== task.current) return;
        setPalette(pal);
        setResult(r);
      } catch (e) {
        if (live && id === task.current) setError((e as Error).message);
      } finally {
        if (live && id === task.current) setBusy(false);
      }
    }, 160);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [image, width, columns, colors, removeBackground, brightness, contrast, target]);

  // the quantised grid, one canvas pixel per cell
  useEffect(() => {
    const c = canvas.current;
    if (!c || !result) return;
    c.width = result.cols;
    c.height = result.rows;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    for (const cell of result.cells) {
      const rgb = result.palette[cell.color]?.rgb ?? [0, 0, 0];
      ctx.fillStyle = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
      ctx.fillRect(cell.col, cell.row, 1, 1);
    }
  }, [result]);

  const add = () => {
    if (!result || busy) return;
    if (outsideHoop) {
      useStore.getState().toast("The photo stitch extends past the hoop — make it smaller or centre it on the hoop", "error");
      return;
    }
    const s = useStore.getState();
    s.addObjects(result.objects, result.threads);
    s.select(result.objects.map((o) => o.id));
    s.toast(
      `Photo stitch added · ${result.cols} × ${result.rows} cells · ${result.colors} colour${result.colors === 1 ? "" : "s"} · about ${result.estimatedStitches.toLocaleString()} stitches`,
      "success",
    );
    onClose();
  };

  // the canvas is one pixel per cell: scale it up so the grid is easy to see
  const previewZoom = result ? Math.max(1, Math.floor(240 / Math.max(result.cols, result.rows))) : 1;
  // list only the palette colours that cells actually use
  const usedPalette = result ? result.palette.filter((_, i) => result.cells.some((c) => c.color === i)) : [];

  return (
    <Dialog
      title="Photo stitch"
      wide
      onClose={onClose}
      footer={
        <>
          <span className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">
            {busy
              ? "Building the photo grid…"
              : result
                ? outsideHoop
                  ? "The result extends past the hoop — adjust its size or placement"
                  : `${result.cols} × ${result.rows} cells · ${result.widthMm.toFixed(0)} × ${result.heightMm.toFixed(0)} mm · about ${result.estimatedStitches.toLocaleString()} stitches`
                : "A bounded embroidery mosaic — one fill per colour"}
          </span>
          <div className="flex-1" />
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn
            variant="primary"
            onClick={add}
            disabled={!result || busy || outsideHoop}
            title={
              !result
                ? "Open a picture and wait for its preview"
                : outsideHoop
                  ? "Make the picture smaller or centre it on the hoop first"
                  : "Add the photo stitch objects to the design"
            }
          >
            {busy ? <Loader2 width={14} height={14} className="animate-spin" /> : <ImageUp width={14} height={14} />} Add to design
          </Btn>
        </>
      }
    >
      <p className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]" style={{ marginTop: "0" }}>
        A photo stitch is a small colour grid sewn with tatami fills. It keeps the picture's proportions and is limited to about 1,400 cells so every colour
        stays a fast, editable fill object rather than thousands of tiny shapes.
      </p>
      {!image ? (
        <div
          style={{
            minHeight: "calc(var(--sp-unit) * 55)",
            display: "grid",
            placeItems: "center",
            border: "1px dashed var(--border)",
            borderRadius: "var(--r-xl)",
            padding: "calc(var(--sp-unit) * 6)",
            textAlign: "center",
          }}
        >
          <div>
            <ImageIcon width={34} height={34} strokeWidth={1.4} style={{ opacity: 0.55 }} />
            <p style={{ margin: "var(--sp-2) 0 var(--sp-2-5)" }}>Choose a photograph, logo or drawing.</p>
            <Btn variant="primary" onClick={pick}>
              <ImageUp width={14} height={14} /> Open a picture…
            </Btn>
          </div>
        </div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(270px, 1fr))", gap: "calc(var(--sp-unit) * 4.5)", alignItems: "start" }}>
          <div>
            <div
              style={{
                position: "relative",
                minHeight: "calc(var(--sp-unit) * 60)",
                display: "grid",
                placeItems: "center",
                background: "var(--bg-3, var(--panel))",
                border: "1px solid var(--border)",
                borderRadius: "var(--r-lg)",
                overflow: "hidden",
                padding: "var(--sp-3)",
              }}
            >
              {error ? (
                <div style={{ color: "var(--danger)", padding: "var(--sp-3)", textAlign: "center", maxWidth: "calc(var(--sp-unit) * 90)" }}>{error}</div>
              ) : result ? (
                <canvas
                  ref={canvas}
                  aria-label="Quantised photo stitch preview"
                  style={{
                    display: "block",
                    width: result ? `${result.cols * previewZoom}px` : undefined,
                    height: result ? `${result.rows * previewZoom}px` : undefined,
                    maxWidth: "100%",
                    imageRendering: "pixelated",
                    border: "1px solid var(--border)",
                  }}
                />
              ) : (
                <div
                  className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]"
                  style={{ display: "flex", gap: "var(--sp-2)", alignItems: "center" }}
                >
                  {busy && <Loader2 width={16} height={16} className="animate-spin" />} {busy ? "Reading the picture…" : "No preview yet"}
                </div>
              )}
              {busy && result && (
                <div
                  style={{
                    position: "absolute",
                    right: "var(--sp-2-5)",
                    top: "var(--sp-2-5)",
                    background: "var(--panel)",
                    border: "1px solid var(--border)",
                    borderRadius: "var(--r-md)",
                    padding: "calc(var(--sp-unit) * 0.75) calc(var(--sp-unit) * 1.75)",
                  }}
                >
                  <Loader2 width={13} height={13} className="animate-spin" />
                </div>
              )}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "var(--sp-2)", marginTop: "var(--sp-2)" }}>
              <span
                className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]"
                style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1 }}
                title={image.name}
              >
                {image.name}
              </span>
              <Btn size="small" onClick={pick} title="Choose another picture">
                <RefreshCw width={13} height={13} /> Replace
              </Btn>
            </div>
            {result && (
              <div style={{ marginTop: "var(--sp-2-5)" }}>
                <div
                  className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]"
                  style={{ marginBottom: "calc(var(--sp-unit) * 1.25)" }}
                >
                  Stitch colours {result.skipped ? `· ${result.skipped} background cell${result.skipped === 1 ? "" : "s"} left unstitched` : ""}
                </div>
                <div style={{ display: "flex", gap: "calc(var(--sp-unit) * 1.75)", flexWrap: "wrap" }}>
                  {usedPalette.map((p, i) => (
                    <span
                      key={`${p.color}-${i}`}
                      title={`${p.name} · ${p.color.toUpperCase()}`}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "calc(var(--sp-unit) * 1.25)",
                        fontSize: "var(--fs-sm)",
                        border: "1px solid var(--border)",
                        borderRadius: "var(--r-full)",
                        padding: "var(--sp-0-5) var(--sp-2) var(--sp-0-5) calc(var(--sp-unit) * 0.75)",
                      }}
                    >
                      <span
                        style={{
                          width: "calc(var(--sp-unit) * 4.25)",
                          height: "calc(var(--sp-unit) * 4.25)",
                          borderRadius: "var(--r-full)",
                          background: p.color,
                          border: "1px solid color-mix(in srgb, var(--text) 25%, transparent)",
                        }}
                      />
                      {p.name}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
          <div>
            <Row label="Finished width" title="Width in the hoop; height follows the picture's aspect ratio">
              <Num value={width} unit="mm" step={5} min={30} max={300} digits={0} onChange={setWidth} />
            </Row>
            <Row label="Cells across" title="More columns keep more detail, but each cell becomes smaller and denser">
              <Num value={columns} step={1} min={12} max={64} digits={0} onChange={(v) => setColumns(Math.round(v))} />
            </Row>
            <Row label="Colours" title="How many colours the picture is reduced to">
              <Num value={colors} step={1} min={2} max={8} digits={0} onChange={(v) => setColors(Math.round(v))} />
            </Row>
            <Row label="Centre on" title="Place the finished picture in the hoop or over the selected objects">
              <Seg
                value={centreOn}
                options={
                  [
                    ["hoop", "Hoop", "Centre the picture in the hoop"],
                    ["selection", "Selection", selectedBox ? "Centre the picture over the selected objects" : "Select one or more objects first"],
                  ] as const
                }
                onChange={setCentreOn}
              />
            </Row>
            <Row label="Remove background" title="Leave near-white and transparent pixels unstitched">
              <Toggle on={removeBackground} onChange={setRemoveBackground} />
            </Row>
            <Row label="Brightness" title="Lighten or darken the picture before it is quantised">
              <Slider value={brightness} min={-100} max={100} step={5} unit="%" digits={0} onChange={setBrightness} />
            </Row>
            <Row label="Contrast" title="Increase or reduce the difference between the picture's light and dark areas">
              <Slider value={contrast} min={-100} max={100} step={5} unit="%" digits={0} onChange={setContrast} />
            </Row>
            {outsideHoop && resultBox && (
              <p className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--warning-text)]">
                The result spans {resultBox.x.toFixed(1)}–{(resultBox.x + resultBox.w).toFixed(1)} × {resultBox.y.toFixed(1)}–
                {(resultBox.y + resultBox.h).toFixed(1)} mm, outside the {doc.hoop.width} × {doc.hoop.height} mm hoop. Reduce the finished width or centre it on
                the hoop.
              </p>
            )}
            <p className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">
              {result
                ? `Estimated ${result.estimatedStitches.toLocaleString()} stitches in ${result.colors} colour${result.colors === 1 ? "" : "s"}. Each colour is one fill object; unlock the layers to adjust density or angle afterwards.`
                : palette.length > 0
                  ? `${palette.length} colours ready.`
                  : "The preview and stitch estimate appear here."}
            </p>
          </div>
        </div>
      )}
    </Dialog>
  );
}
