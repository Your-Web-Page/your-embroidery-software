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

  // a tab opened at the right end must be in view: the strip can scroll and
  // its bar is hidden on a phone
  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [state.activeTab, state.tabs.length]);

  const begin = (id: string) => {
    setDraft(tabName(state, id));
    setEditing(id);
  };
  // Escape leaves the name as it was (the field blurs, but editing is over)
  const finish = (id: string) => {
    if (editing !== id) return;
    state.renameTab(id, draft);
    setEditing(null);
  };
  // ← → between the tabs, Home / End to either end (the focus follows the tab
  // that is shown, so Tab then leaves the strip)
  const move = (i: number) => {
    const next = state.tabs[(i + state.tabs.length) % state.tabs.length];
    state.switchTab(next);
    requestAnimationFrame(() => document.getElementById(`design-tab-${next}`)?.focus());
  };

  return (
    <div className="design-tabs">
      {/* the strip is the tablist; each tab carries its own ×, and the +
          that opens another design sits beside the list */}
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
                  if (e.key === "Enter") finish(id);
                  if (e.key === "Escape") setEditing(null);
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
                title={`${tabName(state, id)} — double-click to rename`}
              >
                {tabName(state, id)}
                {tabDirty(state, id) ? <span className="dt-dot" title="Changes not in a file yet" /> : null}
              </button>
            )}
            <button
              className="dt-close"
              onClick={(e) => {
                state.closeTab(id);
                // a keyboard close leaves the focus on the design that is shown
                if (e.detail === 0) requestAnimationFrame(() => document.getElementById(`design-tab-${useStore.getState().activeTab}`)?.focus());
              }}
              title={`Close ${tabName(state, id)} (Ctrl+W)`}
              aria-label={`Close ${tabName(state, id)}`}
            >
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
