import { ArrowUpFromSquare as Upload, Pencil as PenTool, Scissors, Text as Type } from "@gravity-ui/icons";
import { Alert, Button, Card, Separator, Spinner, Toast, Toolbar, toast as heroToast } from "@heroui/react";
import { copyProperties, groupSelection, pasteProperties, ungroupSelection } from "./lib/arrange";
import { hideSelection, lockSelection, orderSelection, showAll, unlockAll } from "./lib/arrange";
import { DensityLegend } from "./components/DensityPanel";
import { is2D, removeNodes, selectedGradient } from "./lib/gradient";
import { TextEditorOverlay } from "./components/Lettering";
import { StartScreen } from "./components/StartScreen";
import { Digitize } from "./icons/stitch";
import { useEffect, useRef } from "react";
import { applyTheme, watchSystemTheme } from "./lib/theme";
import { Canvas } from "./canvas/Canvas";
import { BottomBar } from "./components/BottomBar";
import { StitchOutPanel, seek, stepBlock, stepStitch } from "./components/StitchOut";
import { ContextBar, TitleBar, ToolRail } from "./components/Bars";
import { Dialogs } from "./components/Dialogs";
import { Workspace } from "./components/Panels";
import { COMPACT_PANELS_QUERY, togglePanels, useNarrow } from "./lib/panelActions";
import { overlayOpen } from "./lib/overlay";
import { isTauri } from "./lib/platform";
import { laterVersion } from "./lib/updates";
import { checkForUpdates } from "./lib/updateCheck";
import { MobileShell } from "./components/mobile/Shell";
import { MenuBar } from "./components/MenuBar";
import { importFile, newDocument, nudge, openDocument, saveDocument, selectAll, cloneSelection } from "./lib/actions";
import { DesignTabs } from "./components/DesignTabs";
import { fit, KEY_ZOOM, zoomBy } from "./lib/zoom";
import { useStore } from "./store";
import { nodeToolKey } from "./lib/nodeActions";
import { referenceKey } from "./lib/references";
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
};

function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest("input,textarea,select,[contenteditable]")) return;
      const s = useStore.getState();
      // a dialog, a menu or a phone sheet is open (the store's, or a panel's
      // own, e.g. font info): keys don't edit the design behind it. Saving
      // still works, and undo in the command palette. Menus and sheets close
      // on their own Escape.
      if (s.dialog || overlayOpen()) {
        const k = e.key.toLowerCase();
        if (!(e.ctrlKey || e.metaKey)) return;
        if (k === "s") {
          e.preventDefault();
          void saveDocument(e.shiftKey);
        } else if ((k === "z" || k === "y") && s.dialog === "palette") {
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
          t: () => newDocument(),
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
    <Toolbar
      isAttached
      aria-label="View mode"
      className="absolute top-3.5 right-3.5 gap-1"
    >
      {VIEW_MODE_OPTIONS.map(({ id, number, label, icon: Icon, hint }) => (
        <Button
          key={id}
          variant={mode === id ? "primary" : "ghost"}
          size="sm"
          isIconOnly
          aria-label={label}
          aria-pressed={mode === id}
          data-tip={`${label} (${number}) — ${hint}`}
          onPress={() => set(id)}
        >
          <Icon width={15} height={15} />
        </Button>
      ))}
      <Separator orientation="vertical" />
      <Button
        variant={finished ? "primary" : "ghost"}
        size="sm"
        isIconOnly
        aria-label="Finished piece"
        data-tip={finishedPieceTitle(mode)}
        aria-pressed={finished}
        isDisabled={mode === "vector"}
        onPress={() => useStore.getState().set({ finished: !finished })}
      >
        <Scissors width={15} height={15} />
      </Button>
    </Toolbar>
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
    <div className="pointer-events-none absolute top-1/2 left-1/2 max-h-[calc(100%-1rem)] w-[min(calc(100%-1.5rem),42rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto text-center text-muted">
      <div className="font-sans text-3xl font-bold tracking-tight text-foreground">Start a design</div>
      {/* a phone hides the canvas tools menu while this hint is up, so it starts from the cards */}
      <div className="mx-auto mt-1.5 max-w-[48ch] text-base leading-relaxed text-muted">
        {narrow
          ? "Start from a picture, an embroidery file or a drawing — or drop a file here."
          : "Draw with the tools on the left, or drop an SVG, image or embroidery file here."}
      </div>
      <div className="pointer-events-auto mt-6 grid grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))] gap-2.5">
        {narrow && (
          <Card className="text-left">
            <Button
              variant="ghost"
              className="flex h-full w-full flex-col items-start justify-start gap-1.5 whitespace-normal p-3 text-left"
              onPress={() => useStore.getState().setTool("pen")}
            >
              <PenTool width={18} height={18} />
              <span className="font-semibold text-foreground">Draw</span>
              <span className="text-xs text-muted">Sketch a path with the pen — other tools live in the drawer below.</span>
            </Button>
          </Card>
        )}
        <Card className="text-left">
          <Button
            variant="ghost"
            className="flex h-full w-full flex-col items-start justify-start gap-1.5 whitespace-normal p-3 text-left"
            onPress={() => setDialog("digitize")}
          >
            <Digitize width={18} height={18} />
            <span className="font-semibold text-foreground">Auto-digitize</span>
            <span className="text-xs text-muted">Turn a logo or picture into stitches.</span>
          </Button>
        </Card>
        <Card className="text-left">
          <Button
            variant="ghost"
            className="flex h-full w-full flex-col items-start justify-start gap-1.5 whitespace-normal p-3 text-left"
            onPress={() => void importFile()}
          >
            <Upload width={18} height={18} />
            <span className="font-semibold text-foreground">Import</span>
            <span className="text-xs text-muted">Open an SVG or embroidery file (PES, DST, JEF, EXP, VP3…).</span>
          </Button>
        </Card>
        <Card className="text-left">
          <Button
            variant="ghost"
            className="flex h-full w-full flex-col items-start justify-start gap-1.5 whitespace-normal p-3 text-left"
            onPress={() => useStore.getState().setTool("text")}
          >
            <Type width={18} height={18} />
            <span className="font-semibold text-foreground">Lettering</span>
            <span className="text-xs text-muted">Add text with stitched embroidery fonts or regular fonts, straight or curved.</span>
          </Button>
        </Card>
      </div>
    </div>
  );
}

export function PlanningIndicator() {
  const planning = useStore((s) => s.planning);
  const err = useStore((s) => s.planError);
  if (err)
    return (
      <div className="absolute top-3.5 left-3.5 max-w-[min(28rem,calc(100%-9rem))]">
        <Alert status="danger" data-tip="The stitch preview may be out of date — undo your last edit or check the Issues tab">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description className="text-xs">Could not update stitches: {err}</Alert.Description>
          </Alert.Content>
        </Alert>
      </div>
    );
  if (!planning) return null;
  return (
    <div className="absolute top-3.5 left-3.5">
      <Alert status="default" role="status" aria-live="polite" className="items-center py-2">
        <Spinner size="sm" />
        <Alert.Content>
          <Alert.Description className="text-xs">Generating stitches…</Alert.Description>
        </Alert.Content>
      </Alert>
    </div>
  );
}

export function Toasts({ placement = "bottom" }: { placement?: "top" | "bottom" }) {
  const toasts = useStore((s) => s.toasts);
  const seen = useRef(new Set<number>());
  useEffect(() => {
    for (const t of toasts) {
      if (seen.current.has(t.id)) continue;
      seen.current.add(t.id);
      if (t.kind === "error") heroToast.danger(t.text, { timeout: 6000 });
      else if (t.kind === "success") heroToast.success(t.text, { timeout: 3500 });
      else heroToast.info(t.text, { timeout: 3500 });
    }
  }, [toasts]);
  return <Toast.Provider placement={placement} />;
}

export default function App() {
  const theme = useStore((s) => s.theme);
  const showTabs = useStore((s) => s.tabs.length > 1);
  const home = useStore((s) => s.home);
  useShortcuts();
  useEffect(() => {
    applyTheme(theme);
    if (theme !== "system") return;
    return watchSystemTheme(() => applyTheme("system"));
  }, [theme]);
  // A phone has its own shell, and a compact desktop window needs the canvas
  // more than two docked columns. Hide the panels there; the edge tabs bring
  // them back. The widths chosen on a wide window return when it widens.
  useEffect(() => {
    let wide: Partial<Layout> | null = null;
    const compact = window.matchMedia(COMPACT_PANELS_QUERY);
    // A resize inside the same side must not close a panel just opened by hand:
    // only a crossing does anything.
    let last = !compact.matches;
    const fit = () => {
      if (compact.matches === last) return;
      last = compact.matches;
      const st = useStore.getState();
      if (!compact.matches) {
        if (wide) st.setLayout(wide);
        wide = null;
        return;
      }
      if (!st.layout.showOutline && !st.layout.showInspector) return;
      wide = { showOutline: st.layout.showOutline, showInspector: st.layout.showInspector };
      st.setLayout({ showOutline: false, showInspector: false }, false);
    };
    fit();
    compact.addEventListener("change", fit);
    window.addEventListener("resize", fit);
    return () => {
      compact.removeEventListener("change", fit);
      window.removeEventListener("resize", fit);
    };
  }, []);
  // A packaged app looks for a newer build shortly after it starts, and again
  // every few hours (a designer leaves Yes open all day); a page in a browser
  // is already the newest build the server serves. Help ▸ Check for updates…
  // does the same on demand, and a version answered "Later" is not offered
  // again.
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
  const emptyHint = useStore((s) => s.doc.objects.length === 0 && s.tool === "select");
  const stage = (
    <div className="relative grid min-h-0 min-w-0 [container-type:inline-size]">
      <Canvas />
      <TextEditorOverlay />
      {!narrow && !emptyHint && <ViewModes />}
      <DensityLegend />
      <PlanningIndicator />
      <EmptyHint />
    </div>
  );
  return (
    <>
      {home ? (
        <div className="flex h-dvh w-full min-h-0 flex-col overflow-hidden bg-[var(--bg)] max-[860px]:pt-[env(safe-area-inset-top)] max-[860px]:pr-[env(safe-area-inset-right)] max-[860px]:pb-[env(safe-area-inset-bottom)] max-[860px]:pl-[env(safe-area-inset-left)]">
          <StartScreen />
          <Dialogs />
          <Toasts placement="top" />
          <TooltipHost />
        </div>
      ) : narrow ? (
        <div className="grid h-dvh w-full min-h-0 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] overflow-hidden pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)]">
          <MobileShell
            canvas={
              <>
                {stage}
                <StitchOutPanel />
              </>
            }
          />
          <Dialogs />
          <Toasts placement="top" />
          <TooltipHost />
        </div>
      ) : (
        <div className="grid h-dvh w-full min-h-0 grid-cols-[minmax(0,1fr)] grid-rows-[44px_auto_auto_auto_minmax(0,1fr)_auto] overflow-hidden bg-[var(--bg)]">
          <MenuBar />
          <TitleBar />
          {showTabs && (
            <div className="row-start-3 min-h-0">
              <DesignTabs />
            </div>
          )}
          <ContextBar />
          <div className="row-start-5 grid min-h-0 min-w-0 grid-rows-[minmax(0,1fr)]">
            <Workspace
              rail={<ToolRail />}
              center={
                <div className="grid min-h-0 min-w-0 grid-rows-[minmax(0,1fr)_auto_56px]">
                  {stage}
                  <StitchOutPanel />
                  <BottomBar />
                </div>
              }
            />
          </div>
          <StatusHints />
          <Dialogs />
          <Toasts placement="top" />
          <TooltipHost />
        </div>
      )}
    </>
  );
}
