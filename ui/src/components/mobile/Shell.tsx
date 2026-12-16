// The phone's workspace, built around the same canvas and store as the desktop
// app: the design's name, undo and save along the top; the tool's options under
// it; the canvas; and the panels on a task bar within reach of the thumb. The
// sheets are the desktop's own panels, so every setting and command is the one
// the desktop has.
//
//   top     menu, the designs drawer (from the name), undo, redo, save and export
//   options the desktop's context bar: the settings of the tool in hand, and
//           Delete while something is selected
//   canvas  the hoop and the design, with the zoom pill, its tool button, its
//           view menu and the size readout
//   task    Layers, Properties and History, as floating panels
//
// The tools are a drawer opened from the tool button beside the zoom pill (its
// icon is the tool in hand): the desktop's rail would take a tenth of a phone's
// width for good, and its tools with alternatives needed a long press. The
// smaller menu beside it holds the three view modes and Finished piece. The
// desktop shell (menu bar, rails, docked panels,
// bottom bar) is not mounted on a phone; dialogs are the desktop's own, full
// screen.
import {
  ArrowUturnCcwLeft as Undo2,
  ArrowUturnCwRight as Redo2,
  Bars as Menu,
  ChevronDown,
  ClockArrowRotateLeft as History,
  FileArrowDown as FileDown,
  FloppyDisk as Save,
  Layers,
  Sliders as SlidersHorizontal,
  TrashBin as Trash2,
} from "@gravity-ui/icons";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { saveDocument } from "../../lib/actions";
import { useAndroidBack } from "../../lib/androidBack";
import { useHold } from "../../lib/useHold";
import { useStore } from "../../store";
import { ContextBar } from "../Bars";
import { useSelectedTextGroup } from "../Lettering";
import { buildMenus } from "../menuModel";
import { Btn, Dialog } from "../ui";
import { ThemeButton } from "../ThemeButton";
import { useWindowTitle } from "../WindowControls";
import { CommandSheet } from "./CommandSheet";
import { DocumentsSheet } from "./DocumentsSheet";
import { PanelDeck, type PanelName } from "./PanelDeck";
import { ToolsSheet } from "./ToolsSheet";
import { TOOL_INFO } from "./tools";
import { SizeReadout, ZoomPill } from "./ZoomPill";

type Sheet = "commands" | "designs" | "tools" | null;

export function MobileShell({ canvas }: { canvas: ReactNode }) {
  const doc = useStore((s) => s.doc);
  const saved = useStore((s) => s.saved);
  const dialog = useStore((s) => s.dialog);
  const past = useStore((s) => s.past.length);
  const future = useStore((s) => s.future.length);
  const selection = useStore((s) => s.selection.length);
  // a locked object in the selection: Delete cannot remove the whole selection
  const selectionLocked = useStore((s) => {
    if (!s.selection.length) return false;
    const objects = new Map(s.doc.objects.map((o) => [o.id, o]));
    return s.selection.some((id) => objects.get(id)?.locked);
  });
  const tool = useStore((s) => s.tool);
  const textGroup = useSelectedTextGroup();
  const selectedName = useStore((s) => (s.selection.length === 1 ? (s.doc.objects.find((o) => o.id === s.selection[0])?.name ?? "") : ""));
  // the same precedence as ContextBar: a tool's own options win over the selection
  const hasToolToolbar = tool !== "select" && tool !== "pan" && tool !== "ruler" && tool !== "ellipse" && tool !== "text";
  const toolBarLabel = hasToolToolbar ? `${TOOL_INFO[tool].label} options` : textGroup ? "Lettering options" : "";
  const optionsLabel = toolBarLabel || (selectedName ? `${selectedName} options` : selection > 1 ? "Selection options" : "Options");
  // tool options and the empty hint stay inline and wrap; object menus fold into the button only when they overflow
  const forceInline = hasToolToolbar || selection === 0;
  const [sheet, setSheet] = useState<Sheet>(null);
  const [panel, setPanel] = useState<PanelName | null>(null);
  const [optionsOpen, setOptionsOpen] = useState(false);
  // the inline options stay in the bar while they fit; only an overflow folds them into the dialog
  const shellRef = useRef<HTMLDivElement>(null);
  const optionsBar = useRef<HTMLDivElement>(null);
  const taskBar = useRef<HTMLElement>(null);
  const [inlineFits, setInlineFits] = useState(true);
  const optionsCollapsed = !forceInline && !inlineFits;
  // the panels use the real bar heights, so a wrapped tool bar or task bar never overlaps them
  useLayoutEffect(() => {
    const bar = optionsBar.current;
    const nav = taskBar.current;
    const shell = shellRef.current;
    if (!shell) return;
    const publish = () => {
      if (bar) shell.style.setProperty("--mopts-h", `${Math.ceil(bar.getBoundingClientRect().height)}px`);
      if (nav) shell.style.setProperty("--mtask-h", `${Math.ceil(nav.getBoundingClientRect().height)}px`);
    };
    publish();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(publish) : null;
    if (bar) ro?.observe(bar);
    if (nav) ro?.observe(nav);
    return () => {
      ro?.disconnect();
      shell.style.removeProperty("--mopts-h");
      shell.style.removeProperty("--mtask-h");
    };
  }, []);
  useLayoutEffect(() => {
    if (forceInline) {
      setInlineFits(true);
      return;
    }
    const bar = optionsBar.current;
    if (!bar) return;
    const inline = bar.querySelector<HTMLElement>("[data-mobile-options-inline]");
    if (!inline) return;
    // the context bar scrolls inside its own box, so its content width is its
    // scrollWidth, plus the Delete button that sits beside it
    const measure = () => {
      const ctx = inline.querySelector<HTMLElement>("[data-ctx-scroll]");
      const del = inline.querySelector<HTMLElement>("[data-mobile-delete]");
      const need = (ctx?.scrollWidth ?? inline.scrollWidth) + (del?.offsetWidth ?? 0);
      setInlineFits(need <= bar.clientWidth + 1);
    };
    measure();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    ro?.observe(bar);
    ro?.observe(inline);
    const ctx = inline.firstElementChild as HTMLElement | null;
    if (ctx) ro?.observe(ctx);
    return () => ro?.disconnect();
  }, [doc, selection, tool, textGroup, optionsLabel, forceInline]);
  const [menu, setMenu] = useState<string | null>(null);
  const [toolsGroup, setToolsGroup] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  // the drawer returns the focus to the button that opened it
  const toolsButton = useRef<HTMLButtonElement>(null);
  const hadTools = useRef(false);
  // the desktop's menus as they are right now (what is checked, what is off)
  const entries = buildMenus();
  // The phone's Properties panel is only mounted while it is open, so the
  // selection change that would switch the desktop to Object has to be
  // remembered here: otherwise Properties opens on Design with an object selected.
  const hadSelection = useRef(false);
  useEffect(() => {
    const has = selection > 0;
    if (has !== hadSelection.current) {
      useStore.getState().set({ inspectorTab: has ? "selection" : "design" });
    }
    hadSelection.current = has;
  }, [selection]);
  useWindowTitle(`${doc.name || "Untitled"}${saved ? "" : " •"} — Your Embroidery Software`);
  // a sheet's own submenu and search start over, whether it opens or closes
  const resetSheet = () => {
    setMenu(null);
    setToolsGroup(null);
    setSearch("");
  };
  const close = () => {
    setSheet(null);
    setPanel(null);
    setOptionsOpen(false);
    resetSheet();
  };
  const toggleSheet = (next: Exclude<Sheet, null>) => {
    setPanel(null);
    setOptionsOpen(false);
    setSheet((s) => (s === next ? null : next));
    resetSheet();
  };
  const openOptions = () => {
    setPanel(null);
    setSheet(null);
    resetSheet();
    setOptionsOpen(true);
  };
  // Back steps out of a submenu, then out of the sheet: a menu three deep
  // takes three presses, as the sheet's own back arrow does
  const closeFront = () => {
    if (optionsOpen) setOptionsOpen(false);
    else if (toolsGroup) setToolsGroup(null);
    else if (menu?.includes(" › ")) setMenu(menu.slice(0, menu.lastIndexOf(" › ")));
    else if (menu) setMenu(null);
    else close();
  };

  // a dialog is the front layer on a phone: the panels and sheets under it close
  useEffect(() => {
    if (!dialog) return;
    setPanel(null);
    setSheet(null);
    setOptionsOpen(false);
    setMenu(null);
    setToolsGroup(null);
    setSearch("");
  }, [dialog]);

  // closing the drawer puts the focus back on its button, unless a dialog
  // opened from it (which mounts a tick later) is taking the focus itself
  useEffect(() => {
    const closed = hadTools.current && sheet !== "tools";
    hadTools.current = sheet === "tools";
    if (!closed) return;
    const t = window.setTimeout(() => {
      if (!useStore.getState().dialog) toolsButton.current?.focus();
    }, 50);
    return () => window.clearTimeout(t);
  }, [sheet]);

  // Android's Back closes the sheet or panel in front, not the app (lib/androidBack)
  useAndroidBack(closeFront, sheet !== null || panel !== null || optionsOpen);

  // undo and redo step through while held, so a run of changes is one press
  const undo = useHold(() => useStore.getState().undo());
  const redo = useHold(() => useStore.getState().redo());

  const deleteControl = (after?: () => void) =>
    selection > 0 ? (
      <Btn
        type="button"
        variant="secondary"
        size="small"
        className="h-11 shrink-0 rounded-none border-l border-[var(--border)] px-3 text-[var(--danger-text)]"
        disabled={selectionLocked}
        onClick={() => {
          useStore.getState().deleteSelection();
          after?.();
        }}
        aria-label={
          selectionLocked
            ? "The selection includes locked objects — unlock them in Layers to delete it"
            : selection === 1
              ? "Delete the selected object"
              : `Delete the ${selection} selected objects`
        }
        title={selectionLocked ? "Locked objects cannot be deleted — unlock them in Layers first" : "Delete the selection — Undo in the top bar brings it back"}
        {...{ "data-mobile-delete": "" }}
      >
        <Trash2 width={16} height={16} />
        <span>{selectionLocked ? "Locked" : selection === 1 ? "Delete object" : `Delete ${selection} objects`}</span>
      </Btn>
    ) : null;

  return (
    <div
      className="grid min-h-0 min-w-0 grid-cols-[minmax(0,1fr)] grid-rows-[auto_auto_minmax(0,1fr)_auto] bg-[var(--canvas)] [--mtop-h:56px] [--mtask-h:65px] [--mopts-h:44px]"
      ref={shellRef}
    >
      <header className="flex flex-col gap-1 border-b border-[var(--border)] bg-[var(--bg)] px-2 py-1.5">
        <div className="flex min-w-0 items-center gap-1">
          <Btn
            variant="subtle"
            size="small"
            iconOnly
            className="size-10 shrink-0"
            aria-label="Menu"
            aria-haspopup="dialog"
            aria-expanded={sheet === "commands"}
            onClick={() => toggleSheet("commands")}
            title="Menu — every command, searchable"
          >
            <Menu width={19} height={19} />
          </Btn>
          <Btn
            variant="subtle"
            size="small"
            className="flex h-10 min-w-0 flex-1 items-center justify-start gap-1.5 px-1 font-semibold"
            aria-label={`Designs — ${doc.name || "Untitled"}`}
            aria-haspopup="dialog"
            aria-expanded={sheet === "designs"}
            onClick={() => toggleSheet("designs")}
            title={doc.name ? `${doc.name} — open Designs to switch, rename, save or close` : "Untitled — open Designs"}
          >
            <span className="min-w-0 truncate">{doc.name || "Untitled"}</span>
            {!saved ? <i className="size-1.5 shrink-0 rounded-[var(--r-full)] bg-[var(--accent)]" role="img" aria-label="Unsaved changes" /> : null}
            <ChevronDown width={13} height={13} className="shrink-0 text-muted" aria-hidden />
          </Btn>
          <span className="h-6 w-px flex-none bg-[var(--border)]" aria-hidden />
          <Btn
            variant="subtle"
            size="small"
            iconOnly
            className="size-10 shrink-0"
            {...undo}
            disabled={!past}
            aria-label="Undo"
            title="Undo — hold to undo several steps"
          >
            <Undo2 width={18} height={18} />
          </Btn>
          <Btn
            variant="subtle"
            size="small"
            iconOnly
            className="size-10 shrink-0"
            {...redo}
            disabled={!future}
            aria-label="Redo"
            title="Redo — hold to redo several steps"
          >
            <Redo2 width={18} height={18} />
          </Btn>
          <Btn
            variant="subtle"
            size="small"
            iconOnly
            className="size-10 shrink-0"
            onClick={() => void saveDocument()}
            aria-label="Save"
            title={saved ? "Save this design again" : "Save this design to a file"}
          >
            <Save width={18} height={18} />
          </Btn>
          <ThemeButton className="size-10 shrink-0" />
          <Btn
            variant="primary"
            size="small"
            className="h-10 shrink-0 px-2 max-[420px]:w-10 max-[420px]:justify-center max-[420px]:px-0"
            onClick={() => useStore.getState().setDialog("export")}
            aria-label="Export"
            title="Export the design as a stitch file for your machine"
          >
            <FileDown width={16} height={16} />
            <span className="max-[420px]:hidden">Export</span>
          </Btn>
        </div>
      </header>

      <div className="relative flex min-w-0 overflow-hidden border-b border-[var(--border)] bg-[var(--bg)]" ref={optionsBar}>
        <div
          data-mobile-options-inline=""
          className={`flex min-w-0 flex-1 items-center ${optionsCollapsed ? "pointer-events-none invisible absolute left-0 top-0 w-max" : ""} ${forceInline ? "w-full overflow-visible" : ""}`}
          aria-hidden={optionsCollapsed}
          inert={optionsCollapsed}
        >
          <ContextBar embedded />
          {!hasToolToolbar ? deleteControl() : null}
        </div>
        {optionsCollapsed && (
          <Btn
            type="button"
            variant="transparent"
            size="small"
            className="flex h-11 w-full min-w-0 flex-1 items-center justify-start gap-2 rounded-none bg-surface px-3"
            aria-haspopup="dialog"
            aria-expanded={optionsOpen}
            onClick={openOptions}
            title="Open the stitch, tool and object options"
          >
            <SlidersHorizontal width={16} height={16} aria-hidden />
            <span className="min-w-0 flex-1 truncate text-left">{optionsLabel}</span>
            <ChevronDown width={16} height={16} className="ml-auto shrink-0" aria-hidden />
          </Btn>
        )}
      </div>

      <div className="flex min-h-0 min-w-0 overflow-hidden">
        <div className="relative grid min-h-0 min-w-0 flex-1 grid-rows-[minmax(0,1fr)_auto]">
          {canvas}
          <SizeReadout />
          <ZoomPill onTools={() => toggleSheet("tools")} toolsOpen={sheet === "tools"} toolButtonRef={toolsButton} />
        </div>
      </div>

      <nav ref={taskBar} className="grid auto-cols-[minmax(0,1fr)] grid-flow-col gap-1 border-t border-[var(--border)] bg-[var(--bg)] px-1.5 py-1" aria-label="Panels">
        <TaskButton
          panel="layers"
          icon={<Layers width={20} height={20} />}
          label="Layers"
          active={panel === "layers"}
          onClick={() => setPanel((p) => (p === "layers" ? null : "layers"))}
        />
        <TaskButton
          panel="properties"
          icon={<SlidersHorizontal width={20} height={20} />}
          label="Properties"
          active={panel === "properties"}
          onClick={() => setPanel((p) => (p === "properties" ? null : "properties"))}
        />
        <TaskButton
          panel="history"
          icon={<History width={20} height={20} />}
          label="History"
          active={panel === "history"}
          onClick={() => setPanel((p) => (p === "history" ? null : "history"))}
        />
      </nav>

      {sheet !== null && (
        <Btn
          variant="transparent"
          size="small"
          className="absolute inset-0 z-40 size-full rounded-none p-0 hover:bg-transparent"
          tabIndex={-1}
          aria-label="Close"
          title="Close"
          onClick={close}
        />
      )}
      {sheet === "commands" && <CommandSheet entries={entries} menu={menu} search={search} onMenu={setMenu} onSearch={setSearch} onClose={close} />}
      {sheet === "designs" && <DocumentsSheet onClose={() => setSheet(null)} />}
      {sheet === "tools" && <ToolsSheet group={toolsGroup} onGroup={setToolsGroup} onClose={close} />}
      {panel && <PanelDeck panel={panel} onClose={() => setPanel(null)} />}
      {optionsOpen && (
        <Dialog
          title={optionsLabel}
          onClose={() => setOptionsOpen(false)}
          footer={
            <>
              {deleteControl(() => setOptionsOpen(false))}
              <div className="flex-1" />
              <Btn onClick={() => setOptionsOpen(false)} title="Done">
                Done
              </Btn>
            </>
          }
        >
          <div className="flex flex-col gap-2">
            <ContextBar embedded />
          </div>
        </Dialog>
      )}
    </div>
  );
}

/** One panel on the task bar: the icon and name are always there, the panel under the thumb. */
function TaskButton({ panel, icon, label, active, onClick }: { panel: PanelName; icon: ReactNode; label: string; active: boolean; onClick: () => void }) {
  return (
    <Btn
      variant={active ? "secondary" : "subtle"}
      size="small"
      className="flex h-14 w-full flex-col items-center justify-center gap-0.5 rounded-[var(--r-md)] px-2 text-xs"
      aria-pressed={active}
      onClick={onClick}
      title={
        panel === "layers"
          ? "Layers and issues — every object in stitch order, and what needs checking"
          : panel === "properties"
            ? "Properties — the selection's settings, or the whole design"
            : panel === "history"
              ? "History — every change since the design opened; tap a step to go back to it"
              : "AI assistant — ask about the design or the app, or let it suggest stitches"
      }
    >
      <span className="inline-flex items-center justify-center">{icon}</span>
      <span>{label}</span>
    </Btn>
  );
}
