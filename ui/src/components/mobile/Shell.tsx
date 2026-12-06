// The phone's workspace, built around the same canvas and store as the desktop
// app: the design's name, undo and save along the top; the tool's options under
// it; the tools in a rail beside the canvas; and the panels on a task bar within
// reach of the thumb. The sheets are the desktop's own panels, so every setting
// and command is the one the desktop has.
//
//   top     menu, the design's name, the designs drawer, undo, redo, save, export
//   options the desktop's context bar: the settings of the tool in hand
//   rail    every tool, with its alternatives behind a hold or the corner mark
//   canvas  the hoop and the design, with the view modes, the zoom pill and the
//           size readout
//   task    Layers, Properties, Colour, History and AI, as floating panels
//
// The desktop shell (menu bar, rails, docked panels, bottom bar) is not mounted
// on a phone; dialogs are the desktop's own, full screen.
import { ChevronDown, History, Layers, Menu, Redo2, Save, Share2, SlidersHorizontal, Sparkles, Undo2 } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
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
import { ToolRail } from "./ToolRail";
import { SizeReadout, ZoomPill } from "./ZoomPill";

type Sheet = "commands" | "designs" | null;

export function MobileShell({ canvas }: { canvas: ReactNode }) {
  const doc = useStore((s) => s.doc);
  const saved = useStore((s) => s.saved);
  const dialog = useStore((s) => s.dialog);
  const past = useStore((s) => s.past.length);
  const future = useStore((s) => s.future.length);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [panel, setPanel] = useState<PanelName | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [editName, setEditName] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  // the desktop's menus as they are right now (what is checked, what is off)
  const entries = buildMenus();
  useWindowTitle(`${doc.name || "Untitled"}${saved ? "" : " •"} — Your Embroidery Software`);
  const close = () => {
    setSheet(null);
    setPanel(null);
    setMenu(null);
    setSearch("");
  };
  const toggleSheet = (next: Exclude<Sheet, null>) => {
    setPanel(null);
    setSheet((s) => (s === next ? null : next));
    // the menu and its search start over, whether the sheet opens or closes
    setMenu(null);
    setSearch("");
  };
  // a command's submenu steps back before the sheet itself closes
  const closeFront = () => {
    if (menu) setMenu(null);
    else close();
  };

  // a dialog is the front layer on a phone: the panels and sheets under it close
  useEffect(() => {
    if (!dialog) return;
    setPanel(null);
    setSheet(null);
    setMenu(null);
    setSearch("");
  }, [dialog]);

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
          {editName ? (
            <input
              className="mname-input"
              value={nameDraft}
              autoFocus
              onChange={(e) => setNameDraft(e.target.value)}
              onBlur={() => {
                useStore.getState().commit((d) => ({ ...d, name: nameDraft.trim() || d.name }));
                setEditName(false);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                if (e.key === "Escape") setEditName(false);
              }}
              aria-label="Design name"
            />
          ) : (
            <button
              className="mname"
              onClick={() => {
                setNameDraft(doc.name);
                setEditName(true);
              }}
              title={doc.name ? `${doc.name} — tap to rename` : "Untitled — tap to rename"}
            >
              <span>{doc.name || "Untitled"}</span>
              {!saved ? <i className="mdirty" aria-label="Unsaved changes" /> : null}
            </button>
          )}
          <button
            className="mbtn"
            aria-label="Designs"
            aria-expanded={sheet === "designs"}
            onClick={() => toggleSheet("designs")}
            title="Open designs, files and the cloud"
          >
            <ChevronDown size={17} />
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
            title="Export the design as a stitch file, picture or project"
          >
            <Share2 size={16} />
            <span>Export</span>
          </button>
        </div>
      </header>

      <div className="moptions" role="group" aria-label="This tool's options">
        <ContextBar />
      </div>

      <div className="mbody">
        <ToolRail />
        <div className="mcanvas">
          {canvas}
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
