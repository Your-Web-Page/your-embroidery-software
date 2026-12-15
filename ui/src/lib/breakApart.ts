// Break apart: split any selected item into its pieces in one step — groups
// open fully, lettering becomes separate letter shapes, and a shape made of
// several parts splits into one object per part. Converted Google Font
// lettering keeps the paths of each letter together (dots stay with their
// letter), using the outlines recorded when the text was laid out.

import type { DesignObject, StitchDocument } from "../types";
import { layerSetOf } from "./fillLayers";
import { uid } from "./geometry";
import { isFixedMember, pruneGroups } from "./layerRows";
import { keepPins } from "./pins";

export type SplitGeometry = (o: DesignObject) => Promise<DesignObject[] | null>;
export interface BreakResult {
  doc: StitchDocument;
  ids: string[];
  changed: number;
  made: number;
  converted: number;
  skipped: number;
  error?: string;
}

const sharedLayers = "Gradients, tartans and colour blends share one shape across all their colours — remove the gradient, tartan or blend first";

/** Are the recorded outline-letter paths still exactly this object's paths? */
function glyphsValid(o: DesignObject): boolean {
  const gs = o.textGlyphs;
  if (!Array.isArray(gs) || !gs.length) return false;
  const seen = new Set<number>();
  for (const g of gs) {
    if (!g || typeof g !== "object" || !Array.isArray(g.paths) || !g.paths.length) return false;
    if (g.name != null && typeof g.name !== "string") return false;
    for (const k of g.paths) {
      if (!Number.isInteger(k) || k < 0 || k >= o.paths.length || seen.has(k)) return false;
      seen.add(k);
    }
  }
  return seen.size === o.paths.length;
}

/** Embroidery letters may be several paths; only outline text can break per glyph. */
function isOutlineText(o: DesignObject): boolean {
  const f = o.text?.font ?? "";
  return !!o.text && !f.startsWith("emb:") && !f.startsWith("inkfont:");
}

/** A shared gradient, tartan or colour-blend layer must stay with its other layers. */
const isSharedLayer = (o: DesignObject) => !!layerSetOf(o) || isFixedMember(o);

const baseName = (o: DesignObject) => o.name.replace(/\s*\((?:fill|border|outline)\)\s*$/i, "").trim() || "Text";

/** Split an outline-font shape into one object per letter. */
function glyphParts(o: DesignObject, includeSingle = false): DesignObject[] | null {
  if (!glyphsValid(o)) return null;
  const gs = o.textGlyphs!;
  if (gs.length < 2) {
    if (!includeSingle) return null;
    return [{ ...o, text: undefined, textGlyphs: undefined, clone: undefined, group: undefined }];
  }
  const base = baseName(o);
  const role = o.text?.role ?? (o.name.match(/\((fill|border|outline)\)\s*$/i)?.[1]?.toLowerCase() as string | undefined);
  const suffix = role && role !== "fill" ? ` (${role})` : "";
  const parts = gs.map((g, i) => {
    const letter = typeof g.name === "string" ? g.name.trim() : "";
    return {
      ...o,
      id: uid(),
      name: letter ? `${base} · ${letter}${suffix}` : `${base} ${i + 1}${suffix}`,
      paths: g.paths.map((k) => o.paths[k]),
      text: undefined,
      textGlyphs: undefined,
      clone: undefined,
      group: undefined,
    };
  });
  return keepPins(o, parts);
}

/** Split a line made of several separate paths into one object per path. */
export function lineParts(o: DesignObject): DesignObject[] | null {
  if (o.paths.length < 2) return null;
  const st = o.stitch.type;
  if (st !== "running" && st !== "manual") return null;
  const paths = o.paths.filter((sp) => sp.nodes.length >= 2);
  if (paths.length < 2 || paths.length !== o.paths.length) return null;
  const parts = paths.map((sp, i) => ({
    ...o,
    id: uid(),
    name: `${o.name} ${i + 1}`,
    paths: [sp],
    text: undefined,
    textGlyphs: undefined,
    clone: undefined,
    group: undefined,
  }));
  return keepPins(o, parts);
}

const defaultSplit: SplitGeometry = async (o) => lineParts(o);

/**
 * Break apart the selected objects without touching the store. The action
 * supplies the engine split for multi-part shapes; without it, only lines
 * and recorded lettering split.
 */
export async function breakApartDoc(doc: StitchDocument, ids: string[], splitGeometry: SplitGeometry = defaultSplit): Promise<BreakResult> {
  if (!ids.length) return { doc, ids: [], changed: 0, made: 0, converted: 0, skipped: 0, error: "Select an item to break apart first" };
  const sel = new Set(ids);
  const selected = doc.objects.filter((o) => sel.has(o.id) && !o.locked);
  if (!selected.length) return { doc, ids: [], changed: 0, made: 0, converted: 0, skipped: 0, error: "Unlock the selected items first" };

  // A lettering's objects are one item: break the whole lettering, not one letter's style.
  const textGroups = new Set(selected.map((o) => o.text?.group).filter((g): g is string => !!g));
  const lockedGroups = new Set<string>();
  if (textGroups.size) for (const o of doc.objects) if (o.locked && o.text?.group && textGroups.has(o.text.group)) lockedGroups.add(o.text.group);
  const targets = new Map<string, DesignObject>(selected.map((o) => [o.id, o]));
  if (textGroups.size)
    for (const o of doc.objects) {
      const g = o.text?.group;
      if (!g || !textGroups.has(g)) continue;
      if (o.locked || lockedGroups.has(g)) targets.delete(o.id);
      else targets.set(o.id, o);
    }

  const trySplit = async (o: DesignObject): Promise<DesignObject[] | null> => {
    try {
      return await splitGeometry(o);
    } catch {
      return null;
    }
  };

  const replace = new Map<string, DesignObject[]>();
  const out: string[] = [];
  let changed = 0;
  let converted = 0;
  let skipped = 0;
  for (const o of doc.objects) {
    if (!targets.has(o.id)) continue;
    if (isSharedLayer(o)) {
      skipped++;
      continue;
    }
    let parts: DesignObject[] | null = null;
    if (o.text) {
      converted++;
      if (isOutlineText(o)) {
        parts = glyphParts(o, true);
        if (!parts) {
          const cleared: DesignObject = { ...o, text: undefined, textGlyphs: undefined, clone: undefined, group: undefined };
          const split = glyphsValid(o) ? null : await trySplit(cleared);
          parts = split?.length ? split : [cleared];
        }
      } else {
        // an embroidery letter is one shape, even when its glyph has several paths
        parts = [{ ...o, text: undefined, textGlyphs: undefined, clone: undefined, group: undefined }];
      }
    } else {
      parts = glyphParts(o);
      if (!parts && !glyphsValid(o)) parts = await trySplit(o);
    }
    if (!parts && o.group) parts = [{ ...o, group: undefined }];
    if (!parts) continue;
    parts = parts.map((p) => (p.group ? { ...p, group: undefined } : p));
    replace.set(o.id, parts);
    changed++;
    out.push(...parts.map((p) => p.id));
  }
  if (!changed) {
    if (skipped) return { doc, ids: [], changed: 0, made: 0, converted: 0, skipped, error: sharedLayers };
    return { doc, ids: [], changed: 0, made: 0, converted: 0, skipped: 0 };
  }
  const objects = doc.objects.flatMap((o) => replace.get(o.id) ?? [o]);
  return { doc: pruneGroups({ ...doc, objects }), ids: out, changed, made: out.length, converted, skipped };
}
