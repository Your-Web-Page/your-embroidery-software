import { ArrowUpFromSquare as Upload, Pencil as PenTool, Scissors, Text as Type } from "@gravity-ui/icons";
import { copyProperties, groupSelection, pasteProperties, ungroupSelection } from "./lib/arrange";
import { hideSelection, lockSelection, orderSelection, showAll, unlockAll } from "./lib/arrange";
import { DensityLegend } from "./components/DensityPanel";
import { is2D, removeNodes, selectedGradient } from "./lib/gradient";
import { TextEditorOverlay } from "./components/Lettering";
import { StartScreen } from "./components/StartScreen";
import { Digitize } from "./icons/stitch";
import { useEffect } from "react";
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
import { Btn } from "./components/ui";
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
    <div
      className="absolute top-3.5 right-3.5 flex items-center gap-1 rounded-[var(--r-full)] border border-[var(--border)] bg-[var(--bg-3)] p-1 text-[var(--text)] shadow-[var(--shadow-sm)]"
      role="group"
      aria-label="View mode"
    >
      {VIEW_MODE_OPTIONS.map(({ id, number, label, icon: Icon, hint }) => (
        <Btn
          key={id}
          variant={mode === id ? "primary" : "subtle"}
          size="small"
          iconOnly
          aria-label={label}
          aria-pressed={mode === id}
          title={`${label} (${number}) — ${hint}`}
          onClick={() => set(id)}
        >
          <Icon width={15} height={15} />
        </Btn>
      ))}
      <span className="h-4 w-px bg-[var(--border)]" />
      <Btn
        variant={finished ? "primary" : "subtle"}
        size="small"
        iconOnly
        aria-label="Finished piece"
        title={finishedPieceTitle(mode)}
        aria-pressed={finished}
        disabled={mode === "vector"}
        onClick={() => useStore.getState().set({ finished: !finished })}
      >
        <Scissors width={15} height={15} />
      </Btn>
    </div>
  );
}

const emptyCard =
  "flex h-auto min-h-28 min-w-0 flex-[1_1_132px] flex-col items-start justify-start gap-1.5 whitespace-normal rounded-[var(--r-xl)] p-3 text-left text-[length:var(--fs-sm)] shadow-[var(--shadow-sm)] max-w-[calc(var(--sp-unit)*41)] max-[860px]:flex-[1_1_140px]";

export function EmptyHint() {
  const n = useStore((s) => s.doc.objects.length);
  // with a drawing tool picked, the canvas stays blank: the cards would sit where you draw
  const picking = useStore((s) => s.tool === "select");
  const setDialog = useStore((s) => s.setDialog);
  const narrow = useNarrow();
  if (n || !picking) return null;
  return (
    <div className="pointer-events-none absolute top-1/2 left-1/2 max-h-[calc(100%-16px)] w-[min(calc(100%-24px),660px)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto text-center text-[var(--muted)] [scrollbar-width:thin]">
      <div className="text-[length:var(--fs-3xl)] leading-[var(--lh-tight)] font-bold tracking-[var(--track-tight)] text-[var(--text)] [font-family:var(--display)]">
        Start a design
      </div>
      {/* a phone hides the canvas tools menu while this hint is up, so it starts from the cards */}
      <div className="mx-auto mt-1.5 max-w-[48ch] text-[length:var(--fs-md)] leading-[var(--lh-loose)] text-[var(--muted)]">
        {narrow
          ? "Start from a picture, an embroidery file or a drawing — or drop a file here."
          : "Draw with the tools on the left, or drop an SVG, image or embroidery file here."}
      </div>
      <div className="pointer-events-auto mt-6 flex flex-wrap justify-center gap-2.5">
        {narrow && (
          <Btn variant="secondary" className={emptyCard} onClick={() => useStore.getState().setTool("pen")}>
            <PenTool width={18} height={18} />
            <b>Draw</b>Sketch a path with the pen — the other tools are then in the Tools drawer at the bottom of the canvas.
          </Btn>
        )}
        <Btn variant="secondary" className={emptyCard} onClick={() => setDialog("digitize")}>
          <Digitize width={18} height={18} />
          <b>Auto-digitize</b>Turn a logo or picture into stitches.
        </Btn>
        <Btn variant="secondary" className={emptyCard} onClick={() => void importFile()}>
          <Upload width={18} height={18} />
          <b>Import</b>Open an SVG or embroidery file (PES, DST, JEF, EXP, VP3…).
        </Btn>
        <Btn variant="secondary" className={emptyCard} onClick={() => useStore.getState().setTool("text")}>
          <Type width={18} height={18} />
          <b>Lettering</b>Add text with stitched embroidery fonts or regular fonts, straight or curved.
        </Btn>
      </div>
    </div>
  );
}

export function PlanningIndicator() {
  const planning = useStore((s) => s.planning);
  const err = useStore((s) => s.planError);
  if (err)
    return (
      <div
        className="absolute top-3.5 left-3.5 flex items-center gap-2 rounded-[var(--r-lg)] border border-[var(--danger)] bg-[var(--bg-3)] px-2.5 py-1.5 text-[length:var(--fs-xs)] text-[var(--danger-text)] shadow-[var(--shadow-sm)]"
        role="alert"
        title="The stitch preview may be out of date — undo your last edit or check the Issues tab"
      >
        Could not update stitches: {err}
      </div>
    );
  if (!planning) return null;
  return (
    <div
      className="absolute top-3.5 left-3.5 flex items-center gap-2 rounded-[var(--r-lg)] border border-[var(--border)] bg-[var(--bg-3)] px-2.5 py-1.5 text-[length:var(--fs-xs)] text-[var(--muted)] shadow-[var(--shadow-sm)]"
      role="status"
      aria-live="polite"
    >
      <span className="size-[calc(var(--sp-unit)*1.75)] animate-pulse rounded-[var(--r-full)] bg-[var(--accent)]" /> Generating stitches…
    </div>
  );
}

export function Toasts() {
  const toasts = useStore((s) => s.toasts);
  return (
    <div
      className="pointer-events-none fixed bottom-[calc(var(--sp-unit)*24)] left-1/2 z-[90] flex max-w-[calc(100vw-16px)] -translate-x-1/2 flex-col items-center gap-1.5 max-[860px]:bottom-auto max-[860px]:top-[calc(var(--sp-unit)*32)]"
      aria-live="polite"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`rounded-[var(--r-lg)] border px-3.5 py-2 text-[length:var(--fs-md)] shadow-[var(--shadow)] ${
            t.kind === "error"
              ? "border-[var(--danger)] bg-[var(--danger)] text-[var(--danger-foreground)]"
              : t.kind === "success"
                ? "border-[var(--success)] bg-[var(--success)] text-[var(--success-foreground)]"
                : "border-[var(--border)] bg-[var(--inverse)] text-[var(--inverse-fg)]"
          }`}
        >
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
          <Toasts />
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
          <Toasts />
          <TooltipHost />
        </div>
      ) : (
        <div className="grid h-dvh w-full min-h-0 grid-cols-[minmax(0,1fr)] grid-rows-[44px_58px_auto_auto_minmax(0,1fr)_auto] overflow-hidden bg-[var(--bg)] px-3 pt-2.5 pb-1">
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
          <Toasts />
          <TooltipHost />
        </div>
      )}
    </>
  );
}
