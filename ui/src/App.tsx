import { copyProperties, groupSelection, pasteProperties, ungroupSelection } from "./lib/arrange";
import { applySplitDraft, clearSplit, undoSplitLine } from "./components/SplitTool";
import { hideSelection, lockSelection, orderSelection, showAll, unlockAll } from "./lib/arrange";
import { DensityLegend } from "./components/DensityPanel";
import { is2D, removeNodes, selectedGradient } from "./lib/gradient";
import { TextEditorOverlay } from "./components/Lettering";
import { StartScreen } from "./components/StartScreen";
import { Mountain, PenTool, Scissors, Type, Upload } from "lucide-react";
import { Digitize } from "./icons/stitch";
import { FluentProvider } from "@fluentui/react-components";
import { useEffect, useMemo } from "react";
import { Canvas } from "./canvas/Canvas";
import { BottomBar } from "./components/BottomBar";
import { StitchOutPanel, seek, stepBlock, stepStitch } from "./components/StitchOut";
import { ContextBar, TitleBar, ToolRail } from "./components/Bars";
import { Dialogs } from "./components/Dialogs";
import { Workspace } from "./components/Panels";
import { NARROW_QUERY, togglePanels, useNarrow } from "./lib/panelActions";
import { isTauri } from "./lib/platform";
import { laterVersion } from "./lib/updates";
import { checkForUpdates } from "./lib/updateCheck";
import { MobileShell } from "./components/mobile/Shell";
import { MenuBar } from "./components/MenuBar";
import { importFile, newDesign, newDocument, nudge, openDocument, saveDocument, selectAll, cloneSelection } from "./lib/actions";
import { DesignTabs } from "./components/DesignTabs";
import { fit, KEY_ZOOM, zoomBy } from "./lib/zoom";
import { loadSample } from "./sample";
import { useStore } from "./store";
import { nodeToolKey } from "./lib/nodeActions";
import { referenceKey } from "./lib/references";
import { applyAccent } from "./lib/prefs";
import { applyFluentTheme, getFluentTheme } from "./lib/fluentTheme";
import { StatusHints } from "./components/StatusHints";
import { TooltipHost } from "./components/TooltipHost";
import type { Tool } from "./types";
import type { Layout } from "./lib/layout";
import { compoundSelection, joinSelection, releaseSelection } from "./lib/pathActions";
import { averageSelectedNodes } from "./lib/nodeActions";
import { pickLine, pickedLine } from "./lib/satinGuides";
import { orientationLines, removeOrientationLine } from "./lib/satinSides";
import { replaceObject } from "./lib/docEdit";
import { finishedPieceTitle, VIEW_MODE_OPTIONS } from "./components/viewModeOptions";

const TOOL_KEYS: Record<string, Tool> = {
  v: "select",
  a: "node",
  c: "cut",
  h: "pan",
  m: "ruler",
  p: "pen",
  u: "curve",
  f: "freehand",
  s: "satin",
  r: "rect",
  e: "ellipse",
  t: "text",
  g: "gradient",
  b: "builder",
  d: "guides",
  k: "split",
};

function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest("input,textarea,select,[contenteditable]")) return;
      const s = useStore.getState();
      // a dialog is open (the store's, or a panel's own, e.g. font info):
      // keys don't edit the design behind it. Saving still works, and undo in
      // the dialogs that edit the design themselves (threads, palette).
      if (s.dialog || document.querySelector(".backdrop")) {
        const k = e.key.toLowerCase();
        if (!(e.ctrlKey || e.metaKey)) return;
        if (k === "s") {
          e.preventDefault();
          void saveDocument(e.shiftKey);
        } else if ((k === "z" || k === "y") && (s.dialog === "threads" || s.dialog === "palette")) {
          e.preventDefault();
          if (k === "y" || e.shiftKey) s.redo();
          else s.undo();
        }
        return;
      }
      // a picture being adjusted, then the node tool's point selection
      if (referenceKey(e) || nodeToolKey(e)) {
        e.preventDefault();
        return;
      }
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      // the start screen has no design to edit: only its own shortcuts work
      if (s.home) {
        if (mod && k === "n") {
          e.preventDefault();
          newDocument();
        } else if (mod && k === "o") {
          e.preventDefault();
          void openDocument(true);
        } else if (mod && k === "s") {
          e.preventDefault();
        } else if (mod && k === ",") {
          e.preventDefault();
          s.openSettings();
        } else if (k === "?") {
          s.setDialog("shortcuts");
        }
        return;
      }
      if (mod && k === "g") {
        e.preventDefault();
        if (e.shiftKey) ungroupSelection();
        else groupSelection();
        return;
      }
      // path commands: join, average points, compound paths
      if (mod && (k === "j" || e.code === "KeyJ")) {
        e.preventDefault();
        if (e.altKey) averageSelectedNodes();
        else joinSelection();
        return;
      }
      // the key code as well, for layouts where Shift+8 is another character,
      // but not with AltGr: AltGr+8 types "[" on many European keyboards
      // (and reports Ctrl and Alt on Windows)
      if (mod && (k === "8" || (e.code === "Digit8" && !e.getModifierState?.("AltGraph")))) {
        e.preventDefault();
        if (e.altKey && e.shiftKey) releaseSelection();
        else compoundSelection();
        return;
      }
      if (mod && e.shiftKey && (k === "c" || k === "v")) {
        e.preventDefault();
        if (k === "c") copyProperties();
        else pasteProperties(false);
        return;
      }
      if (mod) {
        const map: Record<string, () => void> = {
          ",": () => s.openSettings(),
          "\\": togglePanels,
          "]": () => orderSelection(e.shiftKey ? "front" : "forward"),
          "}": () => orderSelection("front"),
          "[": () => orderSelection(e.shiftKey ? "back" : "backward"),
          "{": () => orderSelection("back"),
          "3": () => (e.altKey ? showAll() : hideSelection()),
          "2": () => (e.altKey ? unlockAll() : lockSelection()),
          k: () => s.setDialog("palette"),
          t: () => s.newTab(newDesign()),
          w: () => s.closeTab(s.activeTab),
          z: () => (e.shiftKey ? s.redo() : s.undo()),
          y: s.redo,
          d: s.duplicateSelection,
          a: selectAll,
          s: () => saveDocument(e.shiftKey),
          o: openDocument,
          i: importFile,
          e: () => s.setDialog("export"),
          p: () => s.setDialog(e.shiftKey ? "palette" : "production"),
          n: newDocument,
        };
        if (map[k]) {
          e.preventDefault();
          map[k]();
        }
        return;
      }
      // split into satins: Enter makes them, Backspace takes back a line, Esc clears
      if (s.tool === "split") {
        if (k === "enter") return (e.preventDefault(), applySplitDraft());
        if ((k === "delete" || k === "backspace") && undoSplitLine()) return e.preventDefault();
        if (k === "escape" && clearSplit()) return;
      }
      if (k === "delete" || k === "backspace") {
        if (s.tool === "gradient" && s.gradNodes.length) {
          const sg = selectedGradient();
          if (sg && is2D(sg.params.kind)) {
            if (!removeNodes(sg.group, s.gradNodes))
              s.toast(
                sg.params.kind === "mesh"
                  ? "Mesh edge points define the grid boundary and can't be deleted — select an inner point instead"
                  : "A gradient needs at least one colour point",
              );
            return;
          }
        }
        // stitch direction tool: the picked orientation line, not the satin
        if (s.tool === "guides") {
          const pl = pickedLine();
          const o = pl && s.doc.objects.find((x) => x.id === pl.id && !x.locked);
          if (pl && o && orientationLines(o).lines[pl.index]) {
            const next = removeOrientationLine(o, pl.index);
            s.commit((d) => replaceObject(d, o.id, next));
            pickLine(null);
            return;
          }
        }
        if (s.tool !== "pen" && s.tool !== "satin" && s.tool !== "curve") {
          if (s.selection.some((id) => s.doc.objects.some((o) => o.id === id && o.locked))) {
            s.toast("Nothing deleted — the selection includes locked objects. Unlock them in Layers first.", "info");
          } else {
            s.deleteSelection();
          }
        }
        return;
      }
      if (k === "escape") {
        // drawing with the pen, curvature or satin tool: Esc finishes the path (the canvas does that)
        if (s.drafting) return;
        if (s.tool === "gradient" && s.gradNodes.length) s.set({ gradNodes: [] });
        else if (s.anim.index != null) s.set({ anim: { ...s.anim, playing: false, index: null } });
        else if (s.tool !== "select") s.setTool("select");
        else s.select([]);
        return;
      }
      // the stitch-out player takes the arrows while it is open
      if (s.anim.index != null && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const dir = k === "arrowleft" ? -1 : k === "arrowright" ? 1 : 0;
        if (dir) return (e.preventDefault(), e.shiftKey ? stepBlock(dir) : stepStitch(dir));
        if (k === "home") return (e.preventDefault(), seek(0));
        if (k === "end") return (e.preventDefault(), seek(Infinity));
      }
      const step = e.shiftKey ? s.prefs.nudgeBig : s.prefs.nudge;
      if (k === "arrowleft") return (e.preventDefault(), nudge(-step, 0));
      if (k === "arrowright") return (e.preventDefault(), nudge(step, 0));
      if (k === "arrowup") return (e.preventDefault(), nudge(0, -step));
      if (k === "arrowdown") return (e.preventDefault(), nudge(0, step));
      if (k === "1") return s.setViewMode("vector");
      if (k === "2") return s.setViewMode("stitch");
      if (k === "3") return s.setViewMode("realistic");
      if (k === "4") return s.set({ finished: !s.finished });
      if (k === "0" || k === ")") return fit(e.shiftKey ? "design" : "hoop");
      if (k === "?") return s.setDialog("shortcuts");
      if (k === "f1") return (e.preventDefault(), s.setDialog("docs"));
      if ((k === "d" || e.code === "KeyD") && e.altKey) return (e.preventDefault(), cloneSelection());
      if (k === "d" && e.shiftKey) return s.set({ showDensity: !s.showDensity });
      if (k === "+" || k === "=") return zoomBy(KEY_ZOOM);
      if (k === "-") return zoomBy(1 / KEY_ZOOM);
      if (TOOL_KEYS[k] && !e.altKey) {
        if (k === "t") s.setTool("text");
        else s.setTool(TOOL_KEYS[k]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}

export function ViewModes() {
  const mode = useStore((s) => s.viewMode);
  const set = useStore((s) => s.setViewMode);
  const finished = useStore((s) => s.finished);
  return (
    <div className="viewmodes" role="group" aria-label="View mode">
      {VIEW_MODE_OPTIONS.map(({ id, number, label, icon: Icon, hint }) => (
        <button
          key={id}
          className={`icon-btn ${mode === id ? "on" : ""}`}
          aria-label={label}
          aria-pressed={mode === id}
          title={`${label} (${number}) — ${hint}`}
          onClick={() => set(id)}
        >
          <Icon size={15} />
        </button>
      ))}
      <span className="vsep" />
      <button
        className={`icon-btn ${finished ? "on" : ""}`}
        title={finishedPieceTitle(mode)}
        aria-pressed={finished}
        disabled={mode === "vector"}
        onClick={() => useStore.getState().set({ finished: !finished })}
      >
        <Scissors size={15} />
      </button>
    </div>
  );
}

export function EmptyHint() {
  const n = useStore((s) => s.doc.objects.length);
  // with a drawing tool picked, the canvas stays blank: the cards would sit where you draw
  const picking = useStore((s) => s.tool === "select");
  const setDialog = useStore((s) => s.setDialog);
  const narrow = useNarrow();
  if (n || !picking) return null;
  return (
    <div className="empty-hint">
      <div className="empty-title">Start a design</div>
      {/* a phone hides the canvas tools menu while this hint is up, so it starts from the cards */}
      <div className="empty-lede">
        {narrow
          ? "Start from a picture, an embroidery file or a drawing — or drop a file here."
          : "Draw with the tools on the left, or drop an SVG, image or embroidery file here."}
      </div>
      <div className="cards">
        {narrow && (
          <button className="card" onClick={() => useStore.getState().setTool("pen")}>
            <PenTool size={18} />
            <b>Draw</b>Sketch a path with the pen — the other tools are then in the canvas menu beside the zoom.
          </button>
        )}
        <button className="card" onClick={() => setDialog("digitize")}>
          <Digitize size={18} />
          <b>Auto-digitize</b>Turn a logo or picture into stitches.
        </button>
        <button className="card" onClick={() => void importFile()}>
          <Upload size={18} />
          <b>Import</b>Open an SVG or embroidery file (PES, DST, JEF, EXP, VP3…).
        </button>
        <button className="card" onClick={() => useStore.getState().setTool("text")}>
          <Type size={18} />
          <b>Lettering</b>Add text with stitched embroidery fonts or regular fonts, straight or curved.
        </button>
        <button className="card" onClick={loadSample}>
          <Mountain size={18} />
          <b>Sample</b>Open the mountain badge demo.
        </button>
      </div>
    </div>
  );
}

export function PlanningIndicator() {
  const planning = useStore((s) => s.planning);
  const err = useStore((s) => s.planError);
  if (err)
    return (
      <div className="planning error" role="alert" title="The stitch preview may be out of date — undo your last edit or check the Issues tab">
        Could not update stitches: {err}
      </div>
    );
  if (!planning) return null;
  return (
    <div className="planning" role="status" aria-live="polite">
      <span className="dot-pulse" /> Generating stitches…
    </div>
  );
}

export function Toasts() {
  const toasts = useStore((s) => s.toasts);
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.kind ?? ""}`}>
          {t.text}
        </div>
      ))}
    </div>
  );
}

export default function App() {
  const theme = useStore((s) => s.theme);
  const showTabs = useStore((s) => s.tabs.length > 1);
  const home = useStore((s) => s.home);
  useShortcuts();
  const accent = useStore((s) => s.prefs.accent);
  const fluentTheme = useMemo(() => getFluentTheme(theme, accent), [theme, accent]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    applyAccent(accent, theme);
    applyFluentTheme(theme, accent);
  }, [theme, accent]);
  // A phone or a small tablet: the canvas keeps the width and the side panels
  // open over it. The widths chosen on a wide window come back when it widens.
  useEffect(() => {
    const mq = window.matchMedia(NARROW_QUERY);
    let wide: Partial<Layout> | null = null;
    const narrow = () => {
      const st = useStore.getState();
      if (!mq.matches) {
        if (wide) st.setLayout(wide);
        wide = null;
        return;
      }
      if (!st.layout.showOutline && !st.layout.showInspector) return;
      wide = { showOutline: st.layout.showOutline, showInspector: st.layout.showInspector };
      st.setLayout({ showOutline: false, showInspector: false }, false);
    };
    narrow();
    mq.addEventListener("change", narrow);
    return () => mq.removeEventListener("change", narrow);
  }, []);
  // A packaged app looks for a newer build shortly after it starts, and again
  // every few hours (a designer leaves Yes open all day); a page in a browser
  // is already the newest build. Help ▸ Check for updates… does the same on
  // demand, and a version answered "Later" is not offered again.
  useEffect(() => {
    if (!isTauri) return;
    let cancelled = false;
    const look = async () => {
      try {
        const { release } = await checkForUpdates();
        const state = useStore.getState();
        if (cancelled || !release || release.version === laterVersion() || state.dialog) return;
        state.setDialog("updates");
      } catch {
        // offline, or the server has no builds yet: the menu item says so
      }
    };
    const first = setTimeout(() => void look(), 4000);
    const again = setInterval(() => void look(), 3 * 60 * 60 * 1000);
    return () => {
      cancelled = true;
      clearTimeout(first);
      clearInterval(again);
    };
  }, []);
  // A phone gets the shell made for a finger and a pen around the same
  // canvas; a wide window keeps the desktop workspace.
  const narrow = useNarrow();
  const stage = (
    <div className="mstage">
      <Canvas />
      <TextEditorOverlay />
      {!narrow && <ViewModes />}
      <DensityLegend />
      <PlanningIndicator />
      <EmptyHint />
    </div>
  );
  return (
    <FluentProvider theme={fluentTheme} style={{ height: "100%" }}>
      {home ? (
        <div className="app start-app">
          <StartScreen />
          <Dialogs />
          <Toasts />
          <TooltipHost />
        </div>
      ) : narrow ? (
        <div className="app mobile">
          <MobileShell
            canvas={
              <>
                {stage}
                <StitchOutPanel />
              </>
            }
          />
          <Dialogs />
          <Toasts />
          <TooltipHost />
        </div>
      ) : (
        <div className="app">
          <MenuBar />
          <TitleBar />
          {showTabs && <DesignTabs />}
          <ContextBar />
          <Workspace
            rail={<ToolRail />}
            center={
              <div className="center">
                {stage}
                <StitchOutPanel />
                <BottomBar />
              </div>
            }
          />
          <StatusHints />
          <Dialogs />
          <Toasts />
          <TooltipHost />
        </div>
      )}
    </FluentProvider>
  );
}
