// Every command of the application, once: the menu bar shows them as menus
// with submenus, the command palette (Ctrl+K) searches the same list. Each
// command has one home, chosen by what it acts on:
//
//   File     the document and files (open, import, auto-digitize, save, export)
//   Edit     undo, the clipboard, selection, preferences
//   Object   arranging objects (align, mirror, repeat, group, combine)
//   Create   ready-made designs (monogram, border, quilting, in-the-hoop)
//   Path     the geometry of shapes (effects, nodes, conversions, routing)
//   Stitch   how shapes are sewn (appliqué, gradients, cross stitch, design-wide sewing options)
//   Threads  colours and palettes
//   View     what the canvas shows, panels, theme
//   Tools    the drawing and editing tools
//   Help
//
// A command that shows a panel may also sit where its work starts (Stitch's
// Troubleshoot, Create's Fabric preset) and in View ▸ Panels: those are routes
// to one panel, not two commands.

import {
  AlignCenterHorizontal,
  ArrowDownUp,
  BookOpen,
  FileArchive,
  History as HistoryIcon,
  Scaling,
  Clipboard,
  SquareSplitHorizontal,
  ArrowRightLeft,
  Blend,
  ClipboardPaste,
  Cloud,
  Combine,
  Copy,
  CopyPlus,
  Download,
  Eye,
  EyeOff,
  FileDown,
  FilePlus,
  FlipHorizontal2,
  FlipVertical2,
  Flower2,
  FolderOpen,
  Gauge,
  Grid2x2Check,
  Group,
  House,
  ImagePlus,
  Import,
  Link2,
  Lock,
  LockOpen,
  Mountain,
  Printer,
  Redo2,
  RotateCw,
  Route,
  Ruler,
  Scissors,
  Settings,
  Sparkles,
  Spline,
  Tag,
  Trash2,
  Undo2,
  Ungroup,
  Unlink,
  Video,
  Wand2,
  ZoomIn,
  ZoomOut,
  type LucideIcon,
} from "lucide-react";
import {
  Applique,
  Basting,
  Rebuild,
  StitchAngle,
  Cutwork,
  DensityMap,
  Digitize,
  FollowNeedle,
  GradientTool,
  Hoop,
  Jump,
  Knockdown,
  PatchBorder,
  SewOrder,
  Spool,
  StitchCross,
  StitchOut,
  StitchRunning,
  StitchSatin,
} from "../icons/stitch";
import { TOOL_ICONS } from "../icons/toolIcons";
import { unlinkClone } from "../lib/clones";
import {
  centerInHoop,
  cloneSelection,
  fitInHoop,
  importFile,
  newDocument,
  openDigitizer,
  openDocument,
  optimizeOrder,
  saveDocument,
  selectAll,
} from "../lib/actions";
import {
  align,
  copyProperties,
  copySelection,
  distribute,
  groupSelection,
  hasClipboard,
  hasCopiedProperties,
  hideSelection,
  lockSelection,
  makeApplique,
  mirrorSelection,
  orderSelection,
  pasteClipboard,
  pasteProperties,
  combineShapes,
  rotateSelection,
  selectSimilar,
  showAll,
  ungroupSelection,
  unlockAll,
} from "../lib/arrange";
import { applies } from "../lib/convertActions";
import { defaultDesignOptions } from "../lib/geometry";
import { openExternal, openFile } from "../lib/platform";
import { optimizeSteps, optimizesNothing } from "../lib/prefs";
import { selectThreadObjects } from "../lib/threadSelection";
import { addReference } from "../lib/references";
import { divideSelection } from "../lib/shapeBuilder";
import { cleanupDocument } from "../lib/shapeCheck";
import { DEFAULT_LAYOUT } from "../lib/layout";
import { dpiOf, pxPerMm, validCalibration } from "../lib/screen";
import { SPEEDS, speedLabel } from "../lib/stitchout";
import { lastInOrder, linkMenu } from "./linkMenu";
import { isNarrow, setPanel, showDesign, showIssues, togglePanels } from "../lib/panelActions";
import { openSection } from "./ui";
import { reversePath, sharpen } from "../lib/shapeOps";
import {
  chartLabel,
  fitThreads,
  importPalette,
  matchAll,
  mergeSimilarColours,
  mergeTolerance,
  removeUnused,
  revertFit,
  sortBySewOrder,
  STITCH_COLORS,
} from "../lib/threads";
import { loadSample } from "../sample";
import { useStore } from "../store";
import type { Tool, ViewMode } from "../types";
import { CONVERSIONS, openConvert } from "./ConvertTools";
import { openKnockdown } from "./KnockdownDialog";
import { setSmartEditOpeningTool } from "./SmartEditDialog";
import { openRoute } from "./RouteDialog";
import { runCutwork } from "./CutworkPanel";
import { EFFECTS, lineAsFillGuide, openEffect, pathCommand, simplifySelectionForStitching } from "./ShapeEffects";
import { openOutline, THICKNESS_PRESET } from "./ArrangeTools";
import { chooseThreadList } from "./ThreadListDialog";
import { lastChart } from "./ThreadPicker";
import { OBJECT_STEPS, ORDER_STEPS, SCOPE_STEPS, type OptimizeStep } from "../lib/optimizeSteps";
import { flattenMenuTree } from "../lib/menuTree";
import { closePlayer, openPlayer, recordVideo, seek } from "./StitchOut";
import { compoundSelection, joinSelection, releaseSelection } from "../lib/pathActions";
import { averageSelectedNodes } from "../lib/nodeActions";
import { actualZoom, atStep, fit, KEY_ZOOM, zoomBy, zoomPercent, ZOOM_STEPS } from "../lib/zoom";

export type MenuItem =
  | {
      label: string;
      kbd?: string;
      run?: () => void;
      checked?: boolean;
      disabled?: boolean;
      /** What it does (tooltip, palette). */
      hint?: string;
      /** Why it is currently unavailable (shown when disabled). */
      disabledHint?: string;
      /** Shown in the menus and the command palette. */
      icon?: LucideIcon;
      /** A submenu. */
      sub?: MenuItem[];
    }
  | "-";

export type MenuEntry = Exclude<MenuItem, "-">;

/**
 * The zoom commands: in, out, fit, the steps of actual size and the screen's
 * calibration. The View menu lists them; the bottom bar's zoom button opens
 * them with a first line saying the zoom now (`now`).
 */
export function zoomMenu(now = false): MenuItem[] {
  const s = useStore.getState();
  const cal = s.prefs.screenPxPerMm;
  const calibrated = validCalibration(cal);
  const z = actualZoom(s.view.scale, cal);
  return [
    ...(now ? ([{ label: `${calibrated ? "" : "About "}${zoomPercent(z)} of the sewn size`, disabled: true }, "-"] as MenuItem[]) : []),
    { label: "Zoom in", icon: ZoomIn, kbd: "+", run: () => zoomBy(KEY_ZOOM), hint: "Zoom closer in, around the middle of the canvas" },
    { label: "Zoom out", icon: ZoomOut, kbd: "−", run: () => zoomBy(1 / KEY_ZOOM), hint: "Zoom further out, around the middle of the canvas" },
    "-",
    { label: "Fit hoop", kbd: "0", run: () => fit("hoop"), hint: "Frame the entire embroidery hoop on screen" },
    { label: "Fit design", kbd: "⇧0", run: () => fit("design"), hint: "Zoom to frame all objects in your design" },
    "-",
    ...ZOOM_STEPS.map((f): MenuItem => ({
      label: f === 1 ? "Actual size (100%)" : `Zoom to ${zoomPercent(f)}`,
      checked: atStep(z, f),
      run: () => fit(f),
      hint:
        f === 1
          ? calibrated
            ? "Show the design at the size it will be sewn"
            : "Show the design at about the size it will be sewn — true size once you calibrate the screen"
          : f < 1
            ? "Half the size it will be sewn — the whole design at a glance"
            : `${f} times the size it will be sewn — check stitch detail up close`,
    })),
    "-",
    {
      label: calibrated ? "Calibrate the screen…" : "Not calibrated — calibrate the screen…",
      icon: Ruler,
      run: () => s.setDialog("screen"),
      hint: calibrated
        ? `Calibrated at ${dpiOf(pxPerMm(cal))} dpi — measure again after changing the screen`
        : "Not calibrated: 100% assumes 96 dpi, so it is only roughly the sewn size. Match an on-screen ruler to a real one once",
    },
  ];
}

export const isMac = typeof navigator !== "undefined" && navigator.platform.toLowerCase().includes("mac");
export const mod = isMac ? "⌘" : "Ctrl+";
export const altKey = isMac ? "⌥" : "Alt+";
export const ctrlName = isMac ? "⌘" : "Ctrl";

/** Put text on the system clipboard (best effort: menus can't use the copy event). */
const clipboardWrite = (text: string | null) => {
  if (text) navigator.clipboard?.writeText(text).catch(() => {});
};

/** The Design tab's fabric section: the one home of the fabric preset and its compensation. */
function openFabricSettings() {
  showDesign();
  // a panel that is not in view takes the request when its section mounts
  openSection("design", "Fabric & thread");
}

async function addReferencePicture() {
  const f = await openFile([{ name: "Pictures", extensions: ["png", "jpg", "jpeg", "webp", "bmp", "gif"] }]);
  if (f) await addReference(f.name, f.bytes);
}

/** The application's menus, for the current state. */
export function buildMenus(): Record<string, MenuItem[]> {
  const s = useStore.getState();
  const optimize = optimizeSteps(s.prefs, s.doc.fabric);
  const noStitches = !s.plan?.flags.length;
  const playerOpen = s.anim.index != null;
  const optStep = (st: OptimizeStep): MenuItem => ({
    label: st.id === "selectionOnly" && s.selection.length ? `Only the selection (${s.selection.length})` : st.label,
    hint: st.id === "selectionOnly" && !s.selection.length ? "Select objects on the canvas first to reorder only them" : st.hint,
    checked: optimize[st.id],
    disabled: st.id === "selectionOnly" && !s.selection.length,
    run: () => s.setPrefs({ optimize: { ...s.prefs.optimize, [st.id]: !optimize[st.id] } }),
  });
  const hasSel = s.selection.length > 0;
  const many = s.selection.length > 1;
  const selected = s.doc.objects.filter((o) => s.selection.includes(o.id));
  // a satin border is already the thick edge: make it thicker in its stitch options
  const onlyBorders = selected.length > 0 && selected.every((o) => o.stitch.type === "satin" && o.stitch.multi);
  const anyLocked = selected.some((o) => o.locked);
  const selObj = selected[0];
  const oneFill = s.selection.length === 1 && selObj?.stitch.type === "fill";
  const hasGroup = selected.some((o) => !!o.group);
  const opts = s.doc.options ?? defaultDesignOptions();
  const setOpts = (p: Partial<typeof opts>) => s.commit((d) => ({ ...d, options: { ...(d.options ?? defaultDesignOptions()), ...p } }));
  const tool = (t: Tool, label: string, kbd: string, hint: string): MenuItem => ({
    label,
    kbd,
    hint,
    icon: TOOL_ICONS[t],
    run: () => s.setTool(t),
    checked: s.tool === t,
  });
  const mode = (m: ViewMode, label: string, kbd: string, hint: string): MenuItem => ({
    label,
    kbd,
    hint,
    run: () => s.setViewMode(m),
    checked: s.viewMode === m,
  });
  const toggle = (label: string, on: boolean, flip: () => void, kbd?: string, hint?: string): MenuItem => ({ label, kbd, hint, run: flip, checked: on });
  const gradient = (m: "blend" | "density", toast: string) => () => {
    s.setToolOptions("gradient", { mode: m });
    s.setTool("gradient");
    s.toast(toast);
  };

  // View ▸ Panels moves the desktop's docked panels. A phone has no docked
  // panels: its panels open from the task bar, one at a time, so those lines
  // are listed and dimmed there instead of doing nothing when tapped.
  const panelItems: MenuItem[] = [
    toggle("Layers panel", s.layout.showOutline, () => setPanel("outline", !s.layout.showOutline), undefined, "Show or hide the Layers & Issues panel"),
    toggle(
      "Properties panel",
      s.layout.showInspector,
      () => setPanel("inspector", !s.layout.showInspector),
      undefined,
      "Show or hide the Selection & Design settings panel",
    ),
    {
      label: s.layout.showOutline || s.layout.showInspector ? "Hide panels" : "Show panels",
      kbd: `${mod}\\`,
      run: togglePanels,
      hint: "Toggle both side panels for more canvas space",
    },
    "-",
    {
      label: "Issues",
      run: () => showIssues(),
      checked: s.layout.showOutline && s.outlineTab === "issues",
      hint: "Open the Issues tab to review stitch warnings",
    },
    {
      label: "Design settings",
      run: () => showDesign(),
      checked: s.layout.showInspector && s.inspectorTab === "design",
      hint: "Open the Design tab for hoop, fabric and machine settings",
    },
    "-",
    {
      label: "Layers on the left",
      run: () => s.setLayout({ outlineSide: "left" }),
      checked: s.layout.outlineSide === "left",
      hint: "Place Layers on the left of the canvas and Properties on the right",
    },
    {
      label: "Layers above properties",
      run: () => s.setLayout({ outlineSide: "right" }),
      checked: s.layout.outlineSide === "right",
      hint: "Stack both panels on the right side",
    },
    { label: "Reset panel layout", run: () => s.setLayout({ ...DEFAULT_LAYOUT }), hint: "Restore default panel widths and positions" },
  ];
  const panels: MenuItem[] = isNarrow()
    ? panelItems.map((it) => (it === "-" ? it : { ...it, disabled: true, disabledHint: "On a phone the panels open from the task bar, one at a time" }))
    : panelItems;

  return {
    File: [
      { label: "Start screen", icon: House, run: () => useStore.getState().showStart(), hint: "Recent designs, and ways to start or open one" },
      "-",
      { label: "New design", icon: FilePlus, kbd: `${mod}N`, run: newDocument, hint: "Start a blank design — choose the machine, hoop and needles first" },
      { label: "Open…", icon: FolderOpen, kbd: `${mod}O`, run: openDocument, hint: "Open a saved .yes project or embroidery file" },
      { label: "Load sample design", icon: Mountain, run: loadSample, hint: "Open the mountain badge example to explore stitch settings" },
      "-",
      {
        label: "Import artwork or embroidery…",
        icon: Import,
        kbd: `${mod}I`,
        run: importFile,
        hint: "Bring in SVG artwork, machine files (DST, PES, JEF…) or a picture to digitize",
      },
      {
        label: "Auto-digitize picture…",
        icon: Digitize,
        run: () => openDigitizer("shapes"),
        hint: "Turn a logo or picture into fills, satins and lines automatically",
      },
      { label: "Cross stitch from a picture…", icon: StitchCross, run: () => openDigitizer("cross"), hint: "Convert a picture into cross stitch on a grid" },
      {
        label: "Add reference picture…",
        icon: ImagePlus,
        run: () => void addReferencePicture(),
        hint: "Place a picture on the canvas to trace over — never stitched",
      },
      "-",
      { label: "Save", kbd: `${mod}S`, run: () => saveDocument(), hint: "Save the current editable .yes project" },
      { label: "Save as…", kbd: `${mod}⇧S`, run: () => saveDocument(true), hint: "Save a copy under a new file name" },
      {
        label: "Yes Cloud…",
        icon: Cloud,
        run: () => s.setDialog("cloud"),
        hint: "Save this design to your account, open a design saved there, or sign out",
      },
      "-",
      {
        label: "Export embroidery…",
        icon: FileDown,
        kbd: `${mod}E`,
        run: () => s.setDialog("export"),
        hint: "Export the design as a stitch file for your machine",
      },
      {
        label: "Export for a large design…",
        icon: Grid2x2Check,
        run: () => s.setDialog("largeexport"),
        disabled: !s.doc.objects.length,
        hint: "Cut a design bigger than the hoop into rows and columns of pieces: one file each, with a frame line and entry marks for the next hoop",
        disabledHint: "Draw or open a design first",
      },
      {
        label: "DST workshop…",
        icon: Gauge,
        run: () => s.setDialog("dstworkshop"),
        hint: "Edit the machine records themselves: trim profiles, stitch-level changes, needles, preflight, playback and file comparison",
      },
      {
        label: "Batch export formats…",
        icon: FileArchive,
        run: () => s.setDialog("batchexport"),
        disabled: !s.doc.objects.length,
        hint: "Write one design to several machine formats at once and save them together in a ZIP",
        disabledHint: "Draw or open a design first",
      },
      {
        label: "Customer mockup…",
        icon: ImagePlus,
        run: () => s.setDialog("mockup"),
        disabled: !s.doc.objects.length,
        hint: "Place a realistic preview of the design on a garment photo or the built-in shirt, then save a PNG",
        disabledHint: "Draw or open a design first",
      },
      {
        label: "Print / PDF…",
        icon: Printer,
        kbd: `${mod}P`,
        run: () => s.setDialog("production"),
        hint: "Print a production job sheet with thread sequence, stitch counts and actual-size template",
      },
    ],
    Edit: [
      { label: "Undo", icon: Undo2, kbd: `${mod}Z`, run: s.undo, disabled: !s.past.length, hint: "Undo the last change", disabledHint: "Nothing to undo" },
      {
        label: "Redo",
        icon: Redo2,
        kbd: `${mod}⇧Z`,
        run: s.redo,
        disabled: !s.future.length,
        hint: "Reapply the last undone change",
        disabledHint: "Nothing to redo",
      },
      {
        label: "History…",
        icon: HistoryIcon,
        run: () => s.setDialog("history"),
        hint: "Every change in this editing session — click a step to restore it, or compare its stitches and colours with the design as it is now",
      },
      "-",
      {
        label: "Cut",
        icon: Scissors,
        kbd: `${mod}X`,
        run: () => clipboardWrite(copySelection(true)),
        disabled: !hasSel || anyLocked,
        hint: "Remove the unlocked selection and copy it to the clipboard",
        disabledHint: anyLocked ? "Unlock the selection in Layers first — locked objects stay" : "Select one or more objects first",
      },
      {
        label: "Copy",
        icon: Copy,
        kbd: `${mod}C`,
        run: () => clipboardWrite(copySelection()),
        disabled: !hasSel,
        hint: "Copy the selected objects to the clipboard",
        disabledHint: "Select one or more objects first",
      },
      {
        label: "Paste",
        icon: ClipboardPaste,
        kbd: `${mod}V`,
        run: () => pasteClipboard(),
        disabled: !hasClipboard(),
        hint: "Paste copied objects, offset slightly so they don't hide the originals",
        disabledHint: "Copy or cut an object first",
      },
      {
        label: "Paste in place",
        icon: Clipboard,
        run: () => pasteClipboard(true),
        disabled: !hasClipboard(),
        hint: "Paste copied objects at their exact original position",
        disabledHint: "Copy or cut an object first",
      },
      {
        label: "Rename selected…",
        icon: Tag,
        run: () => s.setDialog("rename"),
        disabled: !hasSel,
        hint: "Name the selected objects or groups in order — Badge 1, Badge 2 …",
        disabledHint: "Select one or more objects first",
      },
      "-",
      {
        label: "Duplicate",
        icon: CopyPlus,
        kbd: `${mod}D`,
        run: s.duplicateSelection,
        disabled: !hasSel,
        hint: "Make an independent copy of the selection",
        disabledHint: "Select one or more objects first",
      },
      {
        label: "Clone (linked copy)",
        icon: Link2,
        kbd: `${altKey}D`,
        run: cloneSelection,
        disabled: !hasSel,
        hint: "Make a linked copy that stays in sync with the original's shape and stitch settings",
        disabledHint: "Select one or more objects first",
      },
      {
        label: "Unlink clone",
        icon: Unlink,
        run: () => s.commit((d) => ({ ...d, objects: d.objects.map((o) => (s.selection.includes(o.id) && o.clone ? unlinkClone(o) : o)) })),
        disabled: !selected.some((o) => o.clone),
        hint: "Turn the selected clone into an ordinary independent object",
        disabledHint: "Select a linked clone first",
      },
      {
        label: "Delete",
        icon: Trash2,
        kbd: "Del",
        run: s.deleteSelection,
        disabled: !hasSel || anyLocked,
        hint: "Delete the selected objects; unlock one first if the selection includes it",
        disabledHint: anyLocked ? "Unlock the selection in Layers first — locked objects stay" : "Select one or more objects first",
      },
      "-",
      { label: "Select all", kbd: `${mod}A`, run: selectAll, hint: "Select every unlocked, visible object in the design" },
      {
        label: "Select same",
        disabled: !hasSel,
        disabledHint: "Select an object first",
        sub: [
          { label: "Colour", run: () => selectSimilar("color"), disabled: !hasSel, hint: "Select every object that uses the same thread colour" },
          {
            label: "Stitch type",
            run: () => selectSimilar("type"),
            disabled: !hasSel,
            hint: "Select every object with the same stitch type (fill, satin, line…)",
          },
        ],
      },
      {
        label: "Stitch properties",
        disabled: !hasSel,
        disabledHint: "Select an object first",
        sub: [
          {
            label: "Copy",
            kbd: `${mod}⇧C`,
            run: copyProperties,
            disabled: !hasSel,
            hint: "Copy the selected object's stitch settings (density, angle, underlay…)",
          },
          {
            label: "Paste",
            kbd: `${mod}⇧V`,
            run: () => pasteProperties(false),
            disabled: !hasSel || !hasCopiedProperties(),
            hint: "Apply copied stitch settings to the selection without changing its thread colour",
            disabledHint: hasCopiedProperties() ? "Select an object first" : "Copy stitch properties from an object first",
          },
          {
            label: "Paste with colour",
            run: () => pasteProperties(true),
            disabled: !hasSel || !hasCopiedProperties(),
            hint: "Apply both the copied stitch settings and thread colour to the selection",
            disabledHint: hasCopiedProperties() ? "Select an object first" : "Copy stitch properties from an object first",
          },
        ],
      },
      "-",
      {
        label: "Preferences…",
        icon: Settings,
        kbd: `${mod},`,
        run: () => s.openSettings(),
        hint: "Theme, nudge distances, AI helpers and optional downloads",
      },
    ],
    Object: [
      {
        label: "Align",
        icon: AlignCenterHorizontal,
        disabled: !hasSel,
        disabledHint: "Select one or more objects first",
        sub: [
          {
            label: many ? "Left" : "Left in hoop",
            run: () => align("left"),
            disabled: !hasSel,
            hint: many ? "Align left edges of the selected objects" : "Move to the left edge of the hoop",
          },
          {
            label: "Centre horizontally",
            run: () => align("hcenter"),
            disabled: !hasSel,
            hint: many ? "Align horizontal centres of the selected objects" : "Centre horizontally inside the hoop",
          },
          {
            label: many ? "Right" : "Right in hoop",
            run: () => align("right"),
            disabled: !hasSel,
            hint: many ? "Align right edges of the selected objects" : "Move to the right edge of the hoop",
          },
          "-",
          {
            label: many ? "Top" : "Top in hoop",
            run: () => align("top"),
            disabled: !hasSel,
            hint: many ? "Align top edges of the selected objects" : "Move to the top edge of the hoop",
          },
          {
            label: "Centre vertically",
            run: () => align("vcenter"),
            disabled: !hasSel,
            hint: many ? "Align vertical centres of the selected objects" : "Centre vertically inside the hoop",
          },
          {
            label: many ? "Bottom" : "Bottom in hoop",
            run: () => align("bottom"),
            disabled: !hasSel,
            hint: many ? "Align bottom edges of the selected objects" : "Move to the bottom edge of the hoop",
          },
          "-",
          {
            label: "Distribute horizontally",
            run: () => distribute("h"),
            disabled: s.selection.length < 3,
            hint: "Space the selected objects evenly left to right",
            disabledHint: "Select at least 3 objects to distribute them",
          },
          {
            label: "Distribute vertically",
            run: () => distribute("v"),
            disabled: s.selection.length < 3,
            hint: "Space the selected objects evenly top to bottom",
            disabledHint: "Select at least 3 objects to distribute them",
          },
        ],
      },
      {
        label: "Centre in hoop",
        icon: Hoop,
        run: centerInHoop,
        disabled: !s.doc.objects.length,
        hint: "Centre the selected objects (or the whole design if nothing is selected) in the hoop",
        disabledHint: "Draw or open a design first",
      },
      {
        label: "Scale to fit hoop",
        icon: Scaling,
        run: fitInHoop,
        disabled: !s.doc.objects.some((o) => o.visible),
        hint: "Shrink the selection (or the whole design) until it fits the hoop, and centre it — it never makes a design bigger",
        disabledHint: "Draw or open a design first",
      },
      {
        label: "Stitch order",
        icon: ArrowDownUp,
        disabled: !hasSel,
        disabledHint: "Select one or more objects first",
        sub: [
          {
            label: "Sew last (to front)",
            kbd: `${mod}⇧]`,
            run: () => orderSelection("front"),
            disabled: !hasSel,
            hint: "Move to the top of the stitch order so it sews last, on top of everything else",
          },
          { label: "Sew later", kbd: `${mod}]`, run: () => orderSelection("forward"), disabled: !hasSel, hint: "Move one step later in the stitch order" },
          { label: "Sew earlier", kbd: `${mod}[`, run: () => orderSelection("backward"), disabled: !hasSel, hint: "Move one step earlier in the stitch order" },
          {
            label: "Sew first (to back)",
            kbd: `${mod}⇧[`,
            run: () => orderSelection("back"),
            disabled: !hasSel,
            hint: "Move to the bottom of the stitch order so it sews first, underneath everything else",
          },
        ],
      },
      "-",
      {
        label: "Rotate",
        icon: RotateCw,
        disabled: !hasSel,
        disabledHint: "Select one or more objects first",
        sub: [
          { label: "90° clockwise", run: () => rotateSelection(90), disabled: !hasSel, hint: "Turn the selection a quarter-turn clockwise" },
          { label: "90° counter-clockwise", run: () => rotateSelection(-90), disabled: !hasSel, hint: "Turn the selection a quarter-turn counter-clockwise" },
          { label: "180°", run: () => rotateSelection(180), disabled: !hasSel, hint: "Turn the selection upside down" },
        ],
      },
      {
        label: "Mirror horizontally",
        icon: FlipHorizontal2,
        run: () => mirrorSelection("h"),
        disabled: !hasSel,
        hint: "Flip left to right — editable lettering becomes shapes (Undo restores it)",
        disabledHint: "Select one or more objects first",
      },
      {
        label: "Mirror vertically",
        icon: FlipVertical2,
        run: () => mirrorSelection("v"),
        disabled: !hasSel,
        hint: "Flip top to bottom — editable lettering becomes shapes (Undo restores it)",
        disabledHint: "Select one or more objects first",
      },
      {
        label: "Repeat pattern…",
        icon: Flower2,
        run: () => s.setDialog("repeat"),
        disabled: !hasSel,
        hint: "Arrange copies in a wreath, kaleidoscope, symmetrical mirror or grid",
        disabledHint: "Select one or more objects first",
      },
      "-",
      {
        label: "Group",
        icon: Group,
        kbd: `${mod}G`,
        run: groupSelection,
        disabled: !many,
        hint: "Group selected objects so they select and move together",
        disabledHint: "Select at least 2 objects to group them",
      },
      {
        label: "Ungroup",
        icon: Ungroup,
        kbd: `${mod}⇧G`,
        run: ungroupSelection,
        disabled: !hasGroup,
        hint: "Break the selected group back into individual objects",
        disabledHint: "Select a grouped object first",
      },
      "-",
      {
        label: "Hide",
        icon: EyeOff,
        kbd: `${mod}3`,
        run: hideSelection,
        disabled: !hasSel,
        hint: "Hide the selection — hidden objects are not stitched or exported",
        disabledHint: "Select one or more objects first",
      },
      {
        label: "Show all",
        icon: Eye,
        kbd: `${mod}${altKey}3`,
        run: showAll,
        disabled: !s.doc.objects.some((o) => !o.visible),
        hint: "Make every hidden object visible and stitched again",
        disabledHint: "No hidden objects in this design",
      },
      {
        label: "Lock",
        icon: Lock,
        kbd: `${mod}2`,
        run: lockSelection,
        disabled: !hasSel,
        hint: "Lock the selection so it can't be moved or edited by accident",
        disabledHint: "Select one or more objects first",
      },
      {
        label: "Unlock all",
        icon: LockOpen,
        kbd: `${mod}${altKey}2`,
        run: unlockAll,
        disabled: !s.doc.objects.some((o) => o.locked),
        hint: "Unlock every locked object in the design",
        disabledHint: "No locked objects in this design",
      },
      "-",
      {
        label: "Combine shapes",
        icon: Combine,
        sub: [
          {
            label: "Unite",
            run: () => combineShapes("unite"),
            disabled: !many,
            hint: "Merge all selected shapes into one combined outline",
            disabledHint: "Select at least 2 shapes to unite",
          },
          {
            label: "Minus front",
            run: () => combineShapes("minusFront"),
            disabled: !many,
            hint: "Cut the upper shapes out of the bottom shape",
            disabledHint: "Select at least 2 shapes to subtract",
          },
          {
            label: "Intersect",
            run: () => combineShapes("intersect"),
            disabled: !many,
            hint: "Keep only the area where all selected shapes overlap",
            disabledHint: "Select at least 2 shapes to intersect",
          },
          {
            label: "Exclude",
            run: () => combineShapes("exclude"),
            disabled: !many,
            hint: "Keep only the areas that don't overlap — punches holes where the shapes cross",
            disabledHint: "Select at least 2 shapes to exclude their overlap",
          },
          "-",
          {
            label: "Divide into regions",
            icon: SquareSplitHorizontal,
            run: () => void divideSelection(),
            disabled: !many,
            hint: "Split overlapping shapes so every piece becomes its own object",
            disabledHint: "Select at least 2 overlapping shapes",
          },
        ],
      },
    ],
    Create: [
      {
        label: "Monogram library…",
        icon: Tag,
        run: () => s.setDialog("monogram"),
        hint: "Add one to three editable initials in a classic layout with an ornament frame",
      },
      {
        label: "Thickness (satin border)…",
        icon: PatchBorder,
        run: () => openOutline(THICKNESS_PRESET),
        disabled: !hasSel || onlyBorders,
        disabledHint: hasSel ? "The selection is already a satin border — change Thickness in its stitch options" : "Select one or more shapes first",
        hint: "Make the selected shapes thicker with a satin border on their edge — set the thickness, offset and relief in the dialog",
      },
      {
        label: "Border & frame…",
        icon: PatchBorder,
        run: () => s.setDialog("border"),
        hint: "Generate a satin frame, leafy wreath, scrollwork, geometric edge or scalloped border around the design",
      },
      {
        label: "Quilting designer…",
        icon: DensityMap,
        run: () => s.setDialog("quilt"),
        hint: "Add echo quilting lines or a meander fill inside a selected shape",
      },
      {
        label: "In-the-hoop project…",
        icon: Hoop,
        run: () => s.setDialog("ith"),
        hint: "Start a bag tag, bookmark, key fob, coaster or luggage tag with placement, tack-down, hardware marks and a finishing rim",
      },
      {
        label: "Photo stitch…",
        icon: ImagePlus,
        run: () => s.setDialog("photo"),
        hint: "Turn a photograph into a bounded thread mosaic with one fill per colour",
      },
      "-",
      {
        label: "Lettering & logo styles…",
        icon: Tag,
        run: () => s.setDialog("styles"),
        hint: "Save a stitching and thread recipe from a finished logo, then apply it to repeat orders",
      },
      {
        label: "Fabric preset & compensation",
        icon: Ruler,
        run: openFabricSettings,
        hint: "Open Design ▸ Fabric & thread: choose knit, towel, cap, leather or another fabric, and start new objects from its density, underlay and pull compensation",
      },
    ],
    Path: [
      {
        label: "Effects",
        icon: Wand2,
        disabled: !hasSel,
        disabledHint: "Select one or more shapes first",
        sub: EFFECTS.map((e): MenuItem => ({
          label: `${e.label}…`,
          hint: e.title,
          run: () => openEffect(e.id),
          disabled: !hasSel,
          disabledHint: "Select one or more shapes first",
        })),
      },
      {
        label: "Outlines & offsets…",
        icon: PatchBorder,
        run: () => s.setDialog("outline"),
        disabled: !hasSel,
        hint: "Create a border, patch backing or appliqué outline around the selection",
        disabledHint: "Select one or more objects first",
      },
      { label: "Join", kbd: `${mod}J`, run: joinSelection, disabled: !hasSel, hint: "Close an open path, or join open paths at their nearest ends" },
      {
        label: "Compound path",
        disabled: !hasSel,
        disabledHint: "Select one or more shapes first",
        sub: [
          {
            label: "Make",
            kbd: `${mod}8`,
            run: compoundSelection,
            disabled: !many,
            hint: "Combine the selected shapes into one object — shapes inside others become holes",
            disabledHint: "Select at least 2 shapes to combine",
          },
          {
            label: "Release",
            kbd: `${mod}Alt+⇧8`,
            run: releaseSelection,
            disabled: !hasSel,
            hint: "Split a compound path back into separate objects, one per path",
          },
        ],
      },
      {
        label: "Nodes",
        icon: Spline,
        disabled: !hasSel,
        disabledHint: "Select one or more shapes first",
        sub: [
          {
            label: "Simplify for stitching",
            run: () => simplifySelectionForStitching(),
            disabled: !hasSel,
            hint: "Smooth out the pixel steps of traced or jagged paths but keep real corners — every sharp turn is a needle drop",
          },
          {
            label: "Make all corners sharp",
            run: () => pathCommand(sharpen, "Made all corners sharp"),
            disabled: !hasSel,
            hint: "Remove curve handles from every point on the selected shapes",
          },
          {
            label: "Average points",
            kbd: `${mod}Alt+J`,
            run: averageSelectedNodes,
            disabled: s.tool !== "node" || s.nodeSel.length < 2,
            hint: "Move the selected points onto their average position",
            disabledHint: "Select at least 2 points with the node tool",
          },
          {
            label: "Reverse path direction",
            run: () => pathCommand(reversePath, "Reversed path direction"),
            disabled: !hasSel,
            hint: "Flip start and end of the path so it stitches in the opposite direction",
          },
        ],
      },
      "-",
      {
        label: "Convert",
        icon: ArrowRightLeft,
        sub: [
          ...CONVERSIONS.map((c): MenuItem => ({
            label: c.menu,
            hint: c.title,
            run: () => openConvert(c.id),
            disabled: !applies(c.id, selected),
            disabledHint: `Select compatible objects first — ${c.title}`,
          })),
          "-",
          {
            label: "Rebuild shapes from stitches…",
            icon: Rebuild,
            run: () => s.setDialog("rebuild"),
            disabled: !hasSel,
            hint: "Turn imported machine stitches back into editable fill or outline shapes",
            disabledHint: "Select one or more stitched objects first",
          },
        ],
      },
      {
        label: "Route",
        icon: Route,
        sub: [
          {
            label: "Auto-route running stitch…",
            icon: StitchRunning,
            run: () => openRoute("running"),
            disabled: !selected.some((o) => o.stitch.type === "running"),
            hint: "Join running lines into a continuous path with fewer jumps (or out-and-back double stitching)",
            disabledHint: "Select one or more running-stitch lines first",
          },
          {
            label: "Auto-route satin columns…",
            icon: StitchSatin,
            run: () => openRoute("satin"),
            disabled: !selected.some((o) => o.stitch.type === "satin"),
            hint: "Order satin columns with hidden travel lines underneath to eliminate jumps",
            disabledHint: "Select one or more satin columns first",
          },
          {
            label: "Jumps to running stitch…",
            icon: Jump,
            run: () => openRoute("jumps"),
            hint: "Turn short jump stitches between same-colour objects into neat connecting lines",
          },
        ],
      },
      {
        label: "Cutwork segmentation",
        icon: Cutwork,
        run: () => runCutwork(s.selection),
        disabled: !selected.some((o) => o.stitch.type === "running"),
        hint: "Split outlines by cutting angle so cutwork needles can slice cleanly around fabric openings",
        disabledHint: "Select one or more running-stitch outlines first",
      },
      {
        label: "Use line as fill guide",
        icon: StitchAngle,
        run: lineAsFillGuide,
        disabled: s.selection.length !== 2,
        hint: "Bend a fill's stitch rows to follow an open line (select a fill and a line together)",
        disabledHint: "Select exactly one fill shape and one open line together (Shift-click)",
      },
    ],
    Stitch: [
      {
        label: "Make appliqué",
        icon: Applique,
        run: makeApplique,
        disabled: !hasSel,
        hint: "Turn the selection into a 3-step fabric patch: placement outline, tack-down and satin cover",
        disabledHint: "Select one or more closed shapes first",
      },
      {
        label: "Appliqué cutting file…",
        icon: Scissors,
        run: () => s.setDialog("appliquecut"),
        disabled: !s.doc.objects.some((o) => o.stitch.type === "applique"),
        hint: "Export the appliqué fabric pieces as SVG or DXF cut files for Cricut, Silhouette and other cutters",
        disabledHint: "Make an appliqué first — this writes the fabric piece, not the placement or cover stitches",
      },
      {
        label: "Specialty stitching…",
        icon: Sparkles,
        run: () => s.setDialog("specialty"),
        disabled: !hasSel,
        hint: "Chenille and moss surface textures, plus placement guides for sequin, cording and boring devices",
        disabledHint: "Select one or more objects first",
      },
      {
        label: "Knockdown…",
        icon: Knockdown,
        run: () => openKnockdown(),
        hint: "Add a light netting sewn first to flatten fluffy fabrics like towels or fleece",
      },
      {
        label: "Cross stitch shapes…",
        icon: StitchCross,
        run: () => s.setDialog("crossstitch"),
        disabled: !selected.some((o) => o.stitch.type === "fill"),
        hint: "Convert selected fill shapes into a cross-stitch grid",
        disabledHint: "Select one or more fill shapes first",
      },
      {
        label: "Gradient",
        icon: GradientTool,
        disabled: !oneFill,
        disabledHint: "Select a single fill shape first",
        sub: [
          {
            label: "Colour blending",
            icon: Blend,
            run: gradient("blend", "Drag across the shape: this colour fades out while the next colour fades in"),
            disabled: !oneFill,
            hint: "Fade smoothly from this colour into a second thread colour",
            disabledHint: "Select a single fill shape first",
          },
          {
            label: "Density gradient",
            icon: DensityMap,
            run: gradient("density", "Drag across the shape: dense stitches where you start, open where you end"),
            disabled: !oneFill,
            hint: "Shade with one thread colour from dense rows to light, open spacing",
            disabledHint: "Select a single fill shape first",
          },
        ],
      },
      {
        label: "Test swatches…",
        icon: Grid2x2Check,
        run: () => s.setDialog("swatches"),
        disabled: !hasSel,
        hint: "Create a grid of copies varying one stitch setting to test on scrap fabric",
        disabledHint: "Select a running stitch, satin or fill first",
      },
      {
        label: "Calibrate fabric…",
        icon: Ruler,
        run: () => s.setDialog("calibrate"),
        hint: "Sew a test swatch and measure it — new objects on this fabric then start from your measured pull compensation",
      },
      "-",
      {
        label: "Basting",
        icon: Basting,
        sub: [
          { label: "None", run: () => setOpts({ basting: "none" }), checked: opts.basting === "none", hint: "No basting stitch around the design" },
          {
            label: "Box around the design",
            run: () => setOpts({ basting: "box" }),
            checked: opts.basting === "box",
            hint: "Sew a loose rectangular tacking line first to hold fabric flat on stabiliser",
          },
          {
            label: "Following the design",
            run: () => setOpts({ basting: "contour" }),
            checked: opts.basting === "contour",
            hint: "Sew a loose tacking outline close to the design's shape",
          },
        ],
      },
      {
        label: "Optimise stitch order",
        icon: SewOrder,
        run: optimizeOrder,
        disabled: optimizesNothing(optimize),
        disabledHint: "Tick at least one step in What Optimise may change",
        hint: "Reorder objects to reduce colour changes, jumps and trims — choose what may change in What Optimise may change",
      },
      {
        label: "What Optimise may change",
        icon: SewOrder,
        hint: "Choose the steps Optimise may take; the ticks are kept across designs",
        sub: [...ORDER_STEPS.map(optStep), "-", ...OBJECT_STEPS.map(optStep), "-", ...SCOPE_STEPS.map(optStep)],
      },
      {
        label: "AI optimise…",
        icon: Sparkles,
        run: () => s.setDialog("ai"),
        hint: "Ask the AI set up in your environment which stitch settings this design would sew better with — you see every change before it is applied",
      },
      "-",
      toggle(
        "Remove hidden stitching",
        !!opts.removeOverlaps,
        () => setOpts({ removeOverlaps: !opts.removeOverlaps }),
        undefined,
        "Skip fill stitches hidden beneath objects on top to keep fabric soft and prevent needle breaks",
      ),
      toggle(
        "Show hidden stitching",
        s.showHidden,
        () => s.set({ showHidden: !s.showHidden }),
        undefined,
        "Mark on the canvas the stitching left out under objects on top — works while Remove hidden stitching is on",
      ),
      {
        label: "Clean up tiny objects",
        hint: "Remove tiny leftover specks and empty shapes that won't stitch cleanly",
        run: () => {
          const n = cleanupDocument(s.commit, s.doc);
          s.toast(n ? `Removed ${n} tiny or empty object${n > 1 ? "s" : ""}` : "Nothing to clean up — no tiny or empty objects found");
        },
      },
      {
        label: "Reduce stitch count…",
        icon: Gauge,
        run: () => {
          setSmartEditOpeningTool("reduce");
          s.setDialog("smartedit");
        },
        disabled: !s.doc.objects.some((o) => o.stitch.type === "fill" || o.stitch.type === "satin" || o.stitch.type === "applique"),
        hint: "Make dense fills and satins sparser and preview the exact stitch saving before applying it",
        disabledHint: "Add a fill, satin or appliqué object first",
      },
      {
        label: "Fix tiny objects…",
        icon: Scaling,
        run: () => {
          setSmartEditOpeningTool("tiny");
          s.setDialog("smartedit");
        },
        disabled: !s.doc.objects.length,
        hint: "Enlarge objects too small to stitch cleanly about their centres, or remove empty shapes",
        disabledHint: "Draw or open a design first",
      },
      {
        label: "Cap design mode…",
        icon: Ruler,
        run: () => {
          setSmartEditOpeningTool("cap");
          s.setDialog("smartedit");
        },
        disabled: !hasSel,
        hint: "Pre-distort selected shapes for the curved crown of a cap and adjust them for pile",
        disabledHint: "Select the objects to compensate first",
      },
      { label: "Troubleshoot", run: () => showIssues(), hint: "Open the Issues tab to review and fix anything that could sew poorly" },
    ],
    Threads: [
      {
        label: "Machine, hoop & needles…",
        icon: Spool,
        run: () => s.setDialog("needles"),
        hint: "Choose your machine, the hoop on it and the colour in each needle, then sew the selected parts with a needle",
      },
      { label: "Thread colours…", icon: Spool, run: () => s.setDialog("threads"), hint: "Manage design threads, pick real brand spools and track My threads" },
      {
        label: "Select the active thread's objects",
        icon: Spool,
        hint: "Select every object sewn in the active thread colour — the same as clicking its swatch on the desktop or its crosshair in Thread colours",
        disabled: !s.activeThread,
        disabledHint: "Set the active thread first — focus a colour in Properties ▸ Object",
        run: () => {
          const id = s.activeThread;
          if (!id) return;
          if (!selectThreadObjects(id)) return s.toast("No objects use this thread", "info");
        },
      },
      "-",
      {
        label: "Fit design to My threads",
        hint: "Map every design colour to the closest spool in your personal thread stash",
        run: async () => {
          const r = await fitThreads({ kind: "mine" });
          if (!r) return s.toast("No spools in My threads yet — add the spools you own in Thread colours ▸ My threads, then fit again", "info");
          s.toast(
            `Fitted ${r.fitted} thread${r.fitted === 1 ? "" : "s"} to your spools${r.shared ? ` · ${r.shared} sharing a spool` : ""}${r.far.length ? ` · ${r.far.length} without a close spool` : ""}`,
            r.far.length ? "info" : "success",
          );
        },
      },
      {
        label: "Revert fitted colours",
        hint: "Restore threads back to their original colours before fitting to spools",
        disabledHint: "No threads have been fitted to spools yet",
        run: () => {
          const n = revertFit();
          s.toast(n ? `Restored ${n} thread${n === 1 ? "" : "s"} to original colours` : "No fitted threads to revert");
        },
        disabled: !Object.keys(s.doc.threadSources ?? {}).length,
      },
      {
        label: `Match all to ${chartLabel(lastChart())}`,
        hint: "Snap every design colour to the closest spool in your last-used thread chart",
        run: async () => {
          const n = await matchAll(lastChart());
          s.toast(`Matched ${n} thread${n === 1 ? "" : "s"} to ${chartLabel(lastChart())}`, "success");
        },
      },
      "-",
      {
        label: `Merge similar colours (ΔE < ${mergeTolerance()})`,
        run: mergeSimilarColours,
        hint: "Combine nearly identical thread colours into one spool (adjust tolerance in Thread colours)",
      },
      {
        label: "Remove unused threads",
        hint: "Delete palette entries that no object is currently using",
        run: () => {
          const n = removeUnused();
          s.toast(n ? `Removed ${n} unused thread${n === 1 ? "" : "s"}` : "Every thread is in use");
        },
      },
      { label: "Sort threads by sew order", run: sortBySewOrder, hint: "Order the thread palette to match the sequence colours are stitched" },
      "-",
      {
        label: "Palette",
        sub: [
          {
            label: "Import thread palette (.gpl)…",
            hint: "Add colours from a .gpl thread palette file to this design",
            run: async () => {
              const n = await importPalette();
              if (n > 0) s.toast(`Added ${n} thread${n === 1 ? "" : "s"}`, "success");
            },
          },
        ],
      },
      {
        label: "Thread list",
        sub: [
          {
            label: "Apply thread list (TXT, COL, EDR, INF)…",
            hint: "Restore real colours to a stitch file (such as DST or EXP) from its companion colour list",
            run: chooseThreadList,
          },
        ],
      },
    ],
    View: [
      mode("vector", "Vector view", "1", "Clean shapes and outlines for drawing and node editing"),
      mode("stitch", "Stitch view", "2", "Individual stitch lines, needle points and stitch direction"),
      mode("realistic", "Realistic view", "3", "Simulated thread sheen, depth and fabric weave"),
      {
        label: "Finished piece",
        kbd: "4",
        run: () => s.set({ finished: !s.finished }),
        checked: s.finished,
        hint: "Preview the piece as it comes out of the hoop — jump threads snipped and basting removed",
      },
      "-",
      {
        label: "Show",
        sub: [
          toggle(
            "Jump stitches",
            s.showJumps,
            () => s.set({ showJumps: !s.showJumps }),
            undefined,
            "Show dashed lines where the needle travels between objects, and where the machine cuts — click a jump to choose Trim, Jump or Sew",
          ),
          toggle(
            "Start and end points",
            s.showPins,
            () => s.set({ showPins: !s.showPins }),
            undefined,
            "Show where every object starts and ends, numbered in sewing order — click a pin to select its object, drag it to move the start or end",
          ),
          toggle("Underlay", s.showUnderlay, () => s.set({ showUnderlay: !s.showUnderlay }), undefined, "Show foundation underlay stitches in Stitch view"),
          toggle("Grid", s.showGrid, () => s.set({ showGrid: !s.showGrid }), undefined, "Show a millimetre measurement grid over the hoop"),
          toggle(
            "Fabric in the hoop",
            s.fabricAll,
            () => s.set({ fabricAll: !s.fabricAll }),
            undefined,
            "Fill the hoop with the fabric colour in Vector and Stitch view — turn off to show the hoop as an outline only",
          ),
          {
            label: "Grid spacing",
            sub: [
              { label: "Automatic (5 / 10 mm)", run: () => s.set({ gridStep: 0, showGrid: true }), checked: !s.gridStep },
              ...[1, 2, 2.5, 5, 10].map((g): MenuItem => ({ label: `${g} mm`, run: () => s.set({ gridStep: g, showGrid: true }), checked: s.gridStep === g })),
              ...(s.gridStep && ![1, 2, 2.5, 5, 10].includes(s.gridStep)
                ? [
                    {
                      label: `${s.gridStep} mm (cross stitch cells)`,
                      checked: true,
                      disabled: true,
                      hint: "Set by the cross stitch grid — choose another spacing to change it",
                    } as MenuItem,
                  ]
                : []),
            ],
          },
          toggle(
            "Density map",
            s.showDensity,
            () => s.set({ showDensity: !s.showDensity }),
            "⇧D",
            "Heat map highlighting where stitches pile up too densely or leave gaps",
          ),
        ],
      },
      {
        label: "Stitch colours",
        sub: [
          ...STITCH_COLORS.map((c): MenuItem => ({
            label: c.label,
            hint: c.title,
            run: () => s.set({ stitchColors: c.id }),
            checked: s.stitchColors === c.id,
          })),
          "-",
          {
            label: "Only the active colour",
            hint: "Dim every other colour so you can inspect one thread at a time",
            disabledHint: "Click a thread swatch, or focus a colour in Properties ▸ Object, first",
            run: () => s.set({ colorFocus: !s.colorFocus }),
            checked: s.colorFocus,
            disabled: !s.activeThread,
          },
        ],
      },
      {
        label: "Snapping",
        sub: [
          toggle(
            "Smart guides",
            s.smartGuides,
            () => s.set({ smartGuides: !s.smartGuides }),
            undefined,
            `Snap objects to edges, centres and the hoop while dragging (hold ${ctrlName} to bypass)`,
          ),
          toggle(
            "Snap to points",
            s.prefs.snapPoints,
            () => s.setPrefs({ snapPoints: !s.prefs.snapPoints }),
            undefined,
            `Snap Pen and Node points onto existing points (hold ${ctrlName} to bypass)`,
          ),
        ],
      },
      "-",
      ...zoomMenu(),
      "-",
      {
        label: playerOpen ? "Close the stitch-out player" : "Stitch-out player",
        icon: StitchOut,
        checked: playerOpen,
        run: () => (playerOpen ? closePlayer() : openPlayer()),
        disabled: noStitches,
        disabledHint: "Add stitches to preview the stitch-out",
        hint: "A timeline of the colour blocks and their objects — watch the machine sew the design and follow the needle",
      },
      {
        label: "Record stitch-out video",
        icon: Video,
        run: () => void recordVideo(),
        disabled: noStitches,
        disabledHint: "Add stitches to record a stitch-out video",
        hint: "Record the stitch-out from the start at the player's speed and save it as a WebM or MP4 video",
      },
      {
        label: "Follow the needle",
        icon: FollowNeedle,
        checked: s.anim.follow,
        run: () => s.set({ anim: { ...s.anim, follow: !s.anim.follow } }),
        disabled: noStitches,
        disabledHint: "Add stitches to follow the stitch-out",
        hint: "Keep the needle in view on the canvas while the stitch-out plays",
      },
      {
        label: "Playback speed",
        icon: Gauge,
        disabled: noStitches,
        disabledHint: "Add stitches to set the stitch-out speed",
        hint: "Stitches per second the stitch-out plays and records at",
        sub: SPEEDS.map((v): MenuItem => ({
          label: speedLabel(v),
          checked: s.anim.speed === v,
          run: () => s.set({ anim: { ...s.anim, speed: v } }),
        })),
      },
      {
        label: "Stitch-out: to the start",
        icon: StitchOut,
        run: () => seek(0),
        disabled: noStitches,
        disabledHint: "Add stitches to move the stitch-out",
        hint: "Open the player at the first stitch",
      },
      {
        label: "Stitch-out: to the end",
        icon: StitchOut,
        run: () => seek(Infinity),
        disabled: noStitches,
        disabledHint: "Add stitches to move the stitch-out",
        hint: "Open the player with the whole design sewn and the needle at the end",
      },
      "-",
      { label: "Panels", sub: panels },
      {
        label: "Theme",
        sub: [
          { label: "Light", run: () => s.setTheme("light"), checked: s.theme === "light" },
          { label: "Dark", run: () => s.setTheme("dark"), checked: s.theme === "dark" },
        ],
      },
      toggle(
        "Shortcut hints",
        s.prefs.hints,
        () => s.setPrefs({ hints: !s.prefs.hints }),
        undefined,
        "Show the live mouse and keyboard hint bar along the bottom",
      ),
    ],
    Tools: [
      tool("select", "Select", "V", "Select, move, resize, rotate and skew objects"),
      tool("pan", "Pan", "H", "Drag to move around the canvas (or hold Space with any tool)"),
      tool("ruler", "Ruler", "M", "Drag between any two points to measure distance and angle in mm"),
      tool("node", "Edit nodes", "A", "Reshape outlines by moving, adding, deleting or smoothing points"),
      "-",
      tool("pen", "Pen", "P", "Draw precise lines and shapes — click for corners, drag for curves"),
      tool("curve", "Curvature", "U", "Click points and the path curves smoothly through them — double-click a point for a corner"),
      tool("freehand", "Freehand", "F", "Sketch naturally by hand with automatic curve smoothing"),
      tool("satin", "Satin column", "S", "Draw a satin border along a path; scroll or press [ ] for width"),
      tool("rect", "Shape", "R", "Draw rectangles, polygons, stars, hearts, arrows, gears and more — pick the shape in the context bar"),
      tool("ellipse", "Ellipse", "E", "Draw ellipses (hold Shift for a circle)"),
      tool("text", "Lettering", "T", "Click to add text in stitched embroidery fonts or regular fonts"),
      "-",
      tool("gradient", "Gradient", "G", "Drag across a fill for colour gradients, shading or two-colour blends"),
      tool("guides", "Stitch direction", "D", "Draw guide bars across a satin column or fill to steer its stitch angle"),
      tool("builder", "Shape builder", "B", "Drag across overlapping shapes to merge regions, or hold Alt to delete"),
    ],
    Help: [
      {
        label: "Docs",
        icon: BookOpen,
        kbd: "F1",
        run: () => s.setDialog("docs"),
        hint: "Read the guide that ships with Your Embroidery Software: getting started, every tool, stitch types, lettering, export and more",
      },
      { label: "Command palette…", kbd: `${mod}K`, run: () => s.setDialog("palette"), hint: "Search and run any menu command by typing a few letters" },
      { label: "Keyboard shortcuts", kbd: "?", run: () => s.setDialog("shortcuts"), hint: "View all keyboard and mouse shortcuts on one page" },
      {
        label: "Check for updates…",
        icon: Download,
        run: () => s.setDialog("updates"),
        hint: "Look for a newer build of Your Embroidery Software and download it",
      },
      {
        label: "Ink/Stitch documentation",
        run: () => void openExternal("https://inkstitch.org/docs/"),
        hint: "Open the external Ink/Stitch stitch-method reference in your browser",
      },
      "-",
      { label: "Licences…", run: () => s.setDialog("licenses"), hint: "Inspect open-source and font licences included in Your Embroidery Software" },
      { label: "About Your Embroidery Software", run: () => s.setDialog("about"), hint: "Version, credits and open-source details" },
    ],
  };
}

/** Every runnable command with its menu path (for the command palette). */
export function flattenMenus(menus: Record<string, MenuItem[]>): { path: string[]; item: MenuEntry }[] {
  return flattenMenuTree(menus)
    .filter((entry) => !!entry.item.run)
    .map((entry) => ({ path: entry.path, item: entry.item as MenuEntry }));
}

/** The canvas's right-click menu: the commands for what was clicked, taken from the menus. */
export function contextMenu(onObject: boolean): MenuItem[] {
  const menus = buildMenus();
  const find = (menu: string, ...labels: string[]): MenuItem[] => {
    const out: MenuItem[] = [];
    for (const label of labels) {
      const it = menus[menu]?.find((x) => x !== "-" && x.label === label);
      if (it) out.push(it);
    }
    return out;
  };
  if (!onObject)
    return [
      ...find("Edit", "Paste", "Paste in place"),
      "-",
      ...find("Edit", "Select all"),
      "-",
      ...find("Object", "Show all", "Unlock all"),
      "-",
      ...find("View", "Fit hoop", "Fit design"),
      "-",
      ...find("File", "Add reference picture…", "Auto-digitize picture…"),
    ];
  const after = lastInOrder(useStore.getState().selection);
  return [
    ...find("Edit", "Cut", "Copy", "Paste", "Duplicate", "Delete"),
    "-",
    ...find("Object", "Stitch order", "Align", "Rotate", "Mirror horizontally", "Mirror vertically"),
    ...(after
      ? ([{ label: "After it", hint: "Choose how the thread gets to the next object sewn: automatic, trim, jump or sew", sub: linkMenu(after) }] as MenuItem[])
      : []),
    "-",
    ...find("Object", "Group", "Ungroup", "Hide", "Lock"),
    "-",
    ...find("Edit", "Select same", "Stitch properties"),
    "-",
    ...find("Path", "Convert"),
  ];
}
