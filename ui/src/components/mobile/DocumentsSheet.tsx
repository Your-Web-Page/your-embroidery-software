// The open designs, files and the cloud account: one drawer from the design's
// name in the top bar.
import { Cloud, FilePlus, FolderOpen, House, Pencil, Save, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { newDocument, saveDocument } from "../../lib/actions";
import { browseStoredFiles } from "../../lib/filesDialog";
import { useScrollHint } from "../../lib/useScrollHint";
import { tabName, useStore } from "../../store";
import { trapTab, useModalFocus } from "../ui";
import { Mark } from "./Mark";

export function DocumentsSheet({ onClose }: { onClose: () => void }) {
  const tabs = useStore((s) => s.tabs);
  const active = useStore((s) => s.activeTab);
  const saved = useStore((s) => s.saved);
  const docName = useStore((s) => s.doc.name);
  const [renaming, setRenaming] = useState(false);
  const [renameTarget, setRenameTarget] = useState(active);
  const [draft, setDraft] = useState("");
  const attach = useScrollHint<HTMLDivElement>();
  const box = useRef<HTMLDivElement>(null);
  useModalFocus(box);
  // when the rename field closes, the keyboard focus stays in the sheet (not
  // on the page behind it), so Escape can close it and Tab keeps its place
  const wasRenaming = useRef(false);
  useEffect(() => {
    if (wasRenaming.current && !renaming) box.current?.focus({ preventScroll: true });
    wasRenaming.current = renaming;
  }, [renaming]);
  const st = useStore.getState();
  const beginRename = () => {
    setRenameTarget(active);
    setDraft(docName);
    setRenaming(true);
  };
  const commitRename = () => {
    if (draft.trim()) st.renameTab(renameTarget, draft);
    setRenaming(false);
  };
  const leave = (then: () => void) => {
    onClose();
    setTimeout(then, 0);
  };
  return (
    <div
      ref={box}
      className="msheet"
      role="dialog"
      aria-modal="true"
      aria-label="Designs"
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          onClose();
          return;
        }
        trapTab(e, box.current);
      }}
    >
      <div className="msheet-head">
        <button className="mbtn" onClick={onClose} aria-label="Close">
          <X size={18} />
        </button>
        <b className="msheet-title">Designs</b>
        <span className="mstat">{tabs.length} open</span>
      </div>
      <div className="msheet-scroll" ref={attach}>
        <div className="msheet-label">Open designs</div>
        {tabs.map((id) => (
          <button
            key={id}
            className={`mitem${id === active ? " on" : ""}`}
            aria-current={id === active ? "true" : undefined}
            onClick={() => {
              st.switchTab(id);
              onClose();
            }}
            title="Show this design"
          >
            <Mark checked={id === active} />
            <span className="mitem-label">
              <span className="mitem-name">{tabName(st, id)}</span>
              {id === active && <small>Shown now</small>}
            </span>
          </button>
        ))}
        <div className="mchips wide">
          <button className="mchip" onClick={() => leave(() => st.showStart())} title="Recent designs, and ways to start or open one">
            <House size={15} /> Start screen
          </button>
          <button
            className="mchip"
            onClick={() => {
              newDocument();
              onClose();
            }}
            title="Start a blank design — choose the machine and hoop first"
          >
            <FilePlus size={15} /> New design
          </button>
          {!renaming && (
            <button className="mchip" onClick={beginRename} title="Rename this design">
              <Pencil size={15} /> Rename
            </button>
          )}
          <button
            className="mchip"
            onClick={() => leave(() => void saveDocument(saved))}
            title={saved ? "Save a copy of this design under another name" : "Save this design to a file"}
          >
            <Save size={15} /> {saved ? "Save a copy" : "Save"}
          </button>
          <button
            className="mchip"
            disabled={tabs.length < 2}
            title={tabs.length < 2 ? "The last open design stays open" : "Close this design without saving"}
            onClick={() => {
              setRenaming(false);
              st.closeTab(active);
              if (tabs.length < 2) onClose();
            }}
          >
            <X size={15} /> Close this design
          </button>
        </div>
        {renaming && (
          <div className="mrename" role="group" aria-label="Rename this design">
            <input
              className="mrename-input"
              value={draft}
              autoFocus
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitRename();
                if (e.key === "Escape") {
                  // cancel the rename, not the whole sheet
                  e.stopPropagation();
                  setRenaming(false);
                }
              }}
              aria-label="Design name"
            />
            <button className="mchip" onClick={commitRename} disabled={!draft.trim()} title="Keep this name">
              Save name
            </button>
            <button className="mchip" onClick={() => setRenaming(false)} title="Leave the name as it was">
              Cancel
            </button>
          </div>
        )}
        <div className="msheet-sep" />
        <button className="mitem" onClick={() => leave(() => browseStoredFiles())} title="Every file in the editor's folder — tap one to open it">
          <FolderOpen size={18} />
          <span className="mitem-label">
            <span className="mitem-name">Files</span>
            <small>The editor's folder — open a design from it</small>
          </span>
        </button>
        <button className="mitem" onClick={() => leave(() => useStore.getState().setDialog("cloud"))} title="Sign in to keep designs on your server">
          <Cloud size={18} />
          <span className="mitem-label">
            <span className="mitem-name">Yes Cloud</span>
            <small>Sign in to keep designs on your server</small>
          </span>
        </button>
      </div>
    </div>
  );
}
