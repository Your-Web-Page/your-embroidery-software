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

  return (
    <div className="design-tabs" role="tablist" aria-label="Open designs">
      {state.tabs.map((id) => (
        <div
          key={id}
          className={`dt-tab${id === state.activeTab ? " on" : ""}`}
          role="tab"
          aria-selected={id === state.activeTab}
          ref={id === state.activeTab ? activeRef : undefined}
        >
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
              className="dt-pick"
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
            onClick={() => state.closeTab(id)}
            title={`Close ${tabName(state, id)} (Ctrl+W)`}
            aria-label={`Close ${tabName(state, id)}`}
          >
            <X size={11} />
          </button>
        </div>
      ))}
      <button className="dt-new" onClick={() => state.newTab(newDesign())} title="New design (Ctrl+T)" aria-label="New design">
        <Plus size={13} />
      </button>
    </div>
  );
}
