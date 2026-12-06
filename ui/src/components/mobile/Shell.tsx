// The phone's workspace, built around the same canvas and store as the desktop
// app: every command, dialog, tool and setting is the desktop's, reached here
// with a thumb or the S Pen instead of a mouse and a 900 px window.
//
//   top     the design's name and Export, with what a menu bar does beside
//           them: the command sheet (every menu, searchable) and the design
//           switcher (new, the open designs, files, the cloud)
//   options the tool's options while a tool has some (the desktop's context
//           bar), reachable at the thumb's corner
//   canvas  the whole width; zoom, fit, undo and redo on its right edge
//   action  the step that fits the moment: Sample, Save, Export or Send
//   bottom  what a phone's hand holds: Send, Digitize, Lettering, AI, Layers
//
// Sheets are the desktop's own panels (layers, issues, properties), so every
// setting and switching action is there. The desktop shell (menu bar, rails,
// docked panels, bottom bar) is not mounted on a phone.
import { FolderOpen, Layers, Save, Send, Share2, SlidersHorizontal, Wrench, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Digitize } from "../../icons/stitch";
import { buildMenus } from "../menuModel";
import { importFile, saveDocument } from "../../lib/actions";
import { isTauri } from "../../lib/platform";
import { useAndroidBack } from "../../lib/androidBack";
import { loadSample } from "../../sample";
import { tabName, useStore } from "../../store";
import { IssuesPanel, useIssueCount } from "../IssuesPanel";
import { LayersPanel } from "../LayersPanel";
import { PanelBoundary } from "../PanelBoundary";
import { CommandSheet } from "./CommandSheet";
import { EdgeDock } from "./EdgeDock";
import { OptionsSheet, TOOL_LABEL } from "./OptionsSheet";
import { ToolSheet } from "./ToolSheet";

type Panel = "commands" | "tools" | "tabs" | "layers" | "options" | null;

export function MobileShell({ canvas }: { canvas: ReactNode }) {
  const doc = useStore((s) => s.doc);
  const saved = useStore((s) => s.saved);
  const tool = useStore((s) => s.tool);
  const [panel, setPanel] = useState<Panel>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [editName, setEditName] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  // the desktop's menus as they are right now (what is checked, what is off)
  const entries = buildMenus();
  const close = () => {
    setPanel(null);
    setMenu(null);
    setSearch("");
  };
  const toggle = (next: Panel) => setPanel((p) => (p === next ? null : next));
  // a command's submenu steps back before the sheet itself closes
  const closeSheet = () => {
    if (menu) setMenu(null);
    else close();
  };

  // Android's Back closes the sheet in front, not the app (lib/androidBack)
  useAndroidBack(closeSheet, panel !== null);

  return (
    <div className="mshell">
      <header className="mtop">
        <div className="mrow">
          <button className="mbtn" aria-label="Commands" aria-expanded={panel === "commands"} onClick={() => toggle("commands")} title="Commands — every menu">
            <SlidersHorizontal size={19} />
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
              title="Rename this design"
            >
              <span>{doc.name || "Untitled"}</span>
              {!saved ? <i className="mdirty" aria-label="Unsaved changes" /> : null}
            </button>
          )}
          <button
            className="mbtn"
            aria-label="Designs"
            aria-expanded={panel === "tabs"}
            onClick={() => toggle("tabs")}
            title="Open designs, files and the cloud"
          >
            <FolderOpen size={19} />
          </button>
          <button
            className={`mbtn mtools${panel === "tools" ? " on" : ""}`}
            aria-label="Tools"
            aria-expanded={panel === "tools"}
            onClick={() => toggle("tools")}
            title="Every drawing and editing tool"
          >
            <Wrench size={19} />
          </button>
          <button
            className="mbtn mexport"
            onClick={() => useStore.getState().setDialog("export")}
            title="Export the design as a stitch file, picture or project"
          >
            <Share2 size={16} />
            <span>Export</span>
          </button>
        </div>
      </header>

      <div className="mcanvas">
        {canvas}
        <EdgeDock />
        <button className="mopts-open" aria-expanded={panel === "options"} onClick={() => toggle("options")} title="This tool's options">
          <Wrench size={16} />
          <span>{toolName(tool)}</span>
          <Chevron open={panel === "options"} />
        </button>
      </div>

      <footer className="mbottom">
        <NextStep />
        <button className="mdeck" onClick={() => useStore.getState().setDialog("digitize")} title="Auto-digitize a picture into stitches">
          <Digitize size={20} />
          <span>Digitize</span>
        </button>
        <button
          className={`mdeck${tool === "text" ? " on" : ""}`}
          aria-pressed={tool === "text"}
          onClick={() => useStore.getState().setTool("text")}
          title="Lettering — add stitched text"
        >
          <span className="mdeck-glyph" aria-hidden>
            T
          </span>
          <span>Lettering</span>
        </button>
        <button className="mdeck" onClick={() => useStore.getState().setDialog("ai")} title="Ask the AI assistant, or let it suggest stitches">
          <SparkGlyph />
          <span>AI</span>
        </button>
        <button className="mdeck" aria-expanded={panel === "layers"} onClick={() => toggle("layers")} title="Layers and issues">
          <Layers size={20} />
          <span>Layers</span>
        </button>
      </footer>

      {panel === "commands" && <CommandSheet entries={entries} menu={menu} search={search} onMenu={setMenu} onSearch={setSearch} onClose={close} />}
      {panel === "tools" && (
        <ToolSheet
          onClose={close}
          extra={
            <div className="mchips wide">
              <button className="mchip" onClick={() => (close(), void importFile())} title="Import SVG artwork, an embroidery file or a picture">
                Import
              </button>
              <button
                className="mchip"
                onClick={() => (close(), useStore.getState().setDialog("threads"))}
                title="Thread colours — match spools and manage My threads"
              >
                Thread colours
              </button>
              <button className="mchip" onClick={() => (close(), useStore.getState().setDialog("settings"))} title="Preferences — every setting of the app">
                Settings
              </button>
            </div>
          }
        />
      )}
      {panel === "tabs" && <DesignSwitcher onClose={close} />}
      {panel === "layers" && <LayersSheet onClose={close} />}
      {panel === "options" && <OptionsSheet onClose={close} />}
    </div>
  );
}

const toolName = (t: string) => TOOL_LABEL[t] ?? t;

/** The steps that fit the moment, under the canvas. */
function NextStep() {
  const objects = useStore((s) => s.doc.objects.length);
  const stitches = useStore((s) => s.plan?.flags.length ?? 0);
  const saved = useStore((s) => s.saved);
  if (!objects)
    return (
      <button className="mdeck primary" onClick={loadSample} title="Open the mountain badge to explore">
        <span className="mdeck-glyph" aria-hidden>
          ★
        </span>
        <span>Sample</span>
      </button>
    );
  if (!saved)
    return (
      <button className="mdeck primary" onClick={() => void saveDocument()} title="Save the design">
        <Save size={20} />
        <span>Save</span>
      </button>
    );
  if (isTauri && stitches)
    return (
      <button
        className="mdeck primary"
        onClick={() => {
          // the send panel lives in the DST export; open it there
          localStorage.setItem("yes.format", "dst");
          useStore.getState().setDialog("export");
        }}
        title="Export, print, or send the design to a machine on the network"
      >
        <Send size={20} />
        <span>Send</span>
      </button>
    );
  return (
    <button
      className="mdeck primary"
      onClick={() => useStore.getState().setDialog("export")}
      title="Export the design as a stitch file, a picture or a project"
    >
      <Share2 size={20} />
      <span>Export</span>
    </button>
  );
}

function SparkGlyph() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" />
      <path d="M18 16l.9 2.1L21 19l-2.1.9L18 22l-.9-2.1L15 19l2.1-.9z" />
    </svg>
  );
}

/** The open designs, files and the cloud account: one list. */
function DesignSwitcher({ onClose }: { onClose: () => void }) {
  const tabs = useStore((s) => s.tabs);
  const active = useStore((s) => s.activeTab);
  const st = useStore.getState();
  return (
    <div className="msheet" role="dialog" aria-label="Open designs">
      <SheetHead title="Open designs" onClose={onClose} />
      <div className="msheet-scroll">
        {tabs.map((id) => (
          <button
            key={id}
            className={`mtabrow${id === active ? " on" : ""}`}
            onClick={() => {
              st.switchTab(id);
              onClose();
            }}
            title="Show this design"
          >
            <span>{tabName(st, id)}</span>
            {id === active ? <small>Shown</small> : null}
          </button>
        ))}
        <div className="mchips wide">
          <button
            className="mchip"
            onClick={() => {
              st.newTab();
              onClose();
            }}
            title="Start a blank design in the default hoop"
          >
            New design
          </button>
          <button
            className="mchip"
            disabled={tabs.length < 2}
            onClick={() => {
              st.closeTab(active);
              if (tabs.length < 2) onClose();
            }}
          >
            Close this design
          </button>
        </div>
        <div className="msheet-sep" />
        <button className="mitem" onClick={() => (onClose(), useStore.getState().setDialog("files"))}>
          <FolderOpen size={17} />
          <span className="mitem-label">
            Files
            <small>This device, and the server's folder when it has one</small>
          </span>
        </button>
        <button className="mitem" onClick={() => (onClose(), useStore.getState().setDialog("cloud"))}>
          <CloudGlyph />
          <span className="mitem-label">
            Yes Cloud
            <small>Sign in to keep designs on your server</small>
          </span>
        </button>
      </div>
    </div>
  );
}

/** Layers and issues: the desktop's own lists, both a tap apart. */
function LayersSheet({ onClose }: { onClose: () => void }) {
  const tab = useStore((s) => s.outlineTab);
  const set = useStore((s) => s.set);
  const count = useStore((s) => s.doc.objects.length);
  const issues = useIssueCount();
  return (
    <div className="msheet tall" role="dialog" aria-label="Layers and issues">
      <SheetHead title="Layers" onClose={onClose} />
      <div className="mchips wide">
        <button className={`mchip${tab === "layers" ? " on" : ""}`} onClick={() => set({ outlineTab: "layers" })}>
          Layers {count}
        </button>
        <button className={`mchip${tab === "issues" ? " on" : ""}`} onClick={() => set({ outlineTab: "issues" })}>
          Issues{issues ? ` ${issues}` : ""}
        </button>
      </div>
      <div className="msheet-scroll">
        <PanelBoundary key={tab} label={tab === "layers" ? "Layers list" : "Issues list"}>
          {tab === "layers" ? <LayersPanel /> : <IssuesPanel />}
        </PanelBoundary>
      </div>
    </div>
  );
}

function SheetHead({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <div className="msheet-head">
      <b className="msheet-title">{title}</b>
      <button className="mbtn" onClick={onClose} aria-label="Close">
        <X size={18} />
      </button>
    </div>
  );
}

function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ transform: open ? "rotate(180deg)" : "none" }}
      aria-hidden
    >
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

function CloudGlyph() {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M7 18a4.5 4.5 0 0 1-.6-9A6 6 0 0 1 18 10a4 4 0 0 1-.5 8z" />
    </svg>
  );
}
