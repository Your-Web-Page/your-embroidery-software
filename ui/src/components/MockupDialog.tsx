// Customer mockup: place a realistic preview of the sewn design on a garment
// photo, or on the built-in shirt illustration, and save the result as a PNG.
// The picture is made on this computer; the photo is never uploaded.

import { useEffect, useRef, useState } from "react";
import { useStore } from "../store";
import { cleanFileName } from "../lib/machines";
import { openFile, saveFile } from "../lib/platform";
import { renderPicture } from "../lib/planImage";
import { Btn, Dialog, Num, Row, Slider } from "./ui";
import { cssToken } from "../lib/cssToken";

const W = 1200;
const H = 900;
const CANVAS_STYLE = {
  width: "100%",
  height: "auto",
  display: "block",
  borderRadius: "var(--r-lg)",
  border: "1px solid var(--border)",
  background: "var(--mockup-bg)",
  touchAction: "none",
} as const;

interface Scene {
  photo: HTMLImageElement | null;
  design: HTMLCanvasElement | null;
  garmentWidth: number;
  designWidth: number;
  xPct: number;
  yPct: number;
  rotation: number;
  shirtColor: string;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Frame extends Box {
  cx: number;
  cy: number;
  angle: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Contain an image inside the canvas without distortion. */
function contain(iw: number, ih: number, w: number, h: number): Box {
  const scale = Math.min(w / Math.max(iw, 1), h / Math.max(ih, 1));
  const dw = Math.max(1, iw * scale);
  const dh = Math.max(1, ih * scale);
  return { x: (w - dw) / 2, y: (h - dh) / 2, w: dw, h: dh };
}

/** Where the design sits on the mockup canvas. */
function designFrame(scene: Scene): Frame | null {
  if (!scene.design) return null;
  const photoBox = scene.photo ? contain(scene.photo.naturalWidth, scene.photo.naturalHeight, W, H) : null;
  // A customer photo has no physical scale, so the garment width is the ruler.
  // The built-in shirt's chest is about 42% of the canvas wide.
  const garmentPx = photoBox?.w ?? W * 0.42;
  const width = clamp((garmentPx * scene.designWidth) / Math.max(1, scene.garmentWidth), 8, W * 1.6);
  const height = Math.max(1, width * (scene.design.height / Math.max(1, scene.design.width)));
  const cx = (scene.xPct / 100) * W;
  const cy = (scene.yPct / 100) * H;
  return { x: cx - width / 2, y: cy - height / 2, w: width, h: height, cx, cy, angle: scene.rotation };
}

/** The front of a simple crew-neck shirt, used when no customer photo is chosen. */
function paintShirt(ctx: CanvasRenderingContext2D, color: string) {
  const cx = W / 2;
  const shoulder = H * 0.215;
  const hem = H * 0.83;
  const halfBody = W * 0.205;
  const halfNeck = W * 0.075;
  const halfShoulder = W * 0.135;
  const sleeve = W * 0.325;
  const sleeveHem = shoulder + H * 0.19;
  const armpit = shoulder + H * 0.135;

  ctx.save();
  ctx.shadowColor = cssToken("--mockup-shadow", "rgba(20, 25, 30, 0.18)");
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 10;
  ctx.beginPath();
  ctx.moveTo(cx - halfShoulder, shoulder);
  ctx.quadraticCurveTo(cx - W * 0.24, shoulder + H * 0.01, cx - sleeve, shoulder + H * 0.035);
  ctx.lineTo(cx - W * 0.29, sleeveHem);
  ctx.quadraticCurveTo(cx - W * 0.26, sleeveHem + H * 0.025, cx - halfBody - W * 0.035, sleeveHem - H * 0.015);
  ctx.lineTo(cx - halfBody, armpit);
  ctx.lineTo(cx - halfBody - W * 0.006, hem);
  ctx.quadraticCurveTo(cx, hem + H * 0.014, cx + halfBody + W * 0.006, hem);
  ctx.lineTo(cx + halfBody, armpit);
  ctx.lineTo(cx + halfBody + W * 0.035, sleeveHem - H * 0.015);
  ctx.quadraticCurveTo(cx + W * 0.26, sleeveHem + H * 0.025, cx + W * 0.29, sleeveHem);
  ctx.lineTo(cx + sleeve, shoulder + H * 0.035);
  ctx.quadraticCurveTo(cx + W * 0.24, shoulder + H * 0.01, cx + halfShoulder, shoulder);
  // neckline: a shallow curve between the shoulders
  ctx.quadraticCurveTo(cx + halfNeck, shoulder + H * 0.035, cx, shoulder + H * 0.04);
  ctx.quadraticCurveTo(cx - halfNeck, shoulder + H * 0.035, cx - halfShoulder, shoulder);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.strokeStyle = cssToken("--mockup-line", "rgba(20, 25, 30, 0.22)");
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  // collar and a couple of soft folds, so the illustration reads as fabric
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, shoulder + H * 0.04, halfNeck * 1.02, H * 0.034, 0, 0, Math.PI * 2);
  ctx.fillStyle = cssToken("--mockup-bg", "#eef0f1");
  ctx.fill();
  ctx.strokeStyle = cssToken("--mockup-line", "rgba(20, 25, 30, 0.22)");
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - halfBody * 0.48, armpit + 18);
  ctx.quadraticCurveTo(cx - halfBody * 0.35, H * 0.58, cx - halfBody * 0.44, hem - 16);
  ctx.moveTo(cx + halfBody * 0.52, armpit + 28);
  ctx.quadraticCurveTo(cx + halfBody * 0.38, H * 0.63, cx + halfBody * 0.46, hem - 24);
  ctx.strokeStyle = cssToken("--mockup-highlight", "rgba(255, 255, 255, 0.22)");
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.restore();
}

function paintMockup(canvas: HTMLCanvasElement, scene: Scene, guides: boolean) {
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = cssToken("--mockup-bg", "#eef0f1");
  ctx.fillRect(0, 0, W, H);

  if (scene.photo) {
    const box = contain(scene.photo.naturalWidth, scene.photo.naturalHeight, W, H);
    ctx.fillStyle = cssToken("--mockup-shade", "#e2e5e7");
    ctx.fillRect(box.x, box.y, box.w, box.h);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(scene.photo, box.x, box.y, box.w, box.h);
  } else {
    paintShirt(ctx, scene.shirtColor);
  }

  const f = designFrame(scene);
  if (!f || !scene.design) return;
  ctx.save();
  ctx.translate(f.cx, f.cy);
  ctx.rotate((f.angle * Math.PI) / 180);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(scene.design, -f.w / 2, -f.h / 2, f.w, f.h);
  if (guides) {
    ctx.strokeStyle = cssToken("--mockup-line-strong", "rgba(20, 25, 30, 0.48)");
    ctx.lineWidth = 1.5;
    ctx.setLineDash([7, 6]);
    ctx.strokeRect(-f.w / 2, -f.h / 2, f.w, f.h);
    ctx.setLineDash([]);
  }
  ctx.restore();
}

function insideFrame(f: Frame, x: number, y: number): boolean {
  const a = (f.angle * Math.PI) / 180;
  const dx = x - f.cx;
  const dy = y - f.cy;
  const lx = dx * Math.cos(a) + dy * Math.sin(a);
  const ly = -dx * Math.sin(a) + dy * Math.cos(a);
  return Math.abs(lx) <= f.w / 2 && Math.abs(ly) <= f.h / 2;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("The picture could not be read"));
    img.src = src;
  });
}

function readDataUrl(bytes: Uint8Array, type: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("The picture could not be read"));
    reader.readAsDataURL(new Blob([bytes as BlobPart], { type }));
  });
}

export function MockupDialog({ onClose }: { onClose: () => void }) {
  const doc = useStore((s) => s.doc);
  const plan = useStore((s) => s.plan);
  const planning = useStore((s) => s.planning);
  const storeFabric = useStore((s) => s.fabricColor);
  const [photoData, setPhotoData] = useState<string | null>(null);
  const [photo, setPhoto] = useState<HTMLImageElement | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [design, setDesign] = useState<HTMLCanvasElement | null>(null);
  const [designError, setDesignError] = useState<string | null>(null);
  const [designWidth, setDesignWidth] = useState(20);
  const [garmentWidth, setGarmentWidth] = useState(50);
  const [xPct, setXPct] = useState(50);
  const [yPct, setYPct] = useState(42);
  const [rotation, setRotation] = useState(0);
  const [shirtColor, setShirtColor] = useState(storeFabric && storeFabric !== "#f4f1ea" ? storeFabric : cssToken("--mockup-shirt", "#d6dee6"));
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ dx: number; dy: number } | null>(null);
  const widthSet = useRef(false);

  // A fresh design picture whenever the stitch plan changes. It is drawn with
  // a transparent background so the garment shows through.
  useEffect(() => {
    let live = true;
    setDesign(null);
    setDesignError(null);
    if (!plan || !plan.flags.length || !plan.stats.stitches) return;
    try {
      const picture = (kind: "realistic" | "simple") =>
        renderPicture(plan, {
          kind,
          dpi: 220,
          lineWidth: 0.3,
          background: "transparent",
          threadWeight: doc.options?.threadWeight,
          maxSide: 1600,
          margin: 0.5,
        });
      let next = picture("realistic");
      if (!next.width || !next.height || (next.width === 1 && next.height === 1)) throw new Error("The design has no drawable stitches");
      // Without WebGL the realistic renderer lays a fabric background behind
      // the stitches, which would hide the garment. Its corners are opaque in
      // that case, so fall back to the transparent line renderer.
      const corner = next.getContext("2d")?.getImageData(0, 0, 1, 1).data;
      if (corner && corner[3] > 8) next = picture("simple");
      if (live) setDesign(next);
    } catch (e) {
      if (live) setDesignError((e as Error).message);
    }
    return () => {
      live = false;
    };
  }, [plan, doc.options?.threadWeight]);

  // Start at the design's real sewn width in cm the first time a plan arrives.
  useEffect(() => {
    if (widthSet.current || !plan?.stats.width) return;
    widthSet.current = true;
    setDesignWidth(clamp(plan.stats.width / 10, 2, 60));
  }, [plan]);

  useEffect(() => {
    if (!photoData) {
      setPhoto(null);
      setPhotoBusy(false);
      setPhotoError(null);
      return;
    }
    let live = true;
    setPhotoBusy(true);
    setPhotoError(null);
    loadImage(photoData)
      .then((img) => {
        if (live) {
          setPhoto(img);
          setPhotoBusy(false);
        }
      })
      .catch((e: Error) => {
        if (live) {
          setPhoto(null);
          setPhotoBusy(false);
          setPhotoError(e.message);
        }
      });
    return () => {
      live = false;
    };
  }, [photoData]);

  const scene = { photo, design, garmentWidth, designWidth, xPct, yPct, rotation, shirtColor };

  useEffect(() => {
    if (canvasRef.current) paintMockup(canvasRef.current, scene, true);
    // each field is painted as the sliders move
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photo, design, garmentWidth, designWidth, xPct, yPct, rotation, shirtColor]);

  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / Math.max(1, r.width)) * W, y: ((e.clientY - r.top) / Math.max(1, r.height)) * H };
  };

  const down = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const f = designFrame(scene);
    if (!f) return;
    const p = point(e);
    if (!insideFrame(f, p.x, p.y)) return;
    drag.current = { dx: f.cx - p.x, dy: f.cy - p.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drag.current) return;
    const p = point(e);
    setXPct(clamp(((p.x + drag.current.dx) / W) * 100, 0, 100));
    setYPct(clamp(((p.y + drag.current.dy) / H) * 100, 0, 100));
  };

  const up = (e: React.PointerEvent<HTMLCanvasElement>) => {
    drag.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  };

  const pickPhoto = async () => {
    setSaveError(null);
    const f = await openFile([{ name: "Garment photos", extensions: ["png", "jpg", "jpeg", "webp"] }]);
    if (!f) return;
    const ext = f.name.split(".").pop()?.toLowerCase() ?? "png";
    const type = ext === "jpg" || ext === "jpeg" ? "image/jpeg" : ext === "webp" ? "image/webp" : "image/png";
    setPhotoBusy(true);
    try {
      setPhotoData(await readDataUrl(f.bytes, type));
    } catch (e) {
      setPhotoBusy(false);
      setPhotoError((e as Error).message);
    }
  };

  const useShirt = () => {
    setPhotoData(null);
    setPhoto(null);
    setPhotoError(null);
  };

  const exportPng = async () => {
    if (!design || saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      const out = document.createElement("canvas");
      paintMockup(out, scene, false);
      const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, "image/png"));
      if (!blob) throw new Error("The mockup could not be drawn");
      const file = `${cleanFileName(doc.name || "design")}-mockup.png`;
      const path = await saveFile(file, new Uint8Array(await blob.arrayBuffer()), [{ name: "PNG image", extensions: ["png"] }]);
      if (path) useStore.getState().toast(`Saved ${file}`, "success");
    } catch (e) {
      const message = (e as Error).message;
      setSaveError(message);
      useStore.getState().toast(`Mockup failed: ${message}`, "error");
    } finally {
      setSaving(false);
    }
  };

  const photoMode = !!photoData;
  const designCm = designWidth;
  const designAspect = design ? design.height / Math.max(1, design.width) : 0;
  const canExport = !!design && !saving && !designError;

  return (
    <Dialog
      wide
      title={`Customer mockup — ${doc.name || "design"}`}
      onClose={onClose}
      footer={
        <>
          <span className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">
            {photoMode ? "Garment photo" : "Built-in shirt"} · design {designCm.toFixed(1)} cm
            {designAspect ? ` · ${(designCm * designAspect).toFixed(1)} cm high` : ""}
          </span>
          <div className="flex-1" />
          <Btn onClick={onClose} disabled={saving}>
            Close
          </Btn>
          <Btn
            variant="primary"
            onClick={exportPng}
            disabled={!canExport}
            title={!design ? (planning ? "The stitches are still being planned" : "There are no stitches to show") : "Save the mockup as a PNG"}
          >
            {saving ? "Saving…" : "Export PNG"}
          </Btn>
        </>
      }
    >
      <p className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]" style={{ marginTop: "0"}}>
        Show a customer how the finished embroidery will look on a shirt. Open their garment photo, then drag the design or use the sliders to place it. Photos
        stay on this computer and are never uploaded.
      </p>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "calc(var(--sp-unit) * 3.5)", alignItems: "start"}}>
        <div>
          <canvas
            ref={canvasRef}
            width={W}
            height={H}
            aria-label="Garment mockup preview"
            style={{ ...CANVAS_STYLE, cursor: design ? "grab" : "default"}}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
          />
          <p className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]" style={{ margin: "var(--sp-1-5) 0 0"}}>
            {design ? "Drag the design on the preview to move it." : planning ? "The stitches are being planned…" : "The design has no stitches yet."}
          </p>
        </div>

        <div>
          <Row label="Garment" title="Use the built-in shirt or a customer photo">
            <div style={{ display: "flex", gap: "var(--sp-1-5)", flexWrap: "wrap"}}>
              <Btn size="small" variant={photoMode ? "secondary" : "primary"} onClick={useShirt} disabled={!photoMode || photoBusy}>
                Shirt
              </Btn>
              <Btn size="small" variant={photoMode ? "primary" : "secondary"} onClick={pickPhoto} disabled={photoBusy}>
                {photoBusy ? "Loading…" : "Open photo…"}
              </Btn>
            </div>
          </Row>
          {photoError && <p className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--warning-text)]">{photoError}</p>}
          {photoMode && (
            <Row label="Photo fit" title="The whole photo is fitted inside the preview without cropping">
              <span className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">Contain</span>
            </Row>
          )}
          {!photoMode && (
            <Row label="Fabric colour">
              <input
                type="color"
                value={shirtColor}
                onChange={(e) => setShirtColor(e.target.value)}
                aria-label="Mockup shirt colour"
                style={{ width: "calc(var(--sp-unit) * 10.5)", height: "calc(var(--sp-unit) * 6.5)", padding: "calc(var(--sp-unit) * 0.25)", border: "1px solid var(--border)", borderRadius: "var(--r-sm)", background: "var(--bg)"}}
              />
            </Row>
          )}

          <Row label="Garment width" title="Used to scale the design on the garment or photo">
            <Num
              value={garmentWidth}
              unit="cm"
              step={1}
              min={20}
              max={120}
              digits={0}
              onChange={(v) => {
                const next = clamp(v, 20, 120);
                setGarmentWidth(next);
                setDesignWidth((w) => Math.min(w, next * 1.2));
              }}
            />
          </Row>
          <Row label="Design width" title="The printed width of the embroidery on the mockup">
            <Slider value={designWidth} min={2} max={Math.max(20, garmentWidth * 1.2)} step={0.5} digits={1} unit="cm" onChange={(v) => setDesignWidth(v)} />
          </Row>
          <Row label="Across" title="Horizontal position on the mockup">
            <Slider value={xPct} min={0} max={100} step={1} digits={0} unit="%" onChange={setXPct} />
          </Row>
          <Row label="Down" title="Vertical position on the mockup">
            <Slider value={yPct} min={0} max={100} step={1} digits={0} unit="%" onChange={setYPct} />
          </Row>
          <Row label="Rotation" title="Turn the design on the garment">
            <Slider value={rotation} min={-180} max={180} step={1} digits={0} unit="°" onChange={setRotation} />
          </Row>

          <div className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]" style={{ marginTop: "var(--sp-2)"}}>
            {plan?.stats.stitches ? (
              <>
                {plan.stats.width.toFixed(1)} × {plan.stats.height.toFixed(1)} mm design · {plan.stats.stitches.toLocaleString()} stitches
              </>
            ) : (
              <>{planning ? "Planning…" : "No stitch plan yet"}</>
            )}
          </div>
          {designError && <p className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--warning-text)]">{designError}</p>}
          {saveError && <p className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--warning-text)]">{saveError}</p>}
        </div>
      </div>
    </Dialog>
  );
}
