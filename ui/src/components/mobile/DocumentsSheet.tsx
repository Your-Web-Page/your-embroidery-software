// The open designs, files and the cloud account: one drawer from the design's
// name in the top bar.
import { Cloud, FilePlus, FloppyDisk as Save, FolderOpen, House, Pencil, Xmark as X } from "@gravity-ui/icons";
import { useEffect, useRef, useState } from "react";
import { newDocument, saveDocument } from "../../lib/actions";
import { browseStoredFiles } from "../../lib/filesDialog";
import { useScrollHint } from "../../lib/useScrollHint";
import { tabName, useStore } from "../../store";
import { Btn, TextInput, trapTab, useModalFocus } from "../ui";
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
      className="fixed inset-x-0 bottom-0 z-[var(--z-menu)] flex max-h-[calc(100dvh_-_56px)] flex-col rounded-t-[var(--r-lg)] border-t border-[var(--border)] bg-[var(--panel)] pb-[env(safe-area-inset-bottom)] shadow-[var(--shadow)] focus:outline-none"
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
      <div className="flex min-h-12 flex-none items-center gap-2 border-b border-[var(--border)] px-2">
        <Btn variant="subtle" size="small" iconOnly className="size-10 shrink-0" onClick={onClose} aria-label="Close" title="Close">
          <X width={18} height={18} />
        </Btn>
        <b className="min-w-0 flex-1 truncate [font-family:var(--display)] text-lg font-semibold">Designs</b>
        <span className="text-xs text-muted">{tabs.length} open</span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain px-2 py-1.5" ref={attach}>
        <div className="px-2 pb-1 pt-1.5 text-[length:var(--fs-xs)] font-semibold text-[var(--muted)]">Open designs</div>
        {tabs.map((id) => (
          <Btn
            key={id}
            variant={id === active ? "secondary" : "transparent"}
            size="small"
            className="flex h-auto min-h-12 w-full shrink-0 items-center justify-start gap-3 whitespace-normal px-3 py-2 text-left"
            aria-current={id === active ? "true" : undefined}
            onClick={() => {
              st.switchTab(id);
              onClose();
            }}
            title="Show this design"
          >
            <Mark checked={id === active} />
            <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5 text-left">
              <span className="text-sm font-medium">{tabName(st, id)}</span>
              {id === active && <small className="text-xs text-muted">Shown now</small>}
            </span>
          </Btn>
        ))}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--border)] p-2">
          <Btn variant="secondary" size="small" className="shrink-0" onClick={() => leave(() => st.showStart())} title="Recent designs, and ways to start or open one">
            <House width={15} height={15} /> Start screen
          </Btn>
          <Btn
            variant="secondary"
            size="small"
            className="shrink-0"
            onClick={() => {
              newDocument();
              onClose();
            }}
            title="Start a blank design — choose the machine and hoop first"
          >
            <FilePlus width={15} height={15} /> New design
          </Btn>
          {!renaming && (
            <Btn variant="secondary" size="small" className="shrink-0" onClick={beginRename} title="Rename this design">
              <Pencil width={15} height={15} /> Rename
            </Btn>
          )}
          <Btn
            variant="secondary"
            size="small"
            className="shrink-0"
            onClick={() => leave(() => void saveDocument(saved))}
            title={saved ? "Save a copy of this design under another name" : "Save this design to a file"}
          >
            <Save width={15} height={15} /> {saved ? "Save a copy" : "Save"}
          </Btn>
          <Btn
            variant="secondary"
            size="small"
            className="shrink-0"
            disabled={tabs.length < 2}
            title={tabs.length < 2 ? "The last open design stays open" : "Close this design without saving"}
            onClick={() => {
              setRenaming(false);
              st.closeTab(active);
              if (tabs.length < 2) onClose();
            }}
          >
            <X width={15} height={15} /> Close this design
          </Btn>
        </div>
        {renaming && (
          <div className="flex flex-wrap items-center gap-1.5 px-2 pb-2" role="group" aria-label="Rename this design">
            <TextInput
              className="min-w-[calc(var(--sp-unit)*37.5)] flex-1"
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
            <Btn variant="secondary" size="small" className="shrink-0" onClick={commitRename} disabled={!draft.trim()} title="Keep this name">
              Save name
            </Btn>
            <Btn variant="subtle" size="small" className="shrink-0" onClick={() => setRenaming(false)} title="Leave the name as it was">
              Cancel
            </Btn>
          </div>
        )}
        <div className="mx-1 my-1.5 h-px bg-[var(--border)]" />
        <Btn
          variant="transparent"
          size="small"
          className="flex h-auto min-h-12 w-full shrink-0 items-center justify-start gap-3 whitespace-normal px-3 py-2 text-left"
          onClick={() => leave(() => browseStoredFiles())}
          title="Every file in the editor's folder — tap one to open it"
        >
          <FolderOpen width={18} height={18} />
          <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5 text-left">
            <span className="text-sm font-medium">Files</span>
            <small className="text-xs text-muted">The editor's folder — open a design from it</small>
          </span>
        </Btn>
        <Btn
          variant="transparent"
          size="small"
          className="flex h-auto min-h-12 w-full shrink-0 items-center justify-start gap-3 whitespace-normal px-3 py-2 text-left"
          onClick={() => leave(() => useStore.getState().setDialog("cloud"))}
          title="Sign in to keep designs on your server"
        >
          <Cloud width={18} height={18} />
          <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5 text-left">
            <span className="text-sm font-medium">Yes Cloud</span>
            <small className="text-xs text-muted">Sign in to keep designs on your server</small>
          </span>
        </Btn>
      </div>
    </div>
  );
}
