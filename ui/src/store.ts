import { create } from "zustand";
import { syncClones } from "./lib/clones";
import { pruneGroups } from "./lib/layerRows";
import { translateMat, type Mat } from "./lib/geometry";
import { engine } from "./engine/client";
import { defaultStitch, restyledSatin, uid } from "./lib/geometry";
import { loadPrefs, savePrefs, type Prefs } from "./lib/prefs";
import { loadLayout, saveLayout, type Layout } from "./lib/layout";
import type { DensityMode } from "./lib/density";
import { freshCopies, mergeThreads, placeCopies, remapThreads } from "./lib/copies";
import { settleTexts } from "./lib/textSettle";
import { followGuides } from "./lib/satinSides";
import { followPins } from "./lib/pins";
import { repairLayers } from "./lib/fillLayers";
import { HISTORY_LIMIT } from "./lib/history";
import { loadJson, safeRemoveItem, safeSetItem, storedItem } from "./lib/storage";
import { applyTheme, parseTheme, type ThemePref } from "./lib/theme";
import { accountScope } from "./lib/accountScope";
import * as cloudSync from "./lib/cloudSync";
import { checkDoc, DOC_VERSION } from "./lib/docCheck";
import { assignNeedlesForSetup } from "./lib/needleBoard";
import { setupOfDesign } from "./lib/needleSetup";
import { INKSTITCH_DEFAULTS } from "./lib/machines";
import type {
  DensityField,
  DesignObject,
  Fabric,
  GradientKind,
  NodeRef,
  PlanData,
  StitchDocument,
  StitchParams,
  SubPath,
  Thread,
  Tool,
  ViewMode,
} from "./types";
import { mapObjects } from "./lib/docEdit";
import { applyPullComp, byHand } from "./lib/fabricPresets";
import { calibratedDefaults } from "./lib/calibration";
import { fitRecent, isRecentEmpty, MAX_RECENT, mergeRecent, RECENT_BUDGET, type RecentDesign } from "./lib/recent";

export type StitchPatch = { type?: StitchParams["type"] } & Record<string, unknown>;

/** The canvas view: px per mm and the screen position of the mm origin (lib/view.ts). */
export type { View } from "./lib/view";
import type { View } from "./lib/view";

export type DialogName =
  | "calibrate"
  | "screen"
  | "swatches"
  | "crossstitch"
  | "palette"
  | "knockdown"
  | "route"
  | "export"
  | "largeexport"
  | "digitize"
  | "fonts"
  | "needles"
  | "production"
  | "shortcuts"
  | "about"
  | "licenses"
  | "repeat"
  | "outline"
  | "effects"
  | "convert"
  | "settings"
  | "rebuild"
  | "files"
  | "history"
  | "dstworkshop"
  | "docs"
  | "updates"
  | "cloud"
  | "rename"
  | "appliquecut"
  | "specialty"
  | "photo"
  | "border"
  | "quilt"
  | "ith"
  | "smartedit"
  | "styles"
  | "mockup"
  | null;

export interface Toast {
  id: number;
  text: string;
  kind?: "info" | "error" | "success";
}

/** Settings of the drawing tools (persisted). */
export interface ToolOptions {
  pen: { stitch: "running" | "triple"; length: number; closed: "run" | "fill" };
  freehand: { smoothing: number; output: "running" | "triple" | "satin"; width: number; closed: "run" | "fill"; corners?: number; lines?: boolean };
  /** `twoSides`: new satins are drawn as two sides, each editable on its own. */
  satin: { width: number; twoSides?: boolean };
  /** Shape tool: which shape (rectangle, polygon, star, heart, arrow…), corner radius. */
  shape: { kind: import("./lib/shapeOps").ShapeKind; radius: number; sides: number; inner: number };
  /** Type of the gradients the gradient tool creates. */
  gradient: {
    kind: GradientKind;
    /** Colour gradients, or density gradients / colour blends. */
    mode?: "colour" | "density" | "blend";
    profile?: import("./types").RampProfile;
    dense?: number;
    sparse?: number;
  };
  /** Shape Builder: drag merges or deletes regions. */
  builder: { mode: "merge" | "delete" };
}
const TOOL_OPTS_KEY = "yes.toolOptions";
export const DEFAULT_TOOL_OPTIONS: ToolOptions = {
  pen: { stitch: "running", length: 2.5, closed: "run" },
  freehand: { smoothing: 0.5, output: "running", width: 3, closed: "run", corners: 65, lines: true },
  satin: { width: 3 },
  gradient: { kind: "linear", mode: "colour", profile: "linear", dense: 0.25, sparse: 2 },
  builder: { mode: "merge" },
  shape: { kind: "rect", radius: 0, sides: 6, inner: 0.5 },
};
function loadToolOptions(): ToolOptions {
  try {
    const raw = JSON.parse(storedItem(TOOL_OPTS_KEY) ?? "{}");
    const legacyWidth = parseFloat(storedItem("yes.satinWidth") ?? "");
    return {
      pen: { ...DEFAULT_TOOL_OPTIONS.pen, ...raw.pen },
      freehand: { ...DEFAULT_TOOL_OPTIONS.freehand, ...raw.freehand },
      satin: { ...DEFAULT_TOOL_OPTIONS.satin, ...(legacyWidth > 0 ? { width: legacyWidth } : {}), ...raw.satin },
      gradient: { ...DEFAULT_TOOL_OPTIONS.gradient, ...raw.gradient },
      builder: { ...DEFAULT_TOOL_OPTIONS.builder, ...raw.builder },
      shape: { ...DEFAULT_TOOL_OPTIONS.shape, ...raw.shape },
    };
  } catch {
    return DEFAULT_TOOL_OPTIONS;
  }
}

export interface State {
  doc: StitchDocument;
  /** The start screen is up: recent designs, new and open; the open designs stay in their tabs behind it. */
  home: boolean;
  /** Designs shown on the start screen, newest first (one list per account). */
  recent: RecentDesign[];
  /** The start-screen row this tab came from (undefined when it is only inferred, null when it has none). */
  recentId?: string | null;
  selection: string[];
  tool: Tool;
  viewMode: ViewMode;
  theme: ThemePref;
  view: View;
  plan: PlanData | null;
  planning: boolean;
  planError: string | null;
  past: StitchDocument[];
  future: StitchDocument[];
  /** A version dropped off the oldest end of the past: the design as it opened is gone. */
  historyTrimmed: boolean;
  saved: boolean;
  filePath: string | null;
  /** This design's last edit has reached Yes Cloud (lib/cloudSync wrote it). */
  cloudSaved: boolean;
  /** The open designs in tab order: each keeps its own undo history and file. */
  tabs: string[];
  /** The tab shown on the canvas. */
  activeTab: string;
  showJumps: boolean;
  /** Every object's start and end pins, numbered in sewing order. */
  showPins: boolean;
  /** The finished piece: the jump threads you snip by hand and the basting left out. */
  finished: boolean;
  showGrid: boolean;
  /** Grid spacing (mm; 0 = automatic). */
  gridStep: number;
  showUnderlay: boolean;
  /** Show on the canvas what hidden-stitch removal takes out. */
  showHidden: boolean;
  /** The objects cut by it, as they are stitched (for that view; see lib/hiddenStitching). */
  hiddenShapes: { index: number; paths: SubPath[] }[] | null;
  /** The stitch-out player: position (null = closed), speed (stitches/s, 0 = auto), whether the view follows the needle. */
  anim: { playing: boolean; index: number | null; speed: number; follow: boolean };
  dialog: DialogName;
  toasts: Toast[];
  activeThread: string | null;
  /** The tab of the layers panel. */
  outlineTab: "layers" | "issues";
  /** Object groups folded in the Layers tab (UI state: remembered, not undone). */
  foldedGroups: string[];
  /** The Layers tab shows a second line per object: stitches, locks, what follows it, stop. */
  layerDetails: boolean;
  /** The properties panel: the selection, or the design (follows the selection). */
  inspectorTab: "selection" | "design";
  /** Panel sizes and placement. */
  layout: Layout;
  /** Phone shell: issue markers are drawn while the Issues sheet tab is open (the desktop uses layout.showOutline). */
  mobileIssues: boolean;
  showDensity: boolean;
  /** What the density map shows (lib/density.ts). */
  densityMode: DensityMode;
  /** The density model of the current plan, while the map is on. */
  density: DensityField | null;
  /** Lettering group whose text is being typed on the canvas. */
  editingText: string | null;
  fabricColor: string;
  /** Fabric texture on the canvas: the design's fabric, another weave, or none. */
  fabricTexture: "auto" | Fabric | "none";
  /** The fabric also in the vector and stitch views. */
  fabricAll: boolean;
  /** Draw the weave coarse enough to see when zoomed out (else true size). */
  fabricWeave: boolean;
  toolOptions: ToolOptions;
  /** Snap to other objects and the hoop while moving and scaling. */
  smartGuides: boolean;
  /** Hint shown in the tool options bar while drawing. */
  drawHint: string | null;
  /** Selected mesh nodes / freeform points of the selected gradient. */
  gradNodes: number[];
  /** Selected path nodes (node tool). */
  nodeSel: NodeRef[];
  /** Reference picture being adjusted on the canvas. */
  refEdit: string | null;
  /** How stitches are coloured on screen: thread colours, one hue per colour block, or monochrome. */
  stitchColors: "thread" | "sequence" | "mono";
  /** Dim every colour but the active thread. */
  colorFocus: boolean;
  /** User preferences (look, hints, nudging, autosave). */
  prefs: Prefs;
  /** Section the settings dialog opens at. */
  settingsTab: string;
  /** A pen or satin path is being drawn (for the shortcut hints). */
  drafting: boolean;
  /**
   * Objects being moved, scaled, rotated or skewed by a drag: the matrix from
   * where they were when the drag began. The plan is not recomputed meanwhile
   * — the renderer moves the stitches it has — and is once the drag ends.
   */
  live: { ids: string[]; m: Mat } | null;

  // actions
  setDoc: (doc: StitchDocument, opts?: { history?: boolean; keepSelection?: boolean }) => void;
  /** Open a design in a new tab; the shown one stays as it is (with its history). */
  /** `recentId` names the row it owns; null starts a design with a row of its own (no same-name merge). */
  newTab: (doc?: StitchDocument, filePath?: string | null, dirty?: boolean, recentId?: string | null) => void;
  switchTab: (id: string) => void;
  closeTab: (id: string) => void;
  /** Rename a tab, and the design it shows. */
  /** Rename a tab; `oldName` lets a title-bar edit update its start-screen row on blur. */
  renameTab: (id: string, name: string, oldName?: string) => void;
  /** Reopen the designs an earlier session had (the autosave), in fresh tabs. */
  restoreTabs: (docs: TabSave[], active: string | null) => void;
  /** A save finished for a tab: its file path, its start-screen row, and no changes left to save. */
  markTabSaved: (id: string, doc: StitchDocument, filePath: string, recentId: string | null) => void;
  checkpoint: () => void;
  /** A drag that changed nothing: take back its checkpoint (the redo steps and saved state come back). */
  dropCheckpoint: () => void;
  liveUpdate: (fn: (d: StitchDocument) => StitchDocument) => void;
  /** A drag transform: the document and the live matrix together; `null` ends it. */
  liveTransform: (live: { ids: string[]; m: Mat } | null, fn?: (d: StitchDocument) => StitchDocument) => void;
  commit: (fn: (d: StitchDocument) => StitchDocument) => void;
  undo: () => void;
  redo: () => void;
  /** Show the version at `to` in the kept history: the past, the design, then the undone versions. */
  jumpHistory: (to: number) => void;
  select: (ids: string[]) => void;
  setTool: (t: Tool) => void;
  setViewMode: (m: ViewMode) => void;
  setTheme: (t: ThemePref) => void;
  setView: (v: Partial<View>) => void;
  /** Changes one object or several (`id` a list): `patch` the same for all, or worked out for each. */
  updateObject: (id: string | string[], patch: Partial<DesignObject> | ((o: DesignObject) => Partial<DesignObject>)) => void;
  /** A stitch change by hand for one object or several (all of the same stitch type, edited together): fabric presets leave the values it sets as they are. */
  updateStitch: (id: string | string[], patch: StitchPatch, live?: boolean) => void;
  addObjects: (objs: DesignObject[], threads?: Thread[], groupParents?: Record<string, string>, groupNames?: Record<string, string>) => void;
  deleteSelection: () => void;
  duplicateSelection: () => void;
  moveInOrder: (id: string, delta: number) => void;
  reorder: (id: string, toIndex: number) => void;
  ensureThread: (color: string, name?: string) => string;
  setFabric: (f: Fabric) => void;
  toast: (text: string, kind?: Toast["kind"]) => void;
  setDialog: (d: DialogName) => void;
  /** Show the start screen without closing any design. */
  showStart: () => void;
  set: (p: Partial<State>) => void;
  setToolOptions: <K extends keyof ToolOptions>(tool: K, patch: Partial<ToolOptions[K]>) => void;
  setPrefs: (patch: Partial<Prefs>) => void;
  setLayout: (patch: Partial<Layout>, save?: boolean) => void;
  openSettings: (tab?: string) => void;
}

/**
 * A changed document made whole: clones follow their originals, a lettering
 * moved apart letter by letter becomes plain shapes, and satin orientation
 * lines stay on their columns (the old document marks where they were drawn).
 */
function settled(next: StitchDocument, prev: StitchDocument): StitchDocument {
  followGuides(prev);
  return followPins(followGuides(settleTexts(syncClones(next, prev), prev)), prev);
}

const THEME_KEY = "yes.theme.v2";
const loadTheme = (): ThemePref => parseTheme(storedItem(THEME_KEY));
/** The last checkpoint, so a drag that changed nothing can take it back. */
let pendingCheckpoint: { doc: StitchDocument; future: StitchDocument[]; saved: boolean; historyTrimmed: boolean } | null = null;

/** The past with a version added, keeping only the last HISTORY_LIMIT versions. */
const pushPast = (past: StitchDocument[], doc: StitchDocument) => [...past, doc].slice(-HISTORY_LIMIT);
/** Whether adding a version now drops the oldest one. */
const trims = (past: StitchDocument[]) => past.length >= HISTORY_LIMIT;

/** The past with this version added, and the flag saying the oldest was dropped. */
const nextPast = (s: Pick<State, "past" | "historyTrimmed">, doc: StitchDocument) => ({
  past: pushPast(s.past, doc),
  historyTrimmed: s.historyTrimmed || trims(s.past),
});
/** View toggles remembered between sessions. */
const VIEW_KEY = "yes.view";
const VIEW_FIELDS = [
  "showGrid",
  "showJumps",
  "showPins",
  "finished",
  "showUnderlay",
  "showHidden",
  "smartGuides",
  "stitchColors",
  "fabricColor",
  "fabricTexture",
  "fabricAll",
  "fabricWeave",
  "densityMode",
  "foldedGroups",
  "layerDetails",
] as const;
const savedView: Partial<Pick<State, (typeof VIEW_FIELDS)[number]>> = loadJson(VIEW_KEY, {});
const DOC_KEY = "yes.autosave";
const DIRTY_KEY = "yes.autosave.dirty";
const RECENT_KEY = "yes.recentDesigns";
// The recovery copy belongs to the signed-in account, so two people sharing a
// browser do not open each other's tabs. Set before loadAutosave/flushAutosave.
let autosaveOwner = "";
export function setAutosaveOwner(id: string | null): void {
  const clean = id ? accountScope(id) : "";
  autosaveOwner = clean ? `.${clean}` : "";
  // the start screen's recents belong to the account too
  useStore.setState({ recent: loadRecent() });
}
const docKey = () => `${DOC_KEY}${autosaveOwner}`;
const dirtyKey = () => `${DIRTY_KEY}${autosaveOwner}`;
const recentKey = () => `${RECENT_KEY}${autosaveOwner}`;
// when this device last wrote the recovery copy: an older copy in Yes Cloud must not replace it
const EDITED_KEY = "yes.autosave.edited.";
const editedKey = () => `${EDITED_KEY}${autosaveOwner}`;
/** When this device last wrote the signed-in account's recovery copy (0: never). */
export function autosaveEditedAt(): number {
  const at = Number(storedItem(editedKey()));
  return Number.isFinite(at) && at > 0 ? at : 0;
}
/** The stitch-out player's speed and follow setting, remembered between sessions. */
const PLAYER_KEY = "yes.player";
function playerPrefs(): { speed: number; follow: boolean } {
  try {
    const p = JSON.parse(storedItem(PLAYER_KEY) ?? "{}");
    return { speed: typeof p.speed === "number" && p.speed >= 0 ? p.speed : 0, follow: p.follow === true };
  } catch {
    return { speed: 0, follow: false };
  }
}

// ---- tabs ---------------------------------------------------------------
// A tab keeps the design it shows with its own undo history, so switching
// back puts the editor exactly where it was. The tab on screen lives in the
// store (doc, past, future, …) — the others wait here.

interface TabMemory {
  doc: StitchDocument;
  past: StitchDocument[];
  future: StitchDocument[];
  historyTrimmed: boolean;
  saved: boolean;
  filePath: string | null;
  recentId?: string | null;
  selection: string[];
  activeThread: string | null;
  view: View;
}

/** A tab as the autosave keeps it. */
export interface TabSave {
  id: string;
  doc: StitchDocument;
  dirty: boolean;
  /** The file it is saved to, when it has one. */
  filePath?: string | null;
  /** The start-screen row it owns, when it has one. */
  recentId?: string | null;
}

const tabMemory = new Map<string, TabMemory>();
let tabSeq = 0;
const nextTabId = () => `tab-${++tabSeq}`;
/** The tab of a fresh launch (its design is blank, or the autosave). */
const FIRST_TAB = nextTabId();

const tabSnapshot = (s: State): TabMemory => ({
  doc: s.doc,
  past: s.past,
  future: s.future,
  historyTrimmed: s.historyTrimmed,
  saved: s.saved,
  filePath: s.filePath,
  recentId: s.recentId,
  selection: s.selection,
  activeThread: s.activeThread,
  view: s.view,
});

/** The plan of each document the editor planned (side views and tab switches reuse it instead of planning again). */
export const planOf = new WeakMap<StitchDocument, PlanData>();

/**
 * What a tab puts back in the store: its design, history and place on the
 * canvas, with the stitches worked out again (the plan goes first, so nothing
 * shows the stitches of the design that was there before) and the stitch-out
 * player at the start.
 */
const shownTab = (m: TabMemory, anim: State["anim"]) => {
  const doc = withAssignedNeedles(m.doc);
  return {
    doc,
    past: m.past,
    future: m.future,
    historyTrimmed: m.historyTrimmed,
    saved: m.saved,
    filePath: m.filePath,
    recentId: m.recentId,
    selection: m.selection,
    activeThread: m.activeThread,
    view: m.view,
    plan: planOf.get(doc) ?? null,
    planning: false,
    planError: null,
    anim: { ...anim, playing: false, index: null },
    nodeSel: [],
    gradNodes: [],
    live: null,
    hiddenShapes: null,
    density: null,
    editingText: null,
    refEdit: null,
  };
};

/** Whether a tab has changes not in a file (the shown one from the store, the others from their memory). */
const itemSaved = (s: State, id: string): boolean => (id === s.activeTab ? s.saved : (tabMemory.get(id)?.saved ?? true));

/** The tabs holding a design with changes not in a file (asked about before the window closes). */
export function tabsWithChanges(s: State): string[] {
  return s.tabs.filter((id) => {
    const m = id === s.activeTab ? tabSnapshot(s) : tabMemory.get(id);
    return !!m && !m.saved && m.doc.objects.length > 0;
  });
}

/** Every open tab as the autosave keeps it: the shown one, then the ones waiting in their memory. */
function tabsToSave(s: State): TabSave[] {
  const tabs: TabSave[] = [];
  for (const id of s.tabs) {
    const m = id === s.activeTab ? tabSnapshot(s) : tabMemory.get(id);
    if (m) tabs.push({ id, doc: m.doc, dirty: !m.saved, filePath: m.filePath, recentId: m.recentId });
  }
  return tabs;
}

/** Put every colour in a design on a needle of its machine, so no part starts off the board. */
function withAssignedNeedles(doc: StitchDocument): StitchDocument {
  const threads = assignNeedlesForSetup(doc, setupOfDesign(doc.machine.profile), true);
  return threads === doc.threads ? doc : { ...doc, threads };
}

export const emptyDoc = (): StitchDocument => ({
  // 2: embroidery-font lettering spacing at the font's own size (see `TextSpec.legacySpacing`)
  version: DOC_VERSION,
  name: "Untitled",
  threads: [],
  objects: [],
  hoop: { name: "100 × 100 mm", width: 100, height: 100 },
  fabric: "cotton",
  // Ink/Stitch's machine defaults
  machine: { ...INKSTITCH_DEFAULTS },
});

/** The thread new objects get: the one last picked, if the design still has it. */
export const activeThreadOf = (s: { activeThread: string | null; doc: StitchDocument }): string | null =>
  s.activeThread && s.doc.threads.some((t) => t.id === s.activeThread) ? s.activeThread : null;

export const useStore = create<State>((set, get) => ({
  doc: emptyDoc(),
  // a launch lands on the start screen; the autosave's designs are open behind it
  home: true,
  recent: loadRecent(),
  selection: [],
  tool: "select",
  viewMode: "vector",
  theme: loadTheme(),
  view: { scale: 5, ox: 100, oy: 60 },
  plan: null,
  planning: false,
  planError: null,
  past: [],
  future: [],
  historyTrimmed: false,
  saved: true,
  filePath: null,
  recentId: null,
  cloudSaved: true,
  tabs: [FIRST_TAB],
  activeTab: FIRST_TAB,
  showJumps: false,
  showPins: false,
  finished: false,
  showGrid: true,
  gridStep: 0,
  showUnderlay: true,
  showHidden: false,
  hiddenShapes: null,
  anim: { playing: false, index: null, ...playerPrefs() },
  dialog: null,
  toasts: [],
  activeThread: null,
  outlineTab: "layers",
  foldedGroups: [],
  layerDetails: false,
  inspectorTab: "design",
  layout: loadLayout(),
  mobileIssues: false,
  showDensity: false,
  densityMode: "coverage",
  density: null,
  editingText: null,
  toolOptions: loadToolOptions(),
  smartGuides: true,
  drawHint: null,
  gradNodes: [],
  nodeSel: [],
  refEdit: null,
  stitchColors: "thread",
  colorFocus: false,
  fabricColor: "#f4f1ea",
  fabricTexture: "auto",
  fabricAll: true,
  fabricWeave: true,
  prefs: loadPrefs(),
  settingsTab: "canvas",
  drafting: false,
  live: null,
  ...savedView,

  setDoc: (doc0, opts) => {
    const s = get();
    const doc = withAssignedNeedles(followGuides(settleTexts(syncClones(doc0))));
    pendingCheckpoint = null;
    const added = opts?.history === false ? null : nextPast(s, s.doc);
    set({
      nodeSel: opts?.keepSelection ? s.nodeSel.filter((n) => doc.objects.find((o) => o.id === n.id)?.paths[n.sp]?.nodes[n.ni]) : [],
      doc,
      past: added?.past ?? s.past,
      historyTrimmed: added?.historyTrimmed ?? s.historyTrimmed,
      future: opts?.history === false ? s.future : [],
      selection: opts?.keepSelection ? s.selection.filter((id) => doc.objects.some((o) => o.id === id)) : [],
      saved: false,
    });
  },
  newTab: (doc0, filePath = null, dirty = false, recentIdArg) => {
    const s = get();
    // a new design gets a name no other tab has
    let doc = doc0 ?? emptyDoc();
    if (!doc0) {
      const taken = new Set(s.tabs.map((id) => (id === s.activeTab ? s.doc.name : (tabMemory.get(id)?.doc.name ?? ""))));
      for (let n = 2; taken.has(doc.name); n++) doc = { ...doc, name: `Untitled ${n}` };
    }
    doc = withAssignedNeedles(followGuides(settleTexts(syncClones(doc))));
    // the tab on screen keeps its place in the tab strip (a closed one is not kept)
    if (s.tabs.includes(s.activeTab)) tabMemory.set(s.activeTab, tabSnapshot(s));
    const id = nextTabId();
    const opened: TabMemory = {
      doc,
      past: [],
      future: [],
      historyTrimmed: false,
      saved: !dirty,
      filePath,
      recentId: recentIdArg,
      selection: [],
      activeThread: null,
      // a design opened over the shown one starts at the same place on the canvas
      view: s.view,
    };
    // the tab owns this row from now on: its name and path can change without
    // another design of the same name taking its place
    opened.recentId = rememberRecent(opened.doc, opened.filePath, !opened.saved, Date.now(), false, recentIdArg);
    tabMemory.set(id, opened);
    pendingCheckpoint = null;
    set({ home: false, tabs: [...s.tabs, id], activeTab: id, ...shownTab(opened, s.anim) });
  },
  switchTab: (id) => {
    const s = get();
    if (!s.tabs.includes(id)) return;
    // the start screen can show the design that is already the tab on screen
    if (id === s.activeTab) {
      if (s.home) set({ home: false });
      return;
    }
    const m = tabMemory.get(id);
    if (!m) return;
    tabMemory.set(s.activeTab, tabSnapshot(s));
    pendingCheckpoint = null;
    set({ home: false, activeTab: id, ...shownTab(m, s.anim) });
  },
  closeTab: (id) => {
    const s = get();
    if (!s.tabs.includes(id)) return;
    // a design with changes not in a file is asked about before its tab closes
    const closing = id === s.activeTab ? tabSnapshot(s) : tabMemory.get(id);
    if (closing && !closing.saved && closing.doc.objects.length && !confirm(`Close "${closing.doc.name}"? Its changes aren't in a file.`)) return;
    // closing a design keeps it on the start screen, in its own row
    if (closing) rememberRecent(closing.doc, closing.filePath, !closing.saved, Date.now(), false, closing.recentId);
    tabMemory.delete(id);
    const tabs = s.tabs.filter((t) => t !== id);
    if (id !== s.activeTab) {
      set({ tabs });
      // the open tabs are part of the recovery copy, and the document didn't change
      flushAutosave();
      return;
    }
    // the shown tab closes into a fresh design, or its neighbour shows
    if (!tabs.length) {
      set({ tabs });
      get().newTab();
      set({ home: true });
      return;
    }
    const next = tabs[Math.min(s.tabs.indexOf(id), tabs.length - 1)];
    const m = tabMemory.get(next);
    if (!m) return;
    pendingCheckpoint = null;
    set({ tabs, activeTab: next, ...shownTab(m, s.anim) });
  },
  renameTab: (id, name, oldName) => {
    const s = get();
    if (!s.tabs.includes(id)) return;
    const trimmed = name.trim() || "Untitled";
    // the name is saved into the file, so a renamed design has changes to save
    // (a name that didn't change is not one)
    if (id === s.activeTab) {
      if (s.doc.name === trimmed) {
        if (oldName && oldName !== trimmed) renameRecent(oldName, trimmed, s.filePath, s.recentId);
        return;
      }
      set({ doc: { ...s.doc, name: trimmed }, saved: false });
      renameRecent(s.doc.name, trimmed, s.filePath, s.recentId);
      return;
    }
    const m = tabMemory.get(id);
    if (!m) return;
    if (m.doc.name === trimmed) {
      if (oldName && oldName !== trimmed) renameRecent(oldName, trimmed, m.filePath, m.recentId);
      return;
    }
    tabMemory.set(id, { ...m, doc: { ...m.doc, name: trimmed }, saved: false });
    set({ tabs: [...s.tabs] });
    renameRecent(m.doc.name, trimmed, m.filePath, m.recentId);
  },
  restoreTabs: (docs, active) => {
    // nothing kept: one fresh design, as on a first launch
    if (!docs.length) {
      set({ tabs: [] });
      get().newTab();
      return;
    }
    tabMemory.clear();
    const tabs = docs.map(() => nextTabId());
    const at = Math.min(
      Math.max(
        0,
        docs.findIndex((d) => d.id === active),
      ),
      tabs.length - 1,
    );
    docs.forEach((d, n) =>
      tabMemory.set(tabs[n], {
        doc: withAssignedNeedles(d.doc),
        past: [],
        future: [],
        historyTrimmed: false,
        saved: !d.dirty,
        filePath: d.filePath ?? null,
        recentId: d.recentId,
        selection: [],
        activeThread: null,
        view: get().view,
      }),
    );
    const m = tabMemory.get(tabs[at]);
    if (!m) return;
    pendingCheckpoint = null;
    set({ tabs, activeTab: tabs[at], ...shownTab(m, get().anim) });
  },
  markTabSaved: (id, doc, filePath, recentId) => {
    const s = get();
    if (id === s.activeTab) {
      // a design edited while the file was written keeps its changes unsaved
      set({ saved: s.doc === doc, filePath, ...(recentId ? { recentId } : {}) });
      return;
    }
    const m = tabMemory.get(id);
    if (!m) return;
    tabMemory.set(id, { ...m, saved: m.doc === doc, filePath, recentId: recentId ?? m.recentId });
    // the recovery copy follows; the design on screen does not change
    flushAutosave();
  },
  checkpoint: () => {
    const s = get();
    pendingCheckpoint = { doc: s.doc, future: s.future, saved: s.saved, historyTrimmed: s.historyTrimmed };
    set({ ...nextPast(s, s.doc), future: [], saved: false });
  },
  dropCheckpoint: () => {
    const s = get();
    const cp = pendingCheckpoint;
    pendingCheckpoint = null;
    if (cp && s.doc === cp.doc && s.past[s.past.length - 1] === cp.doc)
      set({ past: s.past.slice(0, -1), future: cp.future, saved: cp.saved, historyTrimmed: cp.historyTrimmed });
  },
  // clones follow their originals; a lettering moved apart letter by letter becomes plain shapes
  liveUpdate: (fn) => set({ doc: withAssignedNeedles(settled(fn(get().doc), get().doc)), saved: false }),
  liveTransform: (live, fn) => set(fn ? { live, doc: withAssignedNeedles(settled(fn(get().doc), get().doc)), saved: false } : { live }),
  commit: (fn) => {
    const s = get();
    pendingCheckpoint = null;
    const doc = withAssignedNeedles(settled(fn(s.doc), s.doc));
    // ids of objects the change removed leave the selection
    let selection = s.selection;
    if (selection.length && doc.objects !== s.doc.objects) {
      const ids = new Set(doc.objects.map((o) => o.id));
      if (!selection.every((id) => ids.has(id))) selection = selection.filter((id) => ids.has(id));
    }
    set({
      ...nextPast(s, s.doc),
      future: [],
      doc,
      saved: false,
      live: null,
      ...(selection !== s.selection ? { selection } : {}),
    });
  },
  undo: () => {
    const s = get();
    const prev = s.past[s.past.length - 1];
    if (!prev) return;
    pendingCheckpoint = null;
    set({
      doc: withAssignedNeedles(prev),
      past: s.past.slice(0, -1),
      future: [s.doc, ...s.future],
      selection: s.selection.filter((id) => prev.objects.some((o) => o.id === id)),
      // point indices may name other points now
      nodeSel: [],
      gradNodes: [],
      saved: false,
    });
  },
  redo: () => {
    const s = get();
    const next = s.future[0];
    if (!next) return;
    pendingCheckpoint = null;
    set({
      doc: withAssignedNeedles(next),
      past: [...s.past, s.doc],
      future: s.future.slice(1),
      selection: s.selection.filter((id) => next.objects.some((o) => o.id === id)),
      nodeSel: [],
      gradNodes: [],
      saved: false,
    });
  },
  jumpHistory: (to) => {
    const s = get();
    // every kept version once: the past, the design, then the undone ones
    const all = [...s.past, s.doc, ...s.future];
    const at = Math.max(0, Math.min(all.length - 1, Math.round(to)));
    if (at === s.past.length) return;
    const doc = withAssignedNeedles(all[at]);
    pendingCheckpoint = null;
    set({
      doc,
      past: all.slice(0, at),
      future: all.slice(at + 1),
      selection: s.selection.filter((id) => doc.objects.some((o) => o.id === id)),
      // point indices may name other points now
      nodeSel: [],
      gradNodes: [],
      saved: false,
    });
  },
  select: (ids) => set({ selection: ids, gradNodes: [], nodeSel: get().nodeSel.filter((n) => ids.includes(n.id)) }),
  setTool: (tool) => set({ tool, nodeSel: [], refEdit: null }),
  setViewMode: (viewMode) => set({ viewMode }),
  setTheme: (theme) => {
    safeSetItem(THEME_KEY, theme);
    set({ theme });
    applyTheme(theme);
  },
  setView: (v) => set({ view: { ...get().view, ...v } }),
  updateObject: (id, patch) => get().commit((d) => mapObjects(d, id, (o) => ({ ...o, ...(typeof patch === "function" ? patch(o) : patch) }))),
  updateStitch: (id, patch, live) => {
    const ids = new Set(typeof id === "string" ? [id] : id);
    const fn = (d: StitchDocument) => ({
      ...d,
      objects: d.objects.map((o) => {
        if (!ids.has(o.id)) return o;
        if ("type" in patch && patch.type && patch.type !== o.stitch.type)
          return { ...o, stitch: restyledSatin(o, defaultStitch(patch.type as StitchParams["type"], o.stitch)) };
        // an edit by hand: a fabric preset leaves these values as they are
        return byHand({ ...o, stitch: { ...o.stitch, ...patch } as StitchParams }, Object.keys(patch));
      }),
    });
    if (live) get().liveUpdate(fn);
    else get().commit(fn);
  },
  addObjects: (objs, threads, groupParents, groupNames) =>
    get().commit((d) => {
      // threads from elsewhere (clipboard, another design): the same colour is reused,
      // an id that is another colour here gets a new one
      const { add, map } = mergeThreads(d.threads, threads ?? []);
      const placed = map.size ? objs.map((o) => remapThreads(o, (id) => map.get(id) ?? id)) : objs;
      const parents = groupParents && Object.keys(groupParents).length ? { ...d.groupParents, ...groupParents } : d.groupParents;
      const names = groupNames && Object.keys(groupNames).length ? { ...d.groupNames, ...groupNames } : d.groupNames;
      // groups a paste holds only one thing of dissolve (one object copied out of a group);
      // a gradient or tartan copied only in part is renumbered (one layer: a plain fill)
      return withAssignedNeedles(
        pruneGroups(
          repairLayers({
            ...d,
            threads: [...d.threads, ...add],
            objects: [...d.objects, ...placed],
            ...(parents ? { groupParents: parents } : {}),
            ...(names ? { groupNames: names } : {}),
          }),
        ),
      );
    }),
  deleteSelection: () => {
    const sel = new Set(get().selection);
    if (!sel.size) return;
    // a gradient or tartan that lost colour layers is renumbered (one layer left: a plain fill)
    get().commit((d) => pruneGroups(repairLayers({ ...d, objects: d.objects.filter((o) => !sel.has(o.id) || o.locked) })));
    set({ selection: [] });
  },
  duplicateSelection: () => {
    const sel = new Set(get().selection);
    if (!sel.size) return;
    const doc = get().doc;
    // copies of their own: new groups, letterings, gradients and blends, 5 mm on
    const fresh = freshCopies(
      doc,
      doc.objects.filter((o) => sel.has(o.id)),
      { inPlace: true },
    );
    const copies = placeCopies(fresh.objects, translateMat(5, 5)).map((c) => ({ ...c, name: `${c.name} copy` }));
    get().addObjects(copies, undefined, fresh.parents, fresh.names);
    set({ selection: copies.map((c) => c.id) });
  },
  moveInOrder: (id, delta) =>
    get().commit((d) => {
      const i = d.objects.findIndex((o) => o.id === id);
      const j = Math.max(0, Math.min(d.objects.length - 1, i + delta));
      if (i < 0 || i === j) return d;
      const objs = d.objects.slice();
      const [o] = objs.splice(i, 1);
      objs.splice(j, 0, o);
      return { ...d, objects: objs };
    }),
  reorder: (id, toIndex) =>
    get().commit((d) => {
      const i = d.objects.findIndex((o) => o.id === id);
      if (i < 0) return d;
      const objs = d.objects.slice();
      const [o] = objs.splice(i, 1);
      objs.splice(Math.max(0, Math.min(objs.length, toIndex)), 0, o);
      return { ...d, objects: objs };
    }),
  ensureThread: (color, name) => {
    const d = get().doc;
    const hit = d.threads.find((t) => t.color.toLowerCase() === color.toLowerCase());
    if (hit) return hit.id;
    const id = uid("t");
    const t: Thread = { id, name: name ?? color.toUpperCase(), color, brand: "", code: "" };
    set({ doc: { ...d, threads: [...d.threads, t] } });
    return id;
  },
  setFabric: (fabric) =>
    get().commit((d) => {
      if (fabric === d.fabric) return d;
      // the design's own pull compensation is an override: it stays until reset
      return applyPullComp({ ...d, fabric }, calibratedDefaults(fabric));
    }),
  toast: (text, kind = "info") => {
    const id = Date.now() + Math.random();
    set({ toasts: [...get().toasts, { id, text, kind }] });
    setTimeout(() => set({ toasts: get().toasts.filter((t) => t.id !== id) }), kind === "error" ? 6000 : 3500);
  },
  setDialog: (dialog) => set({ dialog }),
  showStart: () => set({ home: true, dialog: null }),
  set: (p) => set(p),
  setLayout: (patch, save = true) => {
    const layout = { ...get().layout, ...patch };
    if (save) saveLayout(layout);
    set({ layout });
  },
  setPrefs: (patch) => {
    const prefs = { ...get().prefs, ...patch };
    savePrefs(prefs);
    set({ prefs });
  },
  openSettings: (tab) => set({ dialog: "settings", ...(tab ? { settingsTab: tab } : {}) }),
  setToolOptions: (tool, patch) => {
    const toolOptions = { ...get().toolOptions, [tool]: { ...get().toolOptions[tool], ...patch } };
    safeSetItem(TOOL_OPTS_KEY, JSON.stringify(toolOptions));
    set({ toolOptions });
  },
}));

/**
 * Read the saved settings again and put them into the open editor. Called after
 * settings came from the server (on unlock, and when another device changed
 * them): preferences, appearance, layout, view toggles, tool options and the
 * stitch-out player's settings follow the stored copy.
 */
export function reloadSettings(): void {
  const s = useStore.getState();
  const savedView = loadJson<Partial<Pick<State, (typeof VIEW_FIELDS)[number]>>>(VIEW_KEY, {});
  const next: Partial<State> = {
    theme: loadTheme(),
    prefs: loadPrefs(),
    layout: loadLayout(),
    toolOptions: loadToolOptions(),
    anim: { ...s.anim, ...playerPrefs() },
  };
  for (const k of VIEW_FIELDS) {
    if (k in savedView) (next as Record<string, unknown>)[k] = savedView[k];
  }
  useStore.setState(next);
  applyTheme(useStore.getState().theme);
}

// Re-plan whenever the document changes (latest wins inside the client). A task
// rather than an animation frame: a background tab throttles or stops rAF,
// which left a restored design showing "No stitches" and Export disabled until
// it was focused again.
let planFrame: ReturnType<typeof setTimeout> | 0 = 0;
let lastPlanned: StitchDocument | null = null;
/** Same document for the engine (reference pictures are not stitched). */
const sameForEngine = (a: StitchDocument | null, b: StitchDocument) =>
  !!a && (Object.keys(b) as (keyof StitchDocument)[]).every((k) => k === "references" || a[k] === b[k]) && Object.keys(a).length === Object.keys(b).length;
function schedulePlan() {
  if (planFrame) return;
  planFrame = setTimeout(() => {
    planFrame = 0;
    const doc = useStore.getState().doc;
    useStore.setState({ planning: true });
    engine
      .plan(doc)
      .then((plan) => {
        planOf.set(doc, plan);
        // another tab may have been shown while this design planned: its stitches aren't for that one
        if (useStore.getState().doc !== doc) return;
        useStore.setState({ plan, planning: false, planError: null });
      })
      .catch((e: Error) => {
        if (e.message !== "superseded" && useStore.getState().doc === doc) useStore.setState({ planning: false, planError: e.message });
      });
  }, 0);
}
useStore.subscribe((s) => {
  // a drag moves the stitches it has; the plan follows when it ends
  if (s.live) return;
  if (s.doc === lastPlanned) {
    // a tab switch can clear the plan while the design object stays the same
    if (!s.plan && !s.planning && s.doc.objects.length) schedulePlan();
    return;
  }
  const skip = sameForEngine(lastPlanned, s.doc);
  lastPlanned = s.doc;
  if (skip) return;
  schedulePlan();
});

// The density model follows the plan while the map is on (one request at a
// time, the latest plan next).
let densityBusy = false;
let densityFor: PlanData | null = null;
function requestDensity() {
  const s = useStore.getState();
  if (densityBusy || !s.showDensity || !s.plan || s.plan === densityFor) return;
  densityBusy = true;
  densityFor = s.plan;
  engine
    .densityField(s.doc)
    .then((density) => useStore.setState({ density }))
    // a failure waits for the next plan (retrying the same one would loop)
    .catch(() => {})
    .finally(() => {
      densityBusy = false;
      requestDensity();
    });
}
useStore.subscribe((s, p) => {
  if (s.showDensity && (s.plan !== p.plan || !p.showDensity)) requestDensity();
});

// Autosave to local storage (desktop users also get real files via Save).
let saveTimer: ReturnType<typeof setTimeout> | null = null;
useStore.subscribe((s, prev) => {
  if (s.anim.speed !== prev.anim.speed || s.anim.follow !== prev.anim.follow)
    safeSetItem(PLAYER_KEY, JSON.stringify({ speed: s.anim.speed, follow: s.anim.follow }));
  if (VIEW_FIELDS.some((k) => s[k] !== prev[k])) safeSetItem(VIEW_KEY, JSON.stringify(Object.fromEntries(VIEW_FIELDS.map((k) => [k, s[k]]))));
  if (!s.prefs.autosave) return;
  // whether a design in the autosave has changes not in a file (asked about before it's replaced)
  if ((s.saved !== prev.saved || s.activeTab !== prev.activeTab) && !autosaveDiscarded && autosaveOwner)
    safeSetItem(dirtyKey(), s.tabs.every((id) => itemSaved(s, id)) ? "0" : "1");
  if (s.doc === prev.doc) return;
  useStore.setState({ cloudSaved: false });
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    flushAutosave();
    // the account's copy in Yes Cloud follows, so another device opens the latest (lib/cloudSync)
    cloudSync.cloudAutosaveChanged();
  }, 600);
});

// Back in the window after a while: while no edit was made here, the design is
// picked up again, so an edit made on the other device shows up now rather
// than at the next launch. A design being edited here is never replaced.
let backAt = 0;
window.addEventListener("focus", () => {
  if (Date.now() - backAt < 60_000) return;
  backAt = Date.now();
  const s = useStore.getState();
  // the design here has reached the server, so this device has nothing newer to keep
  if (s.cloudSaved && !s.home && !s.live && !s.editingText && !s.drafting && autosaveOwner) cloudSync.cloudAutosavePickUp();
});

let autosaveWarned = false;
let autosaveTrimmed = false;
let cloudWarned = false;
/** Write the autosave now (also when the window closes). */
/**
 * Write the autosave now (also when the window closes). True when the whole
 * design is in it (false: autosave is off, or the pictures or all of it
 * didn't fit).
 */
export function flushAutosave(): boolean {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
  const s = useStore.getState();
  // No owner: the sign-in screen, where there is no account's copy to keep.
  if (!s.prefs.autosave || autosaveDiscarded || !autosaveOwner) return false;
  safeSetItem(dirtyKey(), s.tabs.every((id) => itemSaved(s, id)) ? "0" : "1");
  const tabs = tabsToSave(s);
  if (safeSetItem(docKey(), JSON.stringify({ active: s.activeTab, tabs }))) {
    safeSetItem(editedKey(), String(Date.now()));
    autosaveTrimmed = false;
    return true;
  }
  // Quota: the start screen's snapshots give way to the design being edited.
  // They are snapshots of files, so nothing is lost that a file does not hold.
  if (storedItem(recentKey()) != null) {
    safeRemoveItem(recentKey());
    useStore.setState({ recent: [] });
    if (safeSetItem(docKey(), JSON.stringify({ active: s.activeTab, tabs }))) {
      safeSetItem(editedKey(), String(Date.now()));
      if (!autosaveTrimmed) {
        autosaveTrimmed = true;
        s.toast("Recent designs were cleared to make room for the recovery copy. Their files are still where you saved them.", "info");
      }
      return true;
    }
  }
  // keep the designs, drop the reference pictures from the autosave
  const dropped = tabs.reduce((n, t) => n + (t.doc.references?.length ?? 0), 0);
  const lean = tabs.map((t) => ({ ...t, doc: { ...t.doc, references: undefined } }));
  if (safeSetItem(docKey(), JSON.stringify({ active: s.activeTab, tabs: lean }))) {
    if (dropped && !autosaveTrimmed) {
      autosaveTrimmed = true;
      s.toast(
        dropped === 1
          ? "A reference picture was too big for the recovery copy and was left out — save the design to keep it."
          : "Reference pictures were too big for the recovery copy and were left out — save the design to keep them.",
        "info",
      );
    }
    return tabs.every((t) => !t.doc.references?.length);
  }
  // not even that: an old autosave must not come back in its place
  safeRemoveItem(docKey());
  if (!autosaveWarned) {
    autosaveWarned = true;
    s.toast("The design is too big to autosave — save it to a file so your changes aren't lost", "error");
  } else if (cloudSync.cloudAutosaveMine() && s.filePath?.startsWith("cloud:") && !cloudWarned) {
    cloudWarned = true;
    s.toast("The design grew too big to keep in Yes Cloud — save it to a file so the other computer has it", "error");
  }
  return false;
}

let autosaveDiscarded = false;
/** Remove the current owner's recovery copy (without turning autosave off). */
export function clearAutosave() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
  safeRemoveItem(docKey());
  safeRemoveItem(dirtyKey());
}
/** Forget the autosave for good in this session (the error screen's "Start afresh" reloads after it). */
export function discardAutosave() {
  autosaveDiscarded = true;
  clearAutosave();
}

/** The autosaved designs (checked), and which one was shown. */
export function loadAutosave(): { tabs: TabSave[]; active: string | null } | null {
  try {
    const raw = storedItem(docKey());
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    const held = parsed && typeof parsed === "object" && Array.isArray((parsed as { tabs?: unknown }).tabs);
    // an autosave from when one design was kept on its own
    const saved: { id?: unknown; doc?: unknown; dirty?: unknown; filePath?: unknown; recentId?: unknown }[] = held
      ? (parsed as { tabs: { id?: unknown; doc?: unknown; dirty?: unknown; filePath?: unknown; recentId?: unknown }[] }).tabs
      : [{ doc: parsed, dirty: storedItem(dirtyKey()) === "1" }];
    const tabs: TabSave[] = [];
    for (const t of saved) {
      const checked = checkDoc(t.doc, emptyDoc());
      if (checked)
        tabs.push({
          id: typeof t.id === "string" ? t.id : "",
          doc: checked.doc,
          dirty: t.dirty === true,
          filePath: typeof t.filePath === "string" ? t.filePath : null,
          recentId: typeof t.recentId === "string" ? t.recentId : t.recentId === null ? null : undefined,
        });
    }
    if (!tabs.length) return null;
    const active = held ? (parsed as { active?: unknown }).active : null;
    return { tabs, active: typeof active === "string" ? active : null };
  } catch {
    return null;
  }
}

/** A tab's name: the design it shows. */
export const tabName = (s: State, id: string) => (id === s.activeTab ? s.doc.name : (tabMemory.get(id)?.doc.name ?? "Untitled"));
/** Whether a tab has changes not in a file yet. */
export const tabDirty = (s: State, id: string) => !itemSaved(s, id);

// ---------------------------------------------------------------------------
// The start screen's recent designs (one list per account, like the autosave).

/** A recent design as the table shows it: the snapshot and, while its tab is open, the tab. */
export interface OpenDesign {
  tabId: string;
  doc: StitchDocument;
  filePath: string | null;
  dirty: boolean;
  recentId?: string | null;
}

/** The designs open in tabs, in tab order (the shown one too). */
export function openDesigns(s: State = useStore.getState()): OpenDesign[] {
  return s.tabs.flatMap((id) => {
    const m = id === s.activeTab ? tabSnapshot(s) : tabMemory.get(id);
    return m ? [{ tabId: id, doc: m.doc, filePath: m.filePath, dirty: !m.saved, recentId: m.recentId }] : [];
  });
}

/**
 * After a design is opened over the start screen's blank tab, drop that blank
 * tab: one design, not an untouched one behind it. Only the single shown tab
 * is dropped, and only while it is empty, saved and has no file.
 */
export function dropPlaceholderTab(before: State): void {
  const s = useStore.getState();
  if (before.tabs.length !== 1 || before.doc.objects.length || !before.saved || before.filePath) return;
  if (s.tabs.length > 1 && before.activeTab !== s.activeTab) s.closeTab(before.activeTab);
}

function loadRecent(): RecentDesign[] {
  try {
    const raw = storedItem(recentKey());
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const recent: RecentDesign[] = [];
    for (const value of parsed) {
      if (!value || typeof value !== "object") continue;
      const e = value as Partial<RecentDesign>;
      const checked = checkDoc(e.doc, emptyDoc());
      const filePath = typeof e.filePath === "string" ? e.filePath : null;
      const dirty = e.dirty === true;
      // an empty design is still a document when it has a file or unsaved changes
      if (!checked || isRecentEmpty(checked.doc, filePath, dirty)) continue;
      recent.push({
        id: typeof e.id === "string" ? e.id : `r${recent.length}`,
        filePath,
        dirty,
        savedAt: typeof e.savedAt === "number" && e.savedAt > 0 ? e.savedAt : Date.now(),
        doc: checked.doc,
      });
      if (recent.length === MAX_RECENT) break;
    }
    return recent;
  } catch {
    return [];
  }
}

let recentTrimmed = false;
let recentWriteWarned = false;

/** Store the list within the recent budget. Returns what was kept. */
function persistRecent(list: RecentDesign[]): RecentDesign[] {
  const fitted = fitRecent(list);
  if (safeSetItem(recentKey(), JSON.stringify(fitted))) {
    recentWriteWarned = false;
    return fitted;
  }
  // global quota: try a smaller slice before leaving local storage untouched
  for (const budget of [RECENT_BUDGET / 2, RECENT_BUDGET / 4, 100_000]) {
    const smaller = fitRecent(list, budget);
    if (safeSetItem(recentKey(), JSON.stringify(smaller))) {
      recentWriteWarned = false;
      return smaller;
    }
  }
  // a blocked storage still has the list this session; say it won't survive
  if (!recentWriteWarned) {
    recentWriteWarned = true;
    useStore.getState().toast("Recent designs couldn't be saved on this device. Save a design to a file to keep it.", "error");
  }
  return fitted;
}

/** Put a design at the top of the start screen, in its own row when it has one. */
export function rememberRecent(
  doc: StitchDocument,
  filePath: string | null = null,
  dirty = false,
  at = Date.now(),
  adoptUnsaved = false,
  targetId?: string | null,
): string | null {
  const list = loadRecent();
  const merged = mergeRecent(list, doc, filePath, at, undefined, dirty, adoptUnsaved, targetId);
  // a blank placeholder is not a row; an existing row keeps its id
  if (merged === list) return null;
  const next = persistRecent(merged);
  if (next.length < merged.length && !recentTrimmed) {
    recentTrimmed = true;
    useStore.getState().toast("Older recent designs were dropped to make room for this one.", "info");
  }
  useStore.setState({ recent: next });
  return next[0]?.id ?? null;
}

/** A Save: the design's own row takes the path, or gets a new row if it has none. */
export function rememberSavedDesign(doc: StitchDocument, filePath: string, recentId?: string | null): string | null {
  return rememberRecent(doc, filePath, false, Date.now(), true, recentId);
}

/** Remove a design from the start screen; its file, and any open tab, stay. */
export function forgetRecent(id: string): void {
  const next = loadRecent().filter((e) => e.id !== id);
  persistRecent(next);
  useStore.setState({ recent: next });
}

/** A renamed design keeps its own row (and its place) on the start screen. */
function renameRecent(oldName: string, name: string, filePath: string | null, id?: string | null): void {
  const list = loadRecent();
  const next = list.map((e) => {
    const same = id !== undefined ? id !== null && e.id === id : (filePath && e.filePath === filePath) || (!filePath && !e.filePath && e.doc.name === oldName);
    return same ? { ...e, doc: { ...e.doc, name } } : e;
  });
  if (next.every((e, i) => e === list[i])) return;
  persistRecent(next);
  useStore.setState({ recent: next });
}

export const selectedObjects = (s: State) => s.doc.objects.filter((o) => s.selection.includes(o.id));
export const threadOf = (doc: StitchDocument, id: string) => doc.threads.find((t) => t.id === id);
