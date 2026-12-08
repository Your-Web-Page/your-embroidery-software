// The open designs as tabs: click one to show it (it comes back with its own
// undo history), double-click its name to rename it, × closes it. Ctrl+T opens
// a design and Ctrl+W closes the shown one.
import { Plus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { tabDirty, tabName, useStore } from "../store";
import { newDesign } from "../lib/actions";

export function DesignTabs() {
  const state = useStore();
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const activeRef = useRef<HTMLDivElement>(null);
  // after a rename ends the tab button is rendered again: focus it then, not
  // before the commit (when the field is still the only thing in the tab)
  const pendingFocus = useRef<string | null>(null);
  useEffect(() => {
    if (editing !== null || !pendingFocus.current) return;
    const id = pendingFocus.current;
    pendingFocus.current = null;
    document.getElementById(`design-tab-${id}`)?.focus();
  }, [editing]);

  // a tab opened at the right end must be in view: the strip can scroll and
  // its bar is hidden on a phone
  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [state.activeTab, state.tabs.length]);

  const begin = (id: string) => {
    setDraft(tabName(state, id));
    setEditing(id);
  };
  // Escape leaves the name as it was, and hands the focus back to the tab
  const stop = (id: string) => {
    pendingFocus.current = id;
    setEditing(null);
  };
  // a click elsewhere and Enter both keep the name; only Enter returns to the tab
  const finish = (id: string, keepFocus = false) => {
    if (editing !== id) return;
    state.renameTab(id, draft);
    if (keepFocus) pendingFocus.current = id;
    setEditing(null);
  };
  // closing the shown design can hide the whole strip (one design left), so the
  // focus falls back to the workspace it now fills
  const close = (id: string) => {
    state.closeTab(id);
    const next = useStore.getState();
    // both targets exist before the strip is re-rendered (or removed), so the
    // focus survives the commit
    if (next.tabs.length > 1) document.getElementById(`design-tab-${next.activeTab}`)?.focus();
    else document.getElementById("design-workspace")?.focus();
  };
  // ← → between the tabs, Home / End to either end (the focus follows the tab
  // that is shown, so Tab then leaves the strip)
  const move = (i: number) => {
    const next = state.tabs[(i + state.tabs.length) % state.tabs.length];
    state.switchTab(next);
    document.getElementById(`design-tab-${next}`)?.focus();
  };

  return (
    <div className="design-tabs">
      {/* the strip is the tablist; each tab carries its own ×, kept out of the
          tab order and the accessibility tree so the list owns only tabs
          (Ctrl+W closes the shown design); the + sits beside the list */}
      <div
        className="dt-strip"
        role="tablist"
        aria-label="Open designs"
        onKeyDown={(e) => {
          if ((e.target as HTMLElement).getAttribute("role") !== "tab") return;
          const i = state.tabs.indexOf(state.activeTab);
          if (e.key === "ArrowRight") move(i + 1);
          else if (e.key === "ArrowLeft") move(i - 1);
          else if (e.key === "Home") move(0);
          else if (e.key === "End") move(state.tabs.length - 1);
          else return;
          e.preventDefault();
        }}
      >
        {state.tabs.map((id) => (
          <div key={id} className={`dt-tab${id === state.activeTab ? " on" : ""}`} role="presentation" ref={id === state.activeTab ? activeRef : undefined}>
            {editing === id ? (
              <input
                className="dt-name"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={() => finish(id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") finish(id, true);
                  if (e.key === "Escape") stop(id);
                }}
                autoFocus
                aria-label="Design name"
              />
            ) : (
              <button
                id={`design-tab-${id}`}
                className="dt-pick"
                role="tab"
                aria-selected={id === state.activeTab}
                aria-controls="design-workspace"
                tabIndex={id === state.activeTab ? 0 : -1}
                onClick={() => state.switchTab(id)}
                onDoubleClick={() => begin(id)}
                title={`${tabName(state, id)} — double-click to rename; Ctrl+W closes the shown design`}
              >
                {tabName(state, id)}
                {tabDirty(state, id) ? <span className="dt-dot" title="Changes not in a file yet" /> : null}
              </button>
            )}
            <button className="dt-close" tabIndex={-1} aria-hidden="true" onClick={() => close(id)} title={`Close ${tabName(state, id)} (Ctrl+W)`}>
              <X size={11} />
            </button>
          </div>
        ))}
      </div>
      <button className="dt-new" onClick={() => state.newTab(newDesign())} title="New design (Ctrl+T)" aria-label="New design">
        <Plus size={13} />
      </button>
    </div>
  );
}
