// The floating panel above the task bar: the layers and their issues, the
// selection's and the design's properties, the undo history and the AI
// assistant. It behaves like a studio panel — the canvas stays visible behind
// it, its tabs are always at the top, it can grow to half the screen and it
// closes with its × or the task bar button that opened it.
import { ChevronDown, ChevronUp, X } from "lucide-react";
import { useEffect, useState } from "react";
import { AiChatPanel } from "../AiChatPanel";
import { HistoryBody } from "../HistoryDialog";
import { PropertiesPanel, ScenePanel } from "../Dock";
import { IssuesPanel, useIssueCount } from "../IssuesPanel";
import { LayersPanel } from "../LayersPanel";
import { PanelBoundary } from "../PanelBoundary";
import { useScrollHint } from "../../lib/useScrollHint";
import { useStore } from "../../store";

export type PanelName = "layers" | "properties" | "history" | "ai";

const TITLES: Record<PanelName, string> = {
  layers: "Layers",
  properties: "Properties",
  history: "History",
  ai: "AI assistant",
};

export function PanelDeck({ panel, onClose }: { panel: PanelName; onClose: () => void }) {
  const [tall, setTall] = useState(false);
  const outlineTab = useStore((s) => s.outlineTab);
  const inspectorTab = useStore((s) => s.inspectorTab);
  const set = useStore((s) => s.set);
  const hasSelection = useStore((s) => s.selection.length > 0);
  const objects = useStore((s) => s.doc.objects.length);
  const issues = useIssueCount();
  const attach = useScrollHint<HTMLDivElement>();
  const flush = panel === "ai";

  // a panel opens at its natural height; the chevron grows it over half the canvas
  useEffect(() => setTall(false), [panel]);

  // the desktop follows the selection: with nothing selected, Design is the tab
  // with something to say (the Object tab is disabled meanwhile). The AI tab
  // belongs to the desktop's side panel; on a phone it is its own panel.
  useEffect(() => {
    if (panel !== "properties") return;
    if (inspectorTab === "ai" || (!hasSelection && inspectorTab === "selection")) {
      set({ inspectorTab: hasSelection ? "selection" : "design" });
    }
  }, [panel, hasSelection, inspectorTab, set]);

  // issue markers are drawn on the canvas while the Issues tab is in view
  // (lib/panelActions); on a phone that is this panel's tab, kept apart from
  // the desktop's Layers panel flag so widening back cannot lose the panels
  useEffect(() => {
    set({ mobileIssues: panel === "layers" && outlineTab === "issues" });
    return () => set({ mobileIssues: false });
  }, [panel, outlineTab, set]);

  return (
    <section className={`mpanel${tall ? " tall" : ""}${flush ? " chat" : ""}`} aria-label={TITLES[panel]}>
      <header className="mpanel-head">
        {panel === "layers" ? (
          <div className="mpanel-tabs" role="tablist" aria-label="Layers and issues">
            <button
              role="tab"
              aria-selected={outlineTab === "layers"}
              className={`mtab${outlineTab === "layers" ? " on" : ""}`}
              onClick={() => set({ outlineTab: "layers" })}
              title="Every object in stitch order — the bottom of the list sews first"
            >
              Layers
              {objects > 0 && <i>{objects}</i>}
            </button>
            <button
              role="tab"
              aria-selected={outlineTab === "issues"}
              className={`mtab${outlineTab === "issues" ? " on" : ""}`}
              onClick={() => set({ outlineTab: "issues" })}
              title="Checks for sewing problems — their markers show on the canvas while this tab is open"
            >
              Issues
              {issues > 0 && <i className="warn">{issues}</i>}
            </button>
          </div>
        ) : panel === "properties" ? (
          <div className="mpanel-tabs" role="tablist" aria-label="Object and design settings">
            <button
              role="tab"
              aria-selected={inspectorTab === "selection" && hasSelection}
              className={`mtab${inspectorTab === "selection" && hasSelection ? " on" : ""}`}
              disabled={!hasSelection}
              onClick={() => set({ inspectorTab: "selection" })}
              title={hasSelection ? "The selected object's thread, stitch and transform settings" : "Select an object on the canvas to see its settings"}
            >
              Object
            </button>
            <button
              role="tab"
              aria-selected={inspectorTab === "design"}
              className={`mtab${inspectorTab === "design" ? " on" : ""}`}
              onClick={() => set({ inspectorTab: "design" })}
              title="The whole design: hoop, fabric, stitch processing, machine and fabric look"
            >
              Design
            </button>
          </div>
        ) : (
          <b className="mpanel-title">{TITLES[panel]}</b>
        )}
        <button
          className="mchrome-btn"
          onClick={() => setTall((v) => !v)}
          aria-label={tall ? "Shrink the panel" : "Grow the panel"}
          title={tall ? "Shrink the panel to the bottom of the screen" : "Grow the panel over half the canvas"}
        >
          {tall ? <ChevronDown size={18} /> : <ChevronUp size={18} />}
        </button>
        <button className="mchrome-btn" onClick={onClose} aria-label="Close the panel" title="Close the panel">
          <X size={18} />
        </button>
      </header>
      <div className={flush ? "mpanel-body flush" : "mpanel-body"} ref={flush ? undefined : attach}>
        <PanelBoundary key={`${panel}-${panel === "layers" ? outlineTab : inspectorTab}`} label={TITLES[panel]}>
          {panel === "layers" ? (
            outlineTab === "layers" ? (
              <LayersPanel />
            ) : (
              <IssuesPanel />
            )
          ) : panel === "properties" ? (
            inspectorTab === "selection" && hasSelection ? (
              <PropertiesPanel />
            ) : (
              <ScenePanel />
            )
          ) : panel === "history" ? (
            <div className="mpanel-pad">
              <HistoryBody />
            </div>
          ) : (
            <AiChatPanel />
          )}
        </PanelBoundary>
      </div>
    </section>
  );
}
