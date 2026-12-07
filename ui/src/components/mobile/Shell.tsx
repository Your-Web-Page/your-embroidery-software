// The phone's workspace, built around the same canvas and store as the desktop
// app: the design's name, undo and save along the top; the tool's options under
// it; the canvas; and the panels on a task bar within reach of the thumb. The
// sheets are the desktop's own panels, so every setting and command is the one
// the desktop has.
//
//   top     menu, the designs drawer (from the name), undo, redo, save and export
//   options the desktop's context bar: the settings of the tool in hand, and
//           Delete while something is selected
//   canvas  the hoop and the design, with the tool button, the view modes, the
//           zoom pill and the size readout
//   task    Layers, Properties, Colour, History and AI, as floating panels
//
// The tools are a drawer opened from the button on the canvas's left edge: the
// desktop's rail would take a tenth of a phone's width for good, and its tools
// with alternatives needed a long press. The desktop shell (menu bar, rails,
// docked panels, bottom bar) is not mounted on a phone; dialogs are the
// desktop's own, full screen.
import { ChevronDown, History, Layers, Menu, Redo2, Save, Share2, SlidersHorizontal, Sparkles, Trash2, Undo2 } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Spool } from "../../icons/stitch";
import { saveDocument } from "../../lib/actions";
import { useAndroidBack } from "../../lib/androidBack";
import { useHold } from "../../lib/useHold";
import { useStore } from "../../store";
import { ContextBar } from "../Bars";
import { buildMenus } from "../menuModel";
import { useWindowTitle } from "../WindowControls";
import { CommandSheet } from "./CommandSheet";
import { DocumentsSheet } from "./DocumentsSheet";
import { PanelDeck, type PanelName } from "./PanelDeck";
import { ToolsSheet } from "./ToolsSheet";
import { MORE_TOOLS, TOOL_INFO } from "./tools";
import { SizeReadout, ZoomPill } from "./ZoomPill";
import { TOOL_ICONS } from "../../icons/toolIcons";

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
  // the More menu is the only place a tool's name can stand in the options bar
  const moreTool = useStore((s) => (MORE_TOOLS.tools.includes(s.tool) ? TOOL_INFO[s.tool].label : ""));
  const tool = useStore((s) => s.tool);
  const ToolIcon = TOOL_ICONS[tool];
  const [sheet, setSheet] = useState<Sheet>(null);
  const [panel, setPanel] = useState<PanelName | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const [toolsGroup, setToolsGroup] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  // the drawer returns the focus to the button that opened it
  const fab = useRef<HTMLButtonElement>(null);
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
      const st = useStore.getState();
      if (st.inspectorTab !== "ai") st.set({ inspectorTab: has ? "selection" : "design" });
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
    resetSheet();
  };
  const toggleSheet = (next: Exclude<Sheet, null>) => {
    setPanel(null);
    setSheet((s) => (s === next ? null : next));
    resetSheet();
  };
  // Back steps out of a submenu, then out of the sheet: a menu three deep
  // takes three presses, as the sheet's own back arrow does
  const closeFront = () => {
    if (toolsGroup) setToolsGroup(null);
    else if (menu?.includes(" › ")) setMenu(menu.slice(0, menu.lastIndexOf(" › ")));
    else if (menu) setMenu(null);
    else close();
  };

  // a dialog is the front layer on a phone: the panels and sheets under it close
  useEffect(() => {
    if (!dialog) return;
    setPanel(null);
    setSheet(null);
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
      if (!useStore.getState().dialog) fab.current?.focus();
    }, 50);
    return () => window.clearTimeout(t);
  }, [sheet]);

  // Android's Back closes the sheet or panel in front, not the app (lib/androidBack)
  useAndroidBack(closeFront, sheet !== null || panel !== null);

  // undo and redo step through while held, so a run of changes is one press
  const undo = useHold(() => useStore.getState().undo());
  const redo = useHold(() => useStore.getState().redo());

  return (
    <div className={`mshell${panel ? " panel-open" : ""}`}>
      <header className="mtop">
        <div className="mrow">
          <button
            className="mbtn"
            aria-label="Menu"
            aria-expanded={sheet === "commands"}
            onClick={() => toggleSheet("commands")}
            title="Menu — every command, searchable"
          >
            <Menu size={19} />
          </button>
          <button
            className="mname"
            aria-label={`Designs — ${doc.name || "Untitled"}`}
            aria-expanded={sheet === "designs"}
            onClick={() => toggleSheet("designs")}
            title={doc.name ? `${doc.name} — open Designs to switch, rename, save or close` : "Untitled — open Designs"}
          >
            <span>{doc.name || "Untitled"}</span>
            {!saved ? <i className="mdirty" role="img" aria-label="Unsaved changes" /> : null}
            <ChevronDown size={13} className="mname-caret" aria-hidden />
          </button>
          <span className="mbar-sep" aria-hidden />
          <button className="mbtn" {...undo} disabled={!past} aria-label="Undo" title="Undo — hold to undo several steps">
            <Undo2 size={18} />
          </button>
          <button className="mbtn" {...redo} disabled={!future} aria-label="Redo" title="Redo — hold to redo several steps">
            <Redo2 size={18} />
          </button>
          <button
            className="mbtn"
            disabled={saved}
            onClick={() => void saveDocument()}
            aria-label="Save"
            title={saved ? "Everything is saved" : "Save this design to a file"}
          >
            <Save size={18} />
          </button>
          <button
            className="mbtn mexport"
            onClick={() => useStore.getState().setDialog("export")}
            aria-label="Export"
            title="Export the design as a DST stitch file for your machine"
          >
            <Share2 size={16} />
            <span>Export</span>
          </button>
        </div>
      </header>

      <div className="moptions" role="group" aria-label="This tool's options">
        {moreTool && <span className="mtool">{moreTool}</span>}
        <ContextBar />
        {selection > 0 && (
          <button
            className="mdelete"
            disabled={selectionLocked}
            onClick={() => useStore.getState().deleteSelection()}
            aria-label={
              selectionLocked
                ? "The selection includes locked objects — unlock them in Layers to delete it"
                : selection === 1
                  ? "Delete the selected object"
                  : `Delete the ${selection} selected objects`
            }
            title={
              selectionLocked ? "Locked objects cannot be deleted — unlock them in Layers first" : "Delete the selection — Undo in the top bar brings it back"
            }
          >
            <Trash2 size={16} />
            <span>{selectionLocked ? "Locked" : "Delete"}</span>
          </button>
        )}
      </div>

      <div className="mbody">
        <div className="mcanvas">
          {canvas}
          <button
            ref={fab}
            className="mtools-btn"
            aria-label={`Tools — ${TOOL_INFO[tool].label}`}
            aria-haspopup="dialog"
            aria-expanded={sheet === "tools"}
            title={`Tools — every drawing tool; ${TOOL_INFO[tool].label} is in hand`}
            onClick={() => toggleSheet("tools")}
          >
            <ToolIcon size={22} />
            <ChevronDown size={11} className="mtools-mark" aria-hidden />
          </button>
          <SizeReadout />
          <ZoomPill />
        </div>
      </div>

      <nav className="mtask" aria-label="Panels">
        <TaskButton
          panel="layers"
          icon={<Layers size={20} />}
          label="Layers"
          active={panel === "layers"}
          onClick={() => setPanel((p) => (p === "layers" ? null : "layers"))}
        />
        <TaskButton
          panel="properties"
          icon={<SlidersHorizontal size={20} />}
          label="Properties"
          active={panel === "properties"}
          onClick={() => setPanel((p) => (p === "properties" ? null : "properties"))}
        />
        <button
          className="mtask-btn"
          onClick={() => {
            setPanel(null);
            useStore.getState().setDialog("threads");
          }}
          title="Thread colours — match spools and manage My threads"
        >
          <span className="mtask-icon">
            <Spool size={20} />
          </span>
          <span>Colour</span>
        </button>
        <TaskButton
          panel="history"
          icon={<History size={20} />}
          label="History"
          active={panel === "history"}
          onClick={() => setPanel((p) => (p === "history" ? null : "history"))}
        />
        <TaskButton panel="ai" icon={<Sparkles size={20} />} label="AI" active={panel === "ai"} onClick={() => setPanel((p) => (p === "ai" ? null : "ai"))} />
      </nav>

      {sheet === "commands" && <CommandSheet entries={entries} menu={menu} search={search} onMenu={setMenu} onSearch={setSearch} onClose={close} />}
      {sheet === "designs" && <DocumentsSheet onClose={() => setSheet(null)} />}
      {sheet === "tools" && <ToolsSheet group={toolsGroup} onGroup={setToolsGroup} onClose={close} />}
      {panel && <PanelDeck panel={panel} onClose={() => setPanel(null)} />}
    </div>
  );
}

/** One panel on the task bar: the icon and name are always there, the panel under the thumb. */
function TaskButton({ panel, icon, label, active, onClick }: { panel: PanelName; icon: ReactNode; label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      className={`mtask-btn${active ? " on" : ""}`}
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
      <span className="mtask-icon">{icon}</span>
      <span>{label}</span>
    </button>
  );
}
