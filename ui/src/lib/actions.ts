import { engine, type SvgText } from "../engine/client";
import { profileValues } from "./machines";
import { conjugate, makeClone } from "./clones";
import { dropPlaceholderTab, emptyDoc, rememberSavedDesign, useStore } from "../store";
import type { DesignObject, Hoop, StitchDocument } from "../types";
import { objectBounds, transformObject, translateMat, unionBoxes, uid } from "./geometry";
import { fitObjects } from "./fitHoop";
import { dec, isTauri, openFile, pickComputerFile, saveFile } from "./platform";
import { freshCopies } from "./copies";
import { checkDoc } from "./docCheck";
import { projectBytes } from "./projectFile";
import { optimizeSteps, optimizesNothing } from "./prefs";
import { fit } from "./zoom";
import { lastHoop, lastSetup, profileOfSetup, sameHoop } from "./needleSetup";

// every embroidery format the engine reads (crates/yes), extension aliases included
export const MACHINE_EXT = [
  ...["dst", "pes", "pec", "jef", "exp", "vp3", "xxx", "u01", "u00", "u02", "tbf", "sew"],
  ...["hus", "shv", "pcs", "pcd", "pcq", "pcm", "ksm", "max", "spx", "phb", "phc", "jpx"],
  ...["dsb", "dsz", "zxy", "tap", "dat", "stx", "emd", "exy", "e00", "e01", "e02", "fxy", "f00", "f01", "f02"],
  ...["zhs", "10o", "100", "bro", "gt", "inb", "mit", "new", "stc"],
];
export const IMAGE_EXT = ["png", "jpg", "jpeg", "webp", "bmp", "gif"];
// the project file: `.yes` since the rename; `.yes` still opens, unchanged format
const PROJECT_EXT = ["yes"];

function loadDoc(doc: StitchDocument, path: string | null) {
  const s = useStore.getState();
  const before = s;
  // a design from a file: the fields every part of the app reads are there
  const checked = checkDoc(doc, emptyDoc());
  if (!checked) throw new Error("the file isn't a Yes design");
  if (checked.dropped)
    s.toast(`${checked.dropped} damaged object${checked.dropped === 1 ? " was" : "s were"} left out — the rest of the design opened`, "error");
  // it opens in a tab of its own: the design on screen stays as it is. Without
  // a file path it gets a fresh recents row, never a same-name design's row.
  s.newTab(checked.doc, path, false, path ? undefined : null);
  s.set({
    selection: [],
    nodeSel: [],
    gradNodes: [],
    activeThread: null,
    anim: { ...s.anim, index: null, playing: false },
  });
  dropPlaceholderTab(before);
  setTimeout(() => fit("hoop"), 0);
}

/** Whether the design may be replaced: saved, empty, or the user says so. */
export function confirmDiscard(): boolean {
  const s = useStore.getState();
  return s.saved || !s.doc.objects.length || confirm("Discard unsaved changes?");
}

export function newDocument() {
  const before = useStore.getState();
  before.newTab(newDesign());
  dropPlaceholderTab(before);
  // a new design starts with its machine, hoop and needles: one screen sets them
  useStore.getState().setDialog("needles");
}

/**
 * An empty design on a machine and hoop: the machine the last new design was
 * set up with, else the design's own hoop until you add a machine.
 */
export function newDesign() {
  const doc = emptyDoc();
  const last = lastSetup();
  if (!last) return doc;
  const base = profileOfSetup(last);
  const values = last.base === "doc" ? null : profileValues(base);
  const remembered: Hoop | null = lastHoop();
  const hoop: Hoop | null = (remembered && last.hoops.some((h) => sameHoop(h, remembered)) ? remembered : last.hoops[0]) ?? null;
  return {
    ...doc,
    machine: values ? { ...doc.machine, cutter: undefined, cutOver: undefined, ...values, profile: last.id } : { ...doc.machine, profile: last.id },
    ...(hoop ? { hoop } : {}),
  };
}

/** `launch`: a file Yes was opened with replaces the design (once it has loaded; the user was asked already). */
async function handleBytes(name: string, path: string | null, bytes: Uint8Array, mode: "open" | "openNew" | "import" | "launch") {
  const s = useStore.getState();
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  try {
    if (IMAGE_EXT.includes(ext)) {
      // the picture is ready before the tab work: the digitizer reads it as it opens
      pending.image = { name, bytes };
      pending.imageNew = mode === "openNew";
      if (mode === "openNew") {
        // the artwork gets a tab of its own, not the design behind the start screen
        try {
          s.newTab();
          dropPlaceholderTab(s);
        } catch {
          // the tab bookkeeping must not stop the picture from opening
          s.set({ home: false });
        }
      } else s.set({ home: false });
      s.setDialog("digitize");
      return true;
    }
    let doc: StitchDocument;
    let warnings: string[] = [];
    if (ext === "svg") {
      const r = await engine.importSvg(dec.decode(bytes));
      doc = await withSvgTexts(r.document, r.texts ?? []);
      warnings = r.warnings;
      doc.name = name.replace(/\.[^.]+$/, "");
    } else if (PROJECT_EXT.includes(ext)) {
      doc = JSON.parse(dec.decode(bytes));
    } else {
      doc = await engine.importEmbroidery(bytes, name);
    }
    // a design opens in a new tab; only a file Yes was started with replaces the restored one
    if (mode === "launch" || mode === "openNew" || (mode === "open" && (PROJECT_EXT.includes(ext) || !s.doc.objects.length))) {
      if (mode === "launch" && !confirmDiscard()) return false;
      loadDoc(doc, PROJECT_EXT.includes(ext) ? path : null);
    } else {
      // merge into the current design, centred in the hoop
      s.set({ home: false });
      const box = unionBoxes(doc.objects.map(objectBounds));
      const dx = box ? s.doc.hoop.width / 2 - (box.x + box.w / 2) : 0;
      const dy = box ? s.doc.hoop.height / 2 - (box.y + box.h / 2) : 0;
      const m = translateMat(dx, dy);
      // its groups, letterings, gradients and blends get new ids (it may be the same file again);
      // threads of a colour the design has are shared (addObjects)
      const fresh = freshCopies(doc, doc.objects);
      const objs = fresh.objects.map((o) => {
        const t = transformObject(o, m);
        // a clone moved with its original keeps its place relative to it
        return o.clone ? { ...t, clone: { ...conjugate(o.clone, m), of: fresh.ids.get(o.clone.of) ?? o.clone.of } } : t;
      });
      s.addObjects(objs, doc.threads, fresh.parents, fresh.names);
      s.select(objs.map((o) => o.id));
    }
    for (const w of warnings) s.toast(w);
    s.toast(`Loaded ${name}`, "success");
    warnIfLargerThanHoop();
    return true;
  } catch (e) {
    s.toast(`Could not open ${name}: ${(e as Error).message}`, "error");
    return false;
  }
}

/** Open project bytes that came from somewhere other than a file picker (Yes Cloud). */
export async function openDocumentBytes(name: string, bytes: Uint8Array): Promise<boolean> {
  return handleBytes(name, null, bytes, "open");
}

/**
 * Open a file from the container's folder (`path` is its folder-relative path):
 * it gets a tab of its own, and a Yes project saves back to that file.
 */
export async function openStoredDocument(path: string, bytes: Uint8Array): Promise<boolean> {
  return handleBytes(path.split("/").pop() || path, path, bytes, "openNew");
}

const OPEN_FILTERS: Parameters<typeof openFile>[0] = [
  // pictures before the long machine list: a system dialog cuts a long filter
  // short, and a picture at its end could not be picked
  { name: "All supported", extensions: ["yes", "svg", ...IMAGE_EXT, ...MACHINE_EXT] },
  { name: "Yes project", extensions: ["yes"] },
  { name: "SVG artwork", extensions: ["svg"] },
  { name: "Embroidery files", extensions: MACHINE_EXT },
];

/** `asNew` opens even a machine or SVG file in a tab of its own (the start screen's Open design). */
export async function openDocument(asNew = false) {
  const f = await pickFile(OPEN_FILTERS);
  if (f) await handleBytes(f.name, f.path, f.bytes, asNew ? "openNew" : "open");
}

/**
 * Open a file from this computer, in a tab of its own. The folder dialog's
 * "This computer…" needs it: openDocument would ask the folder dialog again on
 * a served page.
 */
export async function openLocalDocument(): Promise<void> {
  try {
    const f = await pickComputerFile(OPEN_FILTERS);
    // a desktop file keeps its path, so Save writes back to it
    if (f) await handleBytes(f.name, f.path, f.bytes, "openNew");
  } catch (e) {
    useStore.getState().toast(`Could not open the file: ${(e as Error)?.message ?? e}`, "error");
  }
}

/** The file picker; a file that can't be read says so. */
async function pickFile(filters: Parameters<typeof openFile>[0]) {
  try {
    return await openFile(filters);
  } catch (e) {
    useStore.getState().toast(`Could not open the file: ${(e as Error)?.message ?? e}`, "error");
    return null;
  }
}

export async function importFile(asNew = false) {
  const f = await pickFile([
    // artwork first, in its own short filter: a system dialog cuts a long
    // filter list short, and PNG at the end of the machine list could not be
    // picked from the start screen
    { name: "Artwork & pictures", extensions: ["svg", ...IMAGE_EXT] },
    { name: "Embroidery files", extensions: MACHINE_EXT },
    { name: "All supported", extensions: ["svg", ...IMAGE_EXT, ...MACHINE_EXT] },
  ]);
  if (f) await handleBytes(f.name, f.path, f.bytes, asNew ? "openNew" : "import");
}

/**
 * Desktop: open the file Yes was started with ("Open with Yes",
 * a double-clicked design or picture), and on macOS the files the system hands
 * over while it runs. A file opened at launch replaces the restored design
 * instead of being merged into it.
 */
export async function openLaunchFiles() {
  if (!isTauri) return;
  const [{ invoke }, { listen }, { readFile }] = await Promise.all([
    import("@tauri-apps/api/core"),
    import("@tauri-apps/api/event"),
    import("@tauri-apps/plugin-fs"),
  ]);
  const openQueued = async () => {
    const [path, ...rest] = await invoke<string[]>("startup_files");
    if (!path) return;
    const s = useStore.getState();
    // the design is replaced only after the user agreed, once the file has loaded
    // (handleBytes asks, so a broken file leaves the design as it was)
    const name = path.split(/[\\/]/).pop() ?? path;
    let bytes: Uint8Array;
    try {
      bytes = await readFile(path);
    } catch (e) {
      s.toast(`Could not open ${name}: ${(e as Error).message ?? e}`, "error");
      return;
    }
    // replaced only once the file has loaded (a broken file leaves the design as it was)
    await handleBytes(name, path, bytes, "launch");
    if (rest.length) s.toast(`Opened ${name}. Open the other ${rest.length === 1 ? "file" : `${rest.length} files`} with File ▸ Open…`);
  };
  await listen("open-files", () => void openQueued());
  await openQueued();
}

export async function openDroppedFile(file: File) {
  await handleBytes(file.name, null, new Uint8Array(await file.arrayBuffer()), "import");
}

/** A file the installed web app was opened with (the manifest's file_handlers): like the desktop's launch file. */
export async function openLaunchedFile(file: File) {
  await handleBytes(file.name, null, new Uint8Array(await file.arrayBuffer()), "launch");
}

export async function saveDocument(saveAs = false): Promise<boolean> {
  const s = useStore.getState();
  const doc = s.doc;
  // the tab that asked for the save: the user can switch tabs while a slow
  // folder or cloud write runs, and the path belongs to this design, not the shown one
  const tab = s.activeTab;
  const recent = s.recentId;
  const bytes = projectBytes(doc);
  let path: string | null;
  try {
    path = await saveFile(`${doc.name || "design"}.yes`, bytes, [{ name: "Yes project", extensions: ["yes"] }], saveAs ? null : s.filePath);
  } catch (e) {
    s.toast(`Could not save: ${(e as Error)?.message ?? e}`, "error");
    return false;
  }
  if (!path) return false;
  // saved is what was written: edits made while the file was written stay unsaved
  // (what path is: a file on the desktop, or in the container's folder — lib/platform
  // saves straight back to it, and a plain browser asks again either way)
  const recentId = rememberSavedDesign(doc, path, recent);
  useStore.getState().markTabSaved(tab, doc, path, recentId);
  s.toast("Saved", "success");
  return true;
}

/** Optimise the sewing order with the steps chosen in the flyout beside the button (Preferences keep them). */
export async function optimizeOrder() {
  const s = useStore.getState();
  if (!s.doc.objects.length) return;
  const steps = optimizeSteps(s.prefs, s.doc.fabric);
  const only = steps.selectionOnly && s.selection.length ? s.selection : undefined;
  if (optimizesNothing(steps)) return s.toast("Nothing to optimise — every step is switched off in the menu beside the button", "info");
  const r = await engine.optimize(s.doc, {
    colors: steps.colors,
    travel: steps.travel,
    foamLast: steps.foamLast,
    ends: steps.ends,
    links: steps.links,
    locked: steps.locked,
    centerOut: steps.centerOut,
    outlines: steps.outlines,
    selection: only,
  });
  // applied to the design as it is now: edits made meanwhile stay, new objects go last
  const ends = new Map(r.ends.map((e) => [e.id, e.end]));
  const reset = new Set(r.linksReset);
  s.commit((d) => {
    const byId = new Map(d.objects.map((o) => [o.id, o]));
    const ordered = r.order.map((id) => byId.get(id)).filter((o): o is DesignObject => !!o);
    const placed = new Set(ordered.map((o) => o.id));
    const objects = [...ordered, ...d.objects.filter((o) => !placed.has(o.id))].map((o) => {
      if (!ends.has(o.id) && !reset.has(o.id)) return o;
      const out = { ...o };
      const e = ends.get(o.id);
      if (e) out.end = e;
      if (reset.has(o.id)) delete out.link;
      return out;
    });
    return { ...d, objects };
  });
  const beforeMm = Math.round(r.travelBeforeMm);
  const afterMm = Math.round(r.travelAfterMm);
  if (r.colorChangesAfter >= r.colorChangesBefore && r.trimsAfter >= r.trimsBefore && afterMm >= beforeMm && !r.ends.length && !r.linksReset.length)
    return s.toast("Already optimal — no colour changes, trims or jumps could be reduced");
  const parts = [
    `colour changes ${r.colorChangesBefore} → ${r.colorChangesAfter}`,
    `trims ${r.trimsBefore} → ${r.trimsAfter}`,
    `jump distance ${beforeMm} → ${afterMm} mm`,
  ];
  if (r.ends.length) parts.push(`${r.ends.length} end point${r.ends.length > 1 ? "s" : ""} moved`);
  if (r.linksReset.length) parts.push(`${r.linksReset.length} connection${r.linksReset.length > 1 ? "s" : ""} back to Automatic`);
  s.toast(`Optimised: ${parts.join(", ")}`, "success");
}

export function selectAll() {
  const s = useStore.getState();
  s.select(s.doc.objects.filter((o) => o.visible && !o.locked).map((o) => o.id));
}

export function nudge(dx: number, dy: number) {
  const s = useStore.getState();
  if (!s.selection.length) return;
  const m = translateMat(dx, dy);
  s.commit((d) => ({ ...d, objects: d.objects.map((o) => (s.selection.includes(o.id) && !o.locked ? transformObject(o, m) : o)) }));
}

/** The margin round the design when the hoop is fitted to it (mm). */
const FIT_MARGIN = 10;

/** The hoop size that holds the design with a margin, in whole centimetres (null: nothing to fit). */
export function hoopForDesign(doc: StitchDocument): { width: number; height: number } | null {
  const box = unionBoxes(doc.objects.map(objectBounds));
  if (!box) return null;
  const size = (v: number) => Math.max(20, Math.ceil((v + 2 * FIT_MARGIN) / 10) * 10);
  return { width: size(box.w), height: size(box.h) };
}

/** A custom hoop round the whole design, and the design centred in it (one undo step). */
export function fitHoopToDesign() {
  const s = useStore.getState();
  const fit = hoopForDesign(s.doc);
  if (!fit) {
    s.toast("Nothing to fit the hoop to — the design is empty", "info");
    return;
  }
  const box = unionBoxes(s.doc.objects.map(objectBounds))!;
  const m = translateMat(fit.width / 2 - (box.x + box.w / 2), fit.height / 2 - (box.y + box.h / 2));
  s.commit((d) => ({ ...d, hoop: { name: "Custom", width: fit.width, height: fit.height }, objects: d.objects.map((o) => transformObject(o, m)) }));
  s.toast(`Hoop set to ${fit.width} × ${fit.height} mm`, "success");
}

/** After opening a file: a design bigger than the hoop says so (else every object shows "Outside the hoop"). */
function warnIfLargerThanHoop() {
  const s = useStore.getState();
  const box = unionBoxes(s.doc.objects.map(objectBounds));
  const { width, height } = s.doc.hoop;
  if (!box || (box.w <= width + 0.01 && box.h <= height + 0.01)) return;
  s.toast(
    `The design (${Math.ceil(box.w)} × ${Math.ceil(box.h)} mm) is larger than the ${width} × ${height} mm hoop — choose a larger hoop, or use Fit to design (Design ▸ Hoop)`,
    "error",
  );
}

export function centerInHoop() {
  const s = useStore.getState();
  const ids = s.selection.length ? s.selection : s.doc.objects.map((o) => o.id);
  const box = unionBoxes(s.doc.objects.filter((o) => ids.includes(o.id)).map(objectBounds));
  if (!box) return;
  const m = translateMat(s.doc.hoop.width / 2 - (box.x + box.w / 2), s.doc.hoop.height / 2 - (box.y + box.h / 2));
  s.commit((d) => ({ ...d, objects: d.objects.map((o) => (ids.includes(o.id) ? transformObject(o, m) : o)) }));
}

/**
 * Scale the selection (or the whole design) down until it fits the hoop, and
 * centre it in the frame. A design that already fits is centred, not scaled;
 * locked and hidden objects stay where they are.
 */
export function fitInHoop() {
  const s = useStore.getState();
  const chosen = s.selection.length ? s.doc.objects.filter((o) => s.selection.includes(o.id)) : s.doc.objects;
  const size = `${s.doc.hoop.width} × ${s.doc.hoop.height} mm`;
  if (!chosen.some((o) => o.visible && !o.locked)) {
    if (!chosen.length) return s.toast("Nothing to fit — draw or select an object first", "info");
    return s.toast(`Nothing to fit — the ${s.selection.length ? "selection is" : "design is"} hidden or locked`, "info");
  }
  // half a millimetre to spare: the satin's width and pull compensation reach past the paths
  const fitted = fitObjects(chosen, s.doc.hoop, 0.5);
  const held = chosen.filter((o) => o.locked && o.visible).length;
  const heldNote = held ? ` — ${held} locked object${held === 1 ? " stays" : "s stay"} where ${held === 1 ? "it is" : "they are"}` : "";
  if (fitted.scale >= 0.9999 && !fitted.moved) return s.toast(`It already fits the ${size} hoop and is centred${heldNote}`);
  const byId = new Map(fitted.objects.map((o) => [o.id, o]));
  s.commit((d) => ({ ...d, objects: d.objects.map((o) => byId.get(o.id) ?? o) }));
  const message = fitted.scale < 0.9999 ? `Scaled to ${Math.round(fitted.scale * 100)} % and centred in the ${size} hoop` : `Centred in the ${size} hoop`;
  s.toast(`${message}${heldNote}`, "success");
}

/** Hand-off slots for dialogs opened by other parts of the UI. */
/** What the digitizer opens with: a picture, and the output (shapes or cross stitch). */
export const pending: {
  image: { name: string; bytes: Uint8Array } | null;
  output: "shapes" | "cross" | null;
  /** The image was opened from the start screen into its own blank tab. */
  imageNew: boolean;
} = {
  image: null,
  output: null,
  imageNew: false,
};

/** Open the digitizer, optionally set to an output (cross stitch from a picture). */
export function openDigitizer(output?: "shapes" | "cross") {
  pending.output = output ?? null;
  useStore.getState().setDialog("digitize");
}

/** Linked clones of the selection (Alt+D): they follow their originals. */
export function cloneSelection() {
  const s = useStore.getState();
  const sel = s.doc.objects.filter((o) => s.selection.includes(o.id));
  if (!sel.length) return;
  const clones = sel.map((o) => makeClone(o));
  s.addObjects(clones);
  s.select(clones.map((c) => c.id));
  s.toast(
    `${clones.length} clone${clones.length > 1 ? "s" : ""}: they follow the original${clones.length > 1 ? "s" : ""} — edit an original to change its clones`,
  );
}

/**
 * SVG <text> as lettering: each text set in the default font at its size and
 * colour, where it was in the sewing order, aligned like the SVG text.
 */
export async function withSvgTexts(doc: StitchDocument, texts: SvgText[]): Promise<StitchDocument> {
  if (!texts.length) return doc;
  const { createLettering } = await import("./textOps");
  const objects = [...doc.objects];
  const threads = [...doc.threads];
  // last first, so the sewing positions stay valid; texts at one position
  // also last first (reversed before the stable sort), so they keep document order
  for (const t of [...texts].reverse().sort((a, b) => b.index - a.index)) {
    let thread = threads.find((x) => x.color.toLowerCase() === t.color.toLowerCase());
    if (!thread) {
      thread = { id: uid("t"), name: t.color, color: t.color, brand: "", code: "" };
      threads.push(thread);
    }
    // SVG sizes are the em; lettering sizes the capitals (about 0.7 em)
    let objs = await createLettering(t.text, [t.x, t.y], Math.max(3, t.size * 0.7), thread.id);
    if (!objs.length) continue;
    const box = unionBoxes(objs.map(objectBounds));
    if (box) {
      // the SVG text starts (or is centred / ends) at x, on the baseline at y
      const ax = t.anchor === "middle" ? box.x + box.w / 2 : t.anchor === "end" ? box.x + box.w : box.x;
      const m = translateMat(t.x - ax, t.y - (box.y + box.h));
      objs = objs.map((o) => transformObject(o, m));
    }
    objects.splice(Math.min(t.index, objects.length), 0, ...objs);
  }
  return { ...doc, objects, threads };
}
