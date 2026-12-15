// Object ▸ Break apart on the current selection, as one undo step.

import type { DesignObject, Vec2 } from "../types";
import { engine } from "../engine/client";
import { fitPath } from "./bezier";
import { breakApartDoc, lineParts } from "./breakApart";
import { uid } from "./geometry";
import { keepPins } from "./pins";
import { useStore } from "../store";

type BreakOut = { kind: "valid" } | { kind: "removed" } | { kind: "parts"; parts: { rings: Vec2[][]; source: (number | null)[] }[] };

/** Split separate outlines of a fill or appliqué through the geometry engine. */
async function splitGeometry(o: DesignObject): Promise<DesignObject[] | null> {
  const lines = lineParts(o);
  if (lines) return lines;
  if (o.paths.length < 2) return null;
  const st = o.stitch.type;
  if (st !== "fill" && st !== "applique" && st !== "none") return null;
  if (st === "fill" && (o.stitch.gradient || o.stitch.tartan || o.stitch.ramp?.group)) return null;
  const closed = o.paths.filter((sp) => sp.closed && sp.nodes.length >= 3);
  if (closed.length < 2 || closed.length !== o.paths.length) return null;
  const r = await engine.convertShapes<BreakOut>("breakApart", { paths: closed, method: "simple", minArea: 0 });
  if (r.kind !== "parts" || r.parts.length < 2) return null;
  const parts = r.parts.map((p, i) => ({
    ...o,
    id: uid(),
    name: `${o.name} ${i + 1}`,
    paths: p.rings.map((rg, k) => (p.source[k] != null ? closed[p.source[k]!] : fitPath(rg, 0.02, true))),
    text: undefined,
    textGlyphs: undefined,
    clone: undefined,
    group: undefined,
  }));
  return keepPins(o, parts);
}

export async function breakApartSelection() {
  const s = useStore.getState();
  const doc = s.doc;
  const r = await breakApartDoc(doc, s.selection, splitGeometry);
  const now = useStore.getState();
  if (now.doc !== doc) return now.toast("The design changed while breaking apart — try again");
  if (r.error) return now.toast(r.error);
  if (!r.changed) {
    const n = s.selection.filter((id) => doc.objects.some((o) => o.id === id && !o.locked)).length;
    return now.toast(n > 1 ? "These items are already one piece each" : "This item is already one piece");
  }
  now.commit(() => r.doc);
  now.select(r.ids);
  const msg =
    r.made === 1 && r.changed === 1
      ? r.converted
        ? "Converted to shapes"
        : "Released from its group"
      : `Broke apart into ${r.made} piece${r.made === 1 ? "" : "s"}`;
  const kept = r.skipped ? ` · ${r.skipped} shared colour layer${r.skipped === 1 ? "" : "s"} left together` : "";
  now.toast(msg + kept, "success");
}
