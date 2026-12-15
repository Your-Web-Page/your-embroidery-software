// The floating panel above the task bar: the layers and their issues, the
// selection's and the design's properties, and the undo history. It behaves
// like a studio panel — the canvas stays visible behind
// it, its tabs are always at the top, it can grow to half the screen and it
// closes with its × or the task bar button that opened it.
import { ChevronDown, ChevronUp, Xmark as X } from "@gravity-ui/icons";
import { useEffect, useState } from "react";
import { HistoryBody } from "../HistoryDialog";
import { PropertiesPanel, ScenePanel } from "../Dock";
import { IssuesPanel, useIssueCount } from "../IssuesPanel";
import { LayersPanel } from "../LayersPanel";
import { PanelBoundary } from "../PanelBoundary";
import { useScrollHint } from "../../lib/useScrollHint";
import { useStore } from "../../store";
import { Btn } from "../ui";

export type PanelName = "layers" | "properties" | "history";

const TITLES: Record<PanelName, string> = {
  layers: "Layers",
  properties: "Properties",
  history: "History",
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

  // a panel opens at its natural height; the chevron grows it over half the canvas
  useEffect(() => setTall(false), [panel]);

  // the desktop follows the selection: with nothing selected, Design is the tab
  // with something to say (the Object tab is disabled meanwhile). The AI tab
  // belongs to the desktop's side panel; on a phone it is its own panel.
  useEffect(() => {
    if (panel !== "properties") return;
    if (!hasSelection && inspectorTab === "selection") {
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
    <section
      className={`fixed bottom-[calc(var(--mtask-h,60px)_+_env(safe-area-inset-bottom)_+_8px)] left-2 right-2 z-[var(--z-menu)] flex max-h-[58dvh] flex-col rounded-[var(--r-lg)] border border-[var(--border)] bg-[var(--panel)] shadow-[var(--shadow)] ${tall ? "h-[76dvh] max-h-[76dvh]" : ""}`}
      aria-label={TITLES[panel]}
    >
      <header className="flex min-h-[calc(var(--sp-unit)*13)] flex-none items-center gap-1 border-b border-[var(--border)] pl-2 pr-1">
        {panel === "layers" ? (
          <div className="flex min-w-0 flex-1 gap-0.5" role="tablist" aria-label="Layers and issues">
            <Btn
              role="tab"
              aria-selected={outlineTab === "layers"}
              variant={outlineTab === "layers" ? "secondary" : "subtle"}
              size="small"
              className="h-9 gap-1.5 rounded-[var(--r-md)] px-3"
              onClick={() => set({ outlineTab: "layers" })}
              title="Every object in stitch order — the bottom of the list sews first"
            >
              Layers
              {objects > 0 && <span className="text-xs text-muted">{objects}</span>}
            </Btn>
            <Btn
              role="tab"
              aria-selected={outlineTab === "issues"}
              variant={outlineTab === "issues" ? "secondary" : "subtle"}
              size="small"
              className="h-9 gap-1.5 rounded-[var(--r-md)] px-3"
              onClick={() => set({ outlineTab: "issues" })}
              title="Checks for sewing problems — their markers show on the canvas while this tab is open"
            >
              Issues
              {issues > 0 && <span className="text-xs text-muted">{issues}</span>}
            </Btn>
          </div>
        ) : panel === "properties" ? (
          <div className="flex min-w-0 flex-1 gap-0.5" role="tablist" aria-label="Object and design settings">
            <Btn
              role="tab"
              aria-selected={inspectorTab === "selection" && hasSelection}
              variant={inspectorTab === "selection" && hasSelection ? "secondary" : "subtle"}
              size="small"
              className="h-9 rounded-[var(--r-md)] px-3"
              disabled={!hasSelection}
              onClick={() => set({ inspectorTab: "selection" })}
              title={hasSelection ? "The selected object's needle, stitch and transform settings" : "Select an object on the canvas to see its settings"}
            >
              Object
            </Btn>
            <Btn
              role="tab"
              aria-selected={inspectorTab === "design"}
              variant={inspectorTab === "design" ? "secondary" : "subtle"}
              size="small"
              className="h-9 rounded-[var(--r-md)] px-3"
              onClick={() => set({ inspectorTab: "design" })}
              title="The whole design: hoop, fabric, stitch processing, machine and fabric look"
            >
              Design
            </Btn>
          </div>
        ) : (
          <b className="min-w-0 flex-1 truncate pl-1 text-[length:var(--fs-lg)]">{TITLES[panel]}</b>
        )}
        <Btn
          variant="subtle"
          size="small"
          iconOnly
          className="size-10 shrink-0"
          onClick={() => setTall((v) => !v)}
          aria-label={tall ? "Shrink the panel" : "Grow the panel"}
          title={tall ? "Shrink the panel to the bottom of the screen" : "Grow the panel over half the canvas"}
        >
          {tall ? <ChevronDown width={18} height={18} /> : <ChevronUp width={18} height={18} />}
        </Btn>
        <Btn variant="subtle" size="small" iconOnly className="size-10 shrink-0" onClick={onClose} aria-label="Close the panel" title="Close the panel">
          <X width={18} height={18} />
        </Btn>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain" ref={attach}>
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
          ) : (
            <div className="p-2">
              <HistoryBody />
            </div>
          )}
        </PanelBoundary>
      </div>
    </section>
  );
}
