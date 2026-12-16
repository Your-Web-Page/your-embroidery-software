// The open designs, files and the cloud account: HeroUI Drawer.
import { Cloud, FilePlus, FloppyDisk as Save, FolderOpen, House, Pencil, Xmark as X } from "@gravity-ui/icons";
import { Button, Drawer, Input, Separator } from "@heroui/react";
import { useState } from "react";
import { newDocument, saveDocument } from "../../lib/actions";
import { browseStoredFiles } from "../../lib/filesDialog";
import { useScrollHint } from "../../lib/useScrollHint";
import { tabName, useStore } from "../../store";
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
    <Drawer.Backdrop
      isOpen
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
    >
      <Drawer.Content placement="bottom">
        <Drawer.Dialog className="max-h-[calc(100dvh_-_56px)] gap-3 p-4" aria-label="Designs">
          <Drawer.Handle />
          <Drawer.Header className="flex flex-row items-center gap-2 border-b border-border px-0 pb-2.5">
            <Button variant="ghost" size="sm" isIconOnly onPress={onClose} aria-label="Close" data-tip="Close">
              <X width={18} height={18} />
            </Button>
            <Drawer.Heading className="min-w-0 flex-1 truncate">Designs</Drawer.Heading>
            <span className="text-xs text-muted">{tabs.length} open</span>
          </Drawer.Header>
          <Drawer.Body ref={attach} className="m-0 flex flex-col gap-1 p-0">
            <div className="px-1 pt-1 text-xs font-semibold text-muted">Open designs</div>
            {tabs.map((id) => (
              <Button
                key={id}
                variant={id === active ? "secondary" : "ghost"}
                size="sm"
                className="flex h-auto min-h-12 w-full shrink-0 items-center justify-start gap-3 whitespace-normal px-3 py-2 text-left"
                aria-current={id === active ? "true" : undefined}
                onPress={() => {
                  st.switchTab(id);
                  onClose();
                }}
                data-tip="Show this design"
              >
                <Mark checked={id === active} />
                <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5 text-left">
                  <span className="text-sm font-medium">{tabName(st, id)}</span>
                  {id === active && <small className="text-xs text-muted">Shown now</small>}
                </span>
              </Button>
            ))}
            <div className="flex flex-wrap items-center gap-1.5 border-b border-border py-2">
              <Button variant="secondary" size="sm" onPress={() => leave(() => st.showStart())} data-tip="Recent designs, and ways to start or open one">
                <House width={15} height={15} /> Start screen
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onPress={() => {
                  newDocument();
                  onClose();
                }}
                data-tip="Start a blank design — choose the machine and hoop first"
              >
                <FilePlus width={15} height={15} /> New design
              </Button>
              {!renaming && (
                <Button variant="secondary" size="sm" onPress={beginRename} data-tip="Rename this design">
                  <Pencil width={15} height={15} /> Rename
                </Button>
              )}
              <Button
                variant="secondary"
                size="sm"
                onPress={() => leave(() => void saveDocument(saved))}
                data-tip={saved ? "Save a copy of this design under another name" : "Save this design to a file"}
              >
                <Save width={15} height={15} /> {saved ? "Save a copy" : "Save"}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                isDisabled={tabs.length < 2}
                data-tip={tabs.length < 2 ? "The last open design stays open" : "Close this design without saving"}
                onPress={() => {
                  setRenaming(false);
                  st.closeTab(active);
                  if (tabs.length < 2) onClose();
                }}
              >
                <X width={15} height={15} /> Close this design
              </Button>
            </div>
            {renaming && (
              <div className="flex flex-wrap items-center gap-1.5 py-2" role="group" aria-label="Rename this design">
                <Input
                  className="min-w-36 flex-1"
                  value={draft}
                  autoFocus
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") commitRename();
                    if (e.key === "Escape") {
                      e.stopPropagation();
                      setRenaming(false);
                    }
                  }}
                  aria-label="Design name"
                />
                <Button variant="secondary" size="sm" onPress={commitRename} isDisabled={!draft.trim()} data-tip="Keep this name">
                  Save name
                </Button>
                <Button variant="ghost" size="sm" onPress={() => setRenaming(false)} data-tip="Leave the name as it was">
                  Cancel
                </Button>
              </div>
            )}
            <Separator className="my-1.5" />
            <Button
              variant="ghost"
              size="sm"
              className="flex h-auto min-h-12 w-full shrink-0 items-center justify-start gap-3 whitespace-normal px-3 py-2 text-left"
              onPress={() => leave(() => browseStoredFiles())}
              data-tip="Every file in the editor's folder — tap one to open it"
            >
              <FolderOpen width={18} height={18} />
              <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5 text-left">
                <span className="text-sm font-medium">Files</span>
                <small className="text-xs text-muted">The editor's folder — open a design from it</small>
              </span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="flex h-auto min-h-12 w-full shrink-0 items-center justify-start gap-3 whitespace-normal px-3 py-2 text-left"
              onPress={() => leave(() => useStore.getState().setDialog("cloud"))}
              data-tip="Sign in to keep designs on your server"
            >
              <Cloud width={18} height={18} />
              <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5 text-left">
                <span className="text-sm font-medium">Yes Cloud</span>
                <small className="text-xs text-muted">Sign in to keep designs on your server</small>
              </span>
            </Button>
          </Drawer.Body>
        </Drawer.Dialog>
      </Drawer.Content>
    </Drawer.Backdrop>
  );
}
