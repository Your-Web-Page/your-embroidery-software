// Appliqué cutting files: SVG and DXF outlines for vinyl/fabric cutters.
//
// A cutter needs the fabric piece itself, not the embroidery machine's
// placement/tack-down/cover sequence. Each selected appliqué therefore becomes
// one named piece in the cut file. A positive seam allowance is grown with the
// engine's own outline offset (the same geometry as Outlines & offsets); when
// that is unavailable the original outline is written instead and the dialog
// says so. Registration marks are cut marks outside the pieces, not stitches.
//
// SVG and DXF are common interchange formats, not proprietary Cricut or
// Silhouette project formats. The SVG uses millimetre user units; the DXF is
// ASCII R12 polylines in millimetres with Y pointing up, as CAD/cutter
// software expects.

import { engine } from "../engine/client";
import type { Box } from "./geometry";
import { boundsOfPoints, flatten, unionBoxes } from "./geometry";
import type { DesignObject, StitchDocument, SubPath, Vec2 } from "../types";

export interface AppliqueCutOptions {
  /** Extra fabric outside the appliqué outline (mm); 0 cuts the outline exactly. */
  allowance: number;
  /** Cut four cross/round registration marks around the pieces. */
  marks: boolean;
}

export interface CutPiece {
  id: string;
  name: string;
  /** Closed cut contours in design millimetres. */
  paths: SubPath[];
  box: Box;
}

export interface CutProject {
  pieces: CutPiece[];
  /** Bounds of the pieces, before the file margin. */
  box: Box;
  /** Centres of the registration crosses (design millimetres). */
  marks: Vec2[];
  warnings: string[];
}

export interface CutFiles {
  svg: Uint8Array;
  dxf: Uint8Array;
  pieces: number;
  box: Box;
  warnings: string[];
  /** File name without extension, safe on every platform. */
  baseName: string;
}

const MARGIN = 10;
const MARK_OFFSET = 5;
const MARK_ARM = 2.5;
const MARK_RADIUS = 0.9;

const enc = new TextEncoder();
const round = (v: number) => Math.round(v * 1000) / 1000;
const fmt = (v: number) => String(round(v));
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

/** A plain file-name stem: no directories, quotes or colon/star/question characters. */
export function cutBaseName(name: string): string {
  const clean = name
    .trim()
    .replace(/[<>:"/\\|?*]/g, "-")
    .split("")
    .map((c) => (c.charCodeAt(0) < 32 ? "-" : c))
    .join("")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[.-]+|[.-]+$/g, "")
    .slice(0, 80);
  return clean || "design";
}

/** The visible appliqué objects a cut file is made from (an empty ids list means every appliqué). */
export function appliqueCutObjects(doc: StitchDocument, ids: readonly string[] = []): DesignObject[] {
  const wanted = new Set(ids);
  return doc.objects.filter((o) => o.visible && o.stitch.type === "applique" && (!wanted.size || wanted.has(o.id)));
}

function closedPaths(o: DesignObject): SubPath[] {
  return o.paths.filter((p) => p.closed && p.nodes.length >= 3);
}

function pathBox(paths: SubPath[]): Box | null {
  return boundsOfPoints(paths.flatMap((p) => flatten(p, 24)));
}

/**
 * Build the cut geometry. `ids` may name the selection; when it holds no
 * appliqués every visible appliqué in the design is used. The returned project
 * is also useful for the dialog's piece count and bounds.
 */
export async function buildAppliqueCutProject(doc: StitchDocument, ids: readonly string[] = [], opts: AppliqueCutOptions): Promise<CutProject> {
  const selected = new Set(ids);
  const chosen = appliqueCutObjects(doc, [...selected]);
  const objects = chosen.length ? chosen : selected.size ? [] : appliqueCutObjects(doc);
  const warnings: string[] = [];
  const allowance = Math.max(0, Math.min(20, Number.isFinite(opts.allowance) ? opts.allowance : 0));
  const pieces: CutPiece[] = [];
  // The engine's appliqué cover includes the cover-stitch band around the
  // outline. A cutter needs the fabric piece, so grow the bare outline: the
  // probe document turns every appliqué into plain geometry for the offset.
  const outlineDoc: StitchDocument = {
    ...doc,
    objects: doc.objects.map((o) => (o.stitch.type === "applique" ? { ...o, stitch: { type: "none" } } : o)),
  };

  for (const o of objects) {
    const paths = closedPaths(o);
    if (!paths.length) {
      warnings.push(`${o.name}: no closed outline to cut`);
      continue;
    }
    let cut = paths;
    if (allowance > 0) {
      try {
        const grown = await engine.outlineShapes(outlineDoc, [o.id], allowance, { bridge: 0, outerOnly: false, minArea: 0 });
        const usable = grown.filter((p) => p.closed && p.nodes.length >= 3);
        if (usable.length) cut = usable;
        else warnings.push(`${o.name}: the seam allowance left nothing to cut — using its own outline`);
      } catch (e) {
        warnings.push(`${o.name}: could not grow the seam allowance (${(e as Error).message || "offset failed"}) — using its own outline`);
      }
    }
    const box = pathBox(cut);
    if (!box) continue;
    pieces.push({ id: o.id, name: o.name || "Appliqué", paths: cut, box });
  }

  const box = unionBoxes(pieces.map((p) => p.box));
  if (!box) return { pieces: [], box: { x: 0, y: 0, w: 0, h: 0 }, marks: [], warnings };

  const marks: Vec2[] = opts.marks
    ? [
        [box.x - MARK_OFFSET, box.y - MARK_OFFSET],
        [box.x + box.w + MARK_OFFSET, box.y - MARK_OFFSET],
        [box.x + box.w + MARK_OFFSET, box.y + box.h + MARK_OFFSET],
        [box.x - MARK_OFFSET, box.y + box.h + MARK_OFFSET],
      ]
    : [];

  return { pieces, box, marks, warnings };
}

/** A polyline in file millimetres, with the duplicate closing point removed. */
function polyline(sp: SubPath, x0: number, y0: number): Vec2[] {
  const pts = flatten(sp, 24);
  if (pts.length > 1) {
    const a = pts[0];
    const b = pts[pts.length - 1];
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-4) pts.pop();
  }
  return pts.map(([x, y]) => [x - x0, y - y0]);
}

function svgPath(sp: SubPath, x0: number, y0: number): string {
  const pts = polyline(sp, x0, y0);
  if (!pts.length) return "";
  let d = `M ${fmt(pts[0][0])} ${fmt(pts[0][1])}`;
  for (const [x, y] of pts.slice(1)) d += ` L ${fmt(x)} ${fmt(y)}`;
  return `${d} Z`;
}

/** Build a cutter SVG (mm user units) for the project. */
export function appliqueCutSvg(project: CutProject, title = "Appliqué cutting file"): string {
  const b = project.box;
  const x0 = b.x - MARGIN;
  const y0 = b.y - MARGIN;
  const w = b.w + 2 * MARGIN;
  const h = b.h + 2 * MARGIN;
  const lines: string[] = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" version="1.1" width="${fmt(w)}mm" height="${fmt(h)}mm" viewBox="0 0 ${fmt(w)} ${fmt(h)}">`,
    `  <title>${esc(title)}</title>`,
    `  <desc>Appliqué cut outlines in millimetres${project.marks.length ? " with registration marks" : ""}. Cut each closed path; dashed or coloured layers are not a substitute for checking the cutter preview.</desc>`,
    `  <g id="applique-pieces" fill="none" stroke="#111111" stroke-width="0.12" stroke-linejoin="round" stroke-linecap="round">`,
  ];
  project.pieces.forEach((piece, i) => {
    lines.push(`    <g id="piece-${i + 1}" data-name="${esc(piece.name)}" data-source-id="${esc(piece.id)}">`);
    for (const sp of piece.paths) {
      const d = svgPath(sp, x0, y0);
      if (d) lines.push(`      <path d="${d}" />`);
    }
    lines.push("    </g>");
  });
  lines.push("  </g>");
  if (project.marks.length) {
    lines.push(`  <g id="registration-marks" fill="none" stroke="#d21f3c" stroke-width="0.15" stroke-linecap="round">`);
    for (const [mx, my] of project.marks) {
      const x = mx - x0;
      const y = my - y0;
      lines.push(
        `    <path d="M ${fmt(x - MARK_ARM)} ${fmt(y)} L ${fmt(x + MARK_ARM)} ${fmt(y)} M ${fmt(x)} ${fmt(y - MARK_ARM)} L ${fmt(x)} ${fmt(y + MARK_ARM)}" />`,
        `    <circle cx="${fmt(x)}" cy="${fmt(y)}" r="${fmt(MARK_RADIUS)}" />`,
      );
    }
    lines.push("  </g>");
  }
  lines.push("</svg>", "");
  return lines.join("\n");
}

function dxfPairs(pairs: (string | number)[]): string {
  return pairs.map((v) => String(v)).join("\n") + "\n";
}

function dxfPolyline(pts: Vec2[], closed: boolean, layer: string): string {
  if (pts.length < 2) return "";
  const out: (string | number)[] = ["0", "POLYLINE", "8", layer, "66", 1, "70", closed ? 1 : 0, "10", 0, "20", 0, "30", 0];
  for (const [x, y] of pts) out.push("0", "VERTEX", "8", layer, "10", round(x), "20", round(y), "30", 0);
  out.push("0", "SEQEND", "8", layer);
  return dxfPairs(out);
}

/** Build an ASCII DXF R12 file (closed POLYLINE entities, millimetres, Y up). */
export function appliqueCutDxf(project: CutProject): string {
  const b = project.box;
  const x0 = b.x - MARGIN;
  // DXF's Y axis points up: mirror around the padded top edge so the pieces
  // keep their left/right and front/back orientation.
  const top = b.y + b.h + MARGIN;
  const flip = ([x, y]: Vec2): Vec2 => [x - x0, top - y];
  const minX = 0;
  const minY = 0;
  const maxX = b.w + 2 * MARGIN;
  const maxY = b.h + 2 * MARGIN;

  let entities = "";
  for (const piece of project.pieces) {
    for (const sp of piece.paths) {
      entities += dxfPolyline(polyline(sp, 0, 0).map(flip), true, "CUT");
    }
  }
  for (const [mx, my] of project.marks) {
    const [x, y] = flip([mx, my]);
    entities += dxfPolyline(
      [
        [x - MARK_ARM, y],
        [x + MARK_ARM, y],
      ],
      false,
      "MARKS",
    );
    entities += dxfPolyline(
      [
        [x, y - MARK_ARM],
        [x, y + MARK_ARM],
      ],
      false,
      "MARKS",
    );
    const circle: Vec2[] = Array.from({ length: 16 }, (_, i) => {
      const a = (i / 16) * Math.PI * 2;
      return [x + Math.cos(a) * MARK_RADIUS, y + Math.sin(a) * MARK_RADIUS] as Vec2;
    });
    entities += dxfPolyline(circle, true, "MARKS");
  }

  return [
    dxfPairs(["0", "SECTION", "2", "HEADER"]),
    dxfPairs(["9", "$ACADVER", "1", "AC1009"]),
    dxfPairs(["9", "$INSUNITS", "70", 4]),
    dxfPairs(["9", "$MEASUREMENT", "70", 1]),
    dxfPairs(["9", "$EXTMIN", "10", round(minX), "20", round(minY), "30", 0]),
    dxfPairs(["9", "$EXTMAX", "10", round(maxX), "20", round(maxY), "30", 0]),
    dxfPairs(["0", "ENDSEC"]),
    dxfPairs(["0", "SECTION", "2", "ENTITIES"]),
    entities,
    dxfPairs(["0", "ENDSEC", "0", "EOF"]),
  ].join("");
}

/**
 * Build both cutter files in one go. Throws only when there is nothing to cut;
 * offset failures are reported in `warnings` and fall back to the outlines.
 */
export async function buildAppliqueCutFiles(doc: StitchDocument, ids: readonly string[] = [], opts: AppliqueCutOptions): Promise<CutFiles> {
  const project = await buildAppliqueCutProject(doc, ids, opts);
  if (!project.pieces.length) throw new Error("No closed appliqué shapes to cut — run Stitch ▸ Make appliqué on a closed shape first");
  const baseName = cutBaseName(doc.name || "design");
  return {
    svg: enc.encode(appliqueCutSvg(project, `${doc.name || "Design"} — appliqué cutting`)),
    dxf: enc.encode(appliqueCutDxf(project)),
    pieces: project.pieces.length,
    box: project.box,
    warnings: [...new Set(project.warnings)],
    baseName,
  };
}
