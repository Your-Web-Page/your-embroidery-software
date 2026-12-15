// The open designs as tabs: click one to show it (it comes back with its own
// undo history), double-click its name to rename it, × closes it. Ctrl+T opens
// a design and Ctrl+W closes the shown one.
import { FilePlus, Xmark as X } from "@gravity-ui/icons";
import { Button, Input, Tabs } from "@heroui/react";
import { useEffect, useRef, useState } from "react";
import { tabDirty, tabName, useStore } from "../store";
import { newDocument } from "../lib/actions";

export function DesignTabs() {
  const state = useStore();
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const stripRef = useRef<HTMLDivElement>(null);
  const pendingFocus = useRef<string | null>(null);

  useEffect(() => {
    if (editing !== null || !pendingFocus.current) return;
    const id = pendingFocus.current;
    pendingFocus.current = null;
    document.getElementById(`design-tab-${id}`)?.focus();
  }, [editing]);

  useEffect(() => {
    stripRef.current?.querySelector(`[data-selected="true"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [state.activeTab, state.tabs.length]);

  const begin = (id: string) => {
    setDraft(tabName(state, id));
    setEditing(id);
  };
  const stop = (id: string) => {
    pendingFocus.current = id;
    setEditing(null);
  };
  const finish = (id: string, keepFocus = false) => {
    if (editing !== id) return;
    state.renameTab(id, draft);
    if (keepFocus) pendingFocus.current = id;
    setEditing(null);
  };
  const close = (id: string) => {
    state.closeTab(id);
    const next = useStore.getState();
    if (next.tabs.length > 1) document.getElementById(`design-tab-${next.activeTab}`)?.focus();
    else document.getElementById("design-workspace")?.focus();
  };

  return (
    <div className="flex items-center gap-1.5 overflow-hidden border-b border-border px-3 py-1">
      <Tabs
        className="min-w-0 flex-1"
        selectedKey={state.activeTab}
        onSelectionChange={(k) => {
          if (editing) return;
          state.switchTab(String(k));
        }}
      >
        <Tabs.ListContainer ref={stripRef} className="min-w-0 flex-1">
          <Tabs.List aria-label="Open designs" className="gap-1">
            {state.tabs.map((id) => (
              <Tabs.Tab
                key={id}
                id={id}
                className="flex max-w-56 items-center gap-1.5 px-2.5 py-1"
                onDoubleClick={() => begin(id)}
                data-tip={`${tabName(state, id)} — double-click to rename; Ctrl+W closes the shown design`}
              >
                <Tabs.Indicator />
                {editing === id ? (
                  <Input
                    aria-label="Design name"
                    className="h-6 w-28 px-1.5 text-sm"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onBlur={() => finish(id)}
                    onKeyDown={(e) => {
                      e.stopPropagation();
                      if (e.key === "Enter") finish(id, true);
                      if (e.key === "Escape") stop(id);
                    }}
                    autoFocus
                  />
                ) : (
                  <span id={`design-tab-${id}`} className="inline-flex min-w-0 items-center gap-1.5 truncate">
                    <span className="truncate">{tabName(state, id)}</span>
                    {tabDirty(state, id) ? <span className="size-1.5 shrink-0 rounded-full bg-current" title="Changes not in a file yet" /> : null}
                  </span>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  isIconOnly
                  className="size-5 min-w-5 p-0"
                  excludeFromTabOrder
                  aria-label={`Close ${tabName(state, id)}`}
                  data-tip={`Close ${tabName(state, id)} (Ctrl+W)`}
                  onPress={() => close(id)}
                >
                  <X width={11} height={11} />
                </Button>
              </Tabs.Tab>
            ))}
          </Tabs.List>
        </Tabs.ListContainer>
      </Tabs>
      <Button variant="ghost" size="sm" isIconOnly onPress={() => newDocument()} data-tip="New design (Ctrl+T)" aria-label="New design">
        <FilePlus width={14} height={14} />
      </Button>
    </div>
  );
}
