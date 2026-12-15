// Named lettering / logo styles for repeat orders: a snapshot of the stitch
// settings and thread colours of the selected objects, kept in this browser.
// Applying a template puts the same sewing recipe on another selection: the
// objects keep their own shapes, lettering and placement, while the stitching,
// thread colours (and optionally their names) follow the saved style.

import { useStore } from "../store";
import type { DesignObject, StitchDocument, StitchParams, Thread } from "../types";
import { calibratedDefaults } from "./calibration";
import { deltaE, lab } from "./colorMath";
import { withPullComp } from "./fabricPresets";
import { needleThreadForColour } from "./needleBoardStore";
import { uid } from "./geometry";
import { loadJson, safeSetItem } from "./storage";
import { generateText, type TextSpec } from "./text";
import { carryOver } from "./textSettle";

const KEY = "yes.styleTemplates";
/** Bumped when the stored shape changes; older entries are ignored, not misread. */
export const STYLE_TEMPLATE_VERSION = 1;

export interface StyleTextSnapshot {
  /** How the lettering is built: fill, border, both or outline. */
  style: TextSpec["style"];
  borderWidth: number;
  fillAngle: number;
  fill?: TextSpec["fill"];
  trims?: TextSpec["trims"];
  colorSort?: TextSpec["colorSort"];
  crossScale?: boolean;
  /** Which part of a fill+border lettering this snapshot is. */
  role?: TextSpec["role"];
}

export interface StyleObjectSnapshot {
  /** The object's name when the style was saved. */
  name: string;
  /** A deep copy: every stitch setting, including underlay. */
  stitch: StitchParams;
  /** The thread it used, as it was when saved. */
  thread: Thread;
  /** Parametric lettering: the style settings a later text edit generates from. */
  text?: StyleTextSnapshot;
}

export interface StyleTemplate {
  id: string;
  name: string;
  /** Newest first in the dialog. */
  createdAt: number;
  updatedAt: number;
  objects: StyleObjectSnapshot[];
}

interface StoredTemplates {
  version: number;
  templates: StyleTemplate[];
}

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const finite = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);

function readThread(v: unknown): Thread | null {
  if (!isRecord(v) || typeof v.id !== "string") return null;
  return {
    id: v.id,
    name: typeof v.name === "string" ? v.name : "Colour",
    color: typeof v.color === "string" && /^#[0-9a-f]{6}$/i.test(v.color) ? v.color : "#808080",
    brand: typeof v.brand === "string" ? v.brand : "",
    code: typeof v.code === "string" ? v.code : "",
    ...(typeof v.weight === "number" ? { weight: v.weight } : {}),
    ...(typeof v.minStitch === "number" ? { minStitch: v.minStitch } : {}),
  };
}

const TEXT_STYLES = new Set<TextSpec["style"]>(["fill", "border", "fillBorder", "outline"]);
const TEXT_FILLS = new Set<NonNullable<TextSpec["fill"]>>([
  "font",
  "tatami",
  "contour",
  "spiral",
  "radial",
  "hilbert",
  "stipple",
  "meander",
  "guided",
  "circular",
  "flow",
  "curved",
  "cross",
  "tartan",
]);
const TEXT_TRIMS = new Set<NonNullable<TextSpec["trims"]>>(["never", "letter", "word", "line"]);
const TEXT_SORTS = new Set<NonNullable<TextSpec["colorSort"]>>(["off", "all", "line", "word"]);

function readTextStyle(v: unknown): StyleTextSnapshot | undefined {
  if (!isRecord(v) || typeof v.style !== "string" || !TEXT_STYLES.has(v.style as TextSpec["style"])) return undefined;
  const fill = typeof v.fill === "string" && TEXT_FILLS.has(v.fill as NonNullable<TextSpec["fill"]>) ? (v.fill as NonNullable<TextSpec["fill"]>) : undefined;
  const trims =
    typeof v.trims === "string" && TEXT_TRIMS.has(v.trims as NonNullable<TextSpec["trims"]>) ? (v.trims as NonNullable<TextSpec["trims"]>) : undefined;
  const colorSort =
    typeof v.colorSort === "string" && TEXT_SORTS.has(v.colorSort as NonNullable<TextSpec["colorSort"]>)
      ? (v.colorSort as NonNullable<TextSpec["colorSort"]>)
      : undefined;
  return {
    style: v.style as TextSpec["style"],
    borderWidth: finite(v.borderWidth, 1.2),
    fillAngle: finite(v.fillAngle, 45),
    ...(fill ? { fill } : {}),
    ...(trims ? { trims } : {}),
    ...(colorSort ? { colorSort } : {}),
    ...(typeof v.crossScale === "boolean" ? { crossScale: v.crossScale } : {}),
    ...(v.role === "fill" || v.role === "border" || v.role === "outline" || v.role === "glyph" ? { role: v.role } : {}),
  };
}

function readObject(v: unknown): StyleObjectSnapshot | null {
  if (!isRecord(v) || !isRecord(v.stitch) || typeof v.stitch.type !== "string") return null;
  const thread = readThread(v.thread);
  if (!thread) return null;
  const text = readTextStyle(v.text);
  return {
    name: typeof v.name === "string" ? v.name : "Style",
    stitch: v.stitch as unknown as StitchParams,
    thread,
    ...(text ? { text } : {}),
  };
}

function readTemplate(v: unknown): StyleTemplate | null {
  if (!isRecord(v) || typeof v.id !== "string" || typeof v.name !== "string" || !Array.isArray(v.objects)) return null;
  const objects = v.objects.map(readObject).filter((o): o is StyleObjectSnapshot => !!o);
  if (!objects.length) return null;
  const createdAt = finite(v.createdAt, Date.now());
  return {
    id: v.id,
    name: v.name,
    createdAt,
    updatedAt: finite(v.updatedAt, createdAt),
    objects,
  };
}

/** Every saved template, newest first. Unreadable or older entries are skipped. */
export function listStyleTemplates(): StyleTemplate[] {
  const raw = loadJson<unknown>(KEY, null);
  if (!isRecord(raw) || raw.version !== STYLE_TEMPLATE_VERSION || !Array.isArray(raw.templates)) return [];
  return raw.templates
    .map(readTemplate)
    .filter((t): t is StyleTemplate => !!t)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

function writeTemplates(templates: StyleTemplate[]): boolean {
  const stored: StoredTemplates = { version: STYLE_TEMPLATE_VERSION, templates };
  return safeSetItem(KEY, JSON.stringify(stored));
}

/** A short label for an object's stitching, used in the template list. */
export const STITCH_KIND_LABEL: Record<StitchParams["type"], string> = {
  running: "line",
  satin: "satin",
  fill: "fill",
  applique: "appliqué",
  manual: "manual",
  none: "no stitch",
};

/** The stitch kinds of a template and how many objects use each, e.g. "satin ×2, fill". */
export function styleKinds(template: StyleTemplate): string {
  const counts = new Map<StitchParams["type"], number>();
  for (const o of template.objects) counts.set(o.stitch.type, (counts.get(o.stitch.type) ?? 0) + 1);
  return [...counts.entries()].map(([type, n]) => `${STITCH_KIND_LABEL[type]}${n > 1 ? ` ×${n}` : ""}`).join(" · ");
}

/** The template's colour sequence, for a quick visual check against repeat orders. */
export function styleThreads(template: StyleTemplate): Thread[] {
  const seen = new Set<string>();
  const out: Thread[] = [];
  for (const o of template.objects) {
    const key = `${o.thread.color}|${o.thread.brand}|${o.thread.code}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(o.thread);
  }
  return out;
}

function cloneStitch(stitch: StitchParams): StitchParams {
  return structuredClone(stitch);
}

/** A saved style cannot carry a gradient, tartan or colour-blend group without its other layers. */
function groupedFill(stitch: StitchParams): boolean {
  return stitch.type === "fill" && !!(stitch.gradient || stitch.tartan || stitch.ramp?.group);
}

function textStyleOf(text: TextSpec): StyleTextSnapshot {
  return {
    style: text.style,
    borderWidth: text.borderWidth,
    fillAngle: text.fillAngle,
    ...(text.fill ? { fill: text.fill } : {}),
    ...(text.trims ? { trims: text.trims } : {}),
    ...(text.colorSort ? { colorSort: text.colorSort } : {}),
    ...(text.crossScale !== undefined ? { crossScale: text.crossScale } : {}),
    ...(text.role ? { role: text.role } : {}),
  };
}

/**
 * Save the selected objects' stitching as a named style. The relative order is
 * the design's own layer order. Returns the new template, or null when there is
 * nothing selected or browser storage refused it.
 */
export function saveSelectionAsTemplate(name: string, doc: StitchDocument, ids: string[]): StyleTemplate | null {
  const s = useStore.getState();
  const objects = doc.objects.filter((o) => ids.includes(o.id));
  if (!objects.length) {
    s.toast("Select the lettering or logo whose style you want to save", "error");
    return null;
  }
  const trimmed = name.trim() || objects[0].name?.trim() || "Logo style";
  if (objects.some((o) => groupedFill(o.stitch))) {
    s.toast("Gradients, tartans and colour blends can't be saved as a style yet — select the solid-colour parts instead", "error");
    return null;
  }
  const byId = new Map(doc.threads.map((t) => [t.id, t]));
  const snaps: StyleObjectSnapshot[] = [];
  for (const o of objects) {
    const thread = byId.get(o.thread) ?? doc.threads[0];
    if (!thread) continue;
    snaps.push({
      name: o.name,
      stitch: cloneStitch(o.stitch),
      thread: structuredClone(thread),
      ...(o.text ? { text: textStyleOf(o.text) } : {}),
    });
  }
  if (!snaps.length) {
    s.toast("Those objects have no colour to save", "error");
    return null;
  }
  const now = Date.now();
  const template: StyleTemplate = {
    id: uid("sty"),
    name: trimmed,
    createdAt: now,
    updatedAt: now,
    objects: snaps,
  };
  const templates = [template, ...listStyleTemplates()];
  if (!writeTemplates(templates)) {
    s.toast("The style could not be saved — browser storage is full or blocked", "error");
    return null;
  }
  s.toast(`Saved style “${trimmed}” · ${snaps.length} object${snaps.length === 1 ? "" : "s"}`, "success");
  return template;
}

/**
 * Apply a saved style to the current selection. Styles map to the selected
 * objects in layer order; with one saved style it applies to every selected
 * object, and extra selections repeat the saved styles in order. Thread colours
 * are matched to the design's existing spools by colour (brand and code first),
 * then to a visually indistinguishable spool; a colour the design doesn't have
 * is added once. Parametric letterings are regenerated from the saved style so
 * a later text edit keeps it.
 */
export async function applyStyleTemplate(id: string, opts: { applyNames?: boolean } = {}): Promise<number> {
  const s = useStore.getState();
  const template = listStyleTemplates().find((t) => t.id === id);
  if (!template) {
    s.toast("That style is no longer saved", "error");
    return 0;
  }
  const doc = s.doc;
  if (template.objects.some((o) => groupedFill(o.stitch))) {
    s.toast("This saved style uses a gradient, tartan or blend and can't be applied safely", "error");
    return 0;
  }
  const targets = doc.objects.filter((o) => s.selection.includes(o.id) && !o.locked);
  if (!targets.length) {
    s.toast("Select the objects to give this style to", "error");
    return 0;
  }
  const threads = [...doc.threads];
  const added: Thread[] = [];
  const resolved = new Map<string, string>();
  const usedNeedles = new Set<number>();
  const threadFor = (snap: Thread): string => {
    const memo = resolved.get(snap.id);
    if (memo && threads.some((t) => t.id === memo)) return memo;
    const colour = snap.color.toLowerCase();
    const exact = threads.find(
      (t) =>
        t.color.toLowerCase() === colour &&
        (t.brand ?? "").toLowerCase() === (snap.brand ?? "").toLowerCase() &&
        (t.code ?? "").toLowerCase() === (snap.code ?? "").toLowerCase(),
    );
    const sameColour = exact ?? threads.find((t) => t.color.toLowerCase() === colour);
    if (sameColour) {
      resolved.set(snap.id, sameColour.id);
      return sameColour.id;
    }
    // A very close colour is the same thread to the eye (ΔE 5): a repeat order
    // shouldn't grow a duplicate spool for a shade off by a hair.
    const wanted = lab(snap.color);
    let nearest: Thread | null = null;
    let nearestD = 5;
    for (const t of threads) {
      const d = deltaE(wanted, lab(t.color));
      if (d <= nearestD) {
        nearestD = d;
        nearest = t;
      }
    }
    if (nearest) {
      resolved.set(snap.id, nearest.id);
      return nearest.id;
    }
    const needleThread = needleThreadForColour(snap.color, usedNeedles);
    if (needleThread) {
      const linked = useStore.getState().doc.threads.find((t) => t.id === needleThread);
      if (linked) {
        threads.push(linked);
        resolved.set(snap.id, needleThread);
        return needleThread;
      }
    }
    const fresh: Thread = { ...structuredClone(snap), id: uid("t") };
    threads.push(fresh);
    added.push(fresh);
    resolved.set(snap.id, fresh.id);
    return fresh.id;
  };
  // each target's new stitch/thread/name, built from the document as it is now
  const styles = template.objects;
  const changes = new Map<string, { stitch: StitchParams; thread: string; name?: string; textThread?: string; text?: StyleTextSnapshot }>();
  const textSources = new Map<string, StyleObjectSnapshot[]>();
  targets.forEach((o, i) => {
    const style = styles.length === 1 ? styles[0] : styles[i % styles.length];
    const thread = threadFor(style.thread);
    const stitch = cloneStitch(style.stitch);
    // a layered 3D satin's base thread was part of the saved style; point it at
    // the matching spool in this design too
    if (stitch.type === "satin" && stitch.layered?.baseThread) {
      stitch.layered = { ...stitch.layered, baseThread: thread };
    }
    changes.set(o.id, {
      stitch,
      thread,
      ...(opts.applyNames ? { name: style.name } : {}),
      // a parametric lettering regenerates from its own thread field and style
      ...(o.text ? { textThread: thread } : {}),
      ...(o.text && style.text ? { text: style.text } : {}),
    });
    if (o.text && style.text) {
      const list = textSources.get(o.text.group) ?? [];
      list.push(style);
      textSources.set(o.text.group, list);
    }
  });
  // letterings are recipes, not individual objects: lay the whole group out
  // again with the saved style so a fillBorder style really becomes fill+border
  const replacements = new Map<string, DesignObject[]>();
  for (const [group, sources] of textSources) {
    const old = doc.objects.filter((o) => o.text?.group === group);
    const style = sources.find((x) => x.text?.role === "fill") ?? sources.find((x) => x.text) ?? sources[0];
    if (!old.length || old.some((o) => o.locked) || !style?.text) continue;
    const patch: Omit<StyleTextSnapshot, "role"> = { ...style.text };
    delete (patch as StyleTextSnapshot).role;
    const fillSource = sources.find((x) => x.text?.role === "fill") ?? style;
    // A fill-only target has no border object to map, but the saved style may
    // still carry a contrasting border recipe from its source lettering.
    const borderSource = sources.find((x) => x.text?.role === "border") ?? styles.find((x) => x.text?.role === "border");
    const fillThread = threadFor(fillSource.thread);
    const borderThread = borderSource ? threadFor(borderSource.thread) : fillThread;
    const base = old[0].text!;
    const spec: TextSpec = {
      ...base,
      ...patch,
      group,
      thread: fillThread,
      borderThread,
      role: undefined,
      colorIndex: undefined,
    };
    try {
      // The old spec laid out again is the base carryOver compares against:
      // start/end points, trims, stops, visibility and links set on the old
      // letters survive the style change instead of resetting to the font's.
      const [baseLayout, fresh] = await Promise.all([generateText({ ...base, role: undefined, colorIndex: undefined }), generateText(spec)]);
      if (!fresh.length) throw new Error("the font has no letters for this text");
      const carried = carryOver(old, baseLayout, withPullComp(fresh, doc, calibratedDefaults(doc.fabric)));
      if (opts.applyNames) {
        carried.forEach((o, i) => {
          const saved = sources[i] ?? sources.find((x) => x.text?.role === o.text?.role) ?? sources[0];
          if (saved?.name) o.name = saved.name;
        });
      }
      // ids and the design's own group stay, so clones and the selection follow
      replacements.set(group, carried);
    } catch (e) {
      s.toast(`Could not restyle “${old[0].name}”: ${(e as Error).message}. Its stitch settings were applied instead.`, "error");
    }
  }
  s.commit((d) => {
    const done = new Set<string>();
    return {
      ...d,
      threads: [...d.threads, ...added],
      objects: d.objects.flatMap((o) => {
        const group = o.text?.group;
        if (group && replacements.has(group)) {
          if (done.has(group)) return [];
          done.add(group);
          return replacements.get(group)!;
        }
        const c = changes.get(o.id);
        if (!c) return [o];
        return [
          {
            ...o,
            ...(c.name ? { name: c.name } : {}),
            stitch: c.stitch,
            thread: c.thread,
            handEdited: undefined,
            ...(o.text && (c.textThread || c.text)
              ? {
                  text: {
                    ...o.text,
                    ...(c.text ?? {}),
                    ...(c.textThread
                      ? {
                          thread: c.textThread,
                          borderThread: o.text.borderThread === o.thread ? c.textThread : o.text.borderThread,
                        }
                      : {}),
                  },
                }
              : {}),
          },
        ];
      }),
    };
  });
  if (replacements.size) {
    // the regenerated letters carry their old ids where they could; any new
    // part (a border added by the style) joins the selection
    const after = useStore.getState();
    const alive = new Set(after.doc.objects.map((o) => o.id));
    const freshIds = [...replacements.values()].flat().map((o) => o.id);
    after.select([...new Set([...after.selection.filter((id) => alive.has(id)), ...freshIds])]);
  }
  s.toast(
    `Applied “${template.name}” to ${targets.length} object${targets.length === 1 ? "" : "s"}${added.length ? ` · added ${added.length} colour${added.length === 1 ? "" : "s"}` : ""}`,
    "success",
  );
  return targets.length;
}

export function renameStyleTemplate(id: string, name: string): boolean {
  const trimmed = name.trim();
  if (!trimmed) return false;
  const s = useStore.getState();
  const templates = listStyleTemplates();
  const at = templates.findIndex((t) => t.id === id);
  if (at < 0) return false;
  templates[at] = { ...templates[at], name: trimmed, updatedAt: Date.now() };
  if (!writeTemplates(templates)) {
    s.toast("The style name could not be saved — browser storage is full or blocked", "error");
    return false;
  }
  s.toast(`Renamed the style to “${trimmed}”`, "success");
  return true;
}

export function deleteStyleTemplate(id: string): boolean {
  const s = useStore.getState();
  const templates = listStyleTemplates();
  const next = templates.filter((t) => t.id !== id);
  if (next.length === templates.length) return false;
  if (!writeTemplates(next)) {
    s.toast("The style could not be deleted — browser storage is full or blocked", "error");
    return false;
  }
  s.toast("Deleted the saved style");
  return true;
}
