// The floating panel above the task bar: the layers and their issues, the
// selection's and the design's properties, and the undo history.
import { ChevronDown, ChevronUp, Xmark as X } from "@gravity-ui/icons";
import { Button, Chip, Surface, Tabs } from "@heroui/react";
import { useEffect, useState } from "react";
import { HistoryBody } from "../HistoryDialog";
import { PropertiesPanel, ScenePanel } from "../Dock";
import { IssuesPanel, useIssueCount } from "../IssuesPanel";
import { LayersPanel } from "../LayersPanel";
import { PanelBoundary } from "../PanelBoundary";
import { useScrollHint } from "../../lib/useScrollHint";
import { useStore } from "../../store";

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

  useEffect(() => setTall(false), [panel]);

  useEffect(() => {
    if (panel !== "properties") return;
    if (!hasSelection && inspectorTab === "selection") {
      set({ inspectorTab: hasSelection ? "selection" : "design" });
    }
  }, [panel, hasSelection, inspectorTab, set]);

  useEffect(() => {
    set({ mobileIssues: panel === "layers" && outlineTab === "issues" });
    return () => set({ mobileIssues: false });
  }, [panel, outlineTab, set]);

  const headerControls = (
    <div className="ml-auto flex shrink-0 items-center gap-0.5">
      <Button
        variant="ghost"
        size="sm"
        isIconOnly
        onPress={() => setTall((v) => !v)}
        aria-label={tall ? "Shrink the panel" : "Grow the panel"}
        data-tip={tall ? "Shrink the panel to the bottom of the screen" : "Grow the panel over half the canvas"}
      >
        {tall ? <ChevronDown width={18} height={18} /> : <ChevronUp width={18} height={18} />}
      </Button>
      <Button variant="ghost" size="sm" isIconOnly onPress={onClose} aria-label="Close the panel" data-tip="Close the panel">
        <X width={18} height={18} />
      </Button>
    </div>
  );

  return (
    <Surface
      className={`fixed bottom-[calc(var(--mtask-h,65px)_+_env(safe-area-inset-bottom)_+_8px)] left-2 right-2 z-(--z-index-overlay) flex max-h-[min(58dvh,calc(100dvh_-_var(--mtop-h,56px)_-_var(--mopts-h,44px)_-_var(--mtask-h,65px)_-_16px))] flex-col overflow-hidden rounded-lg border border-border shadow-overlay ${tall ? "h-[min(76dvh,calc(100dvh_-_var(--mtop-h,56px)_-_var(--mopts-h,44px)_-_var(--mtask-h,65px)_-_16px))] max-h-[min(76dvh,calc(100dvh_-_var(--mtop-h,56px)_-_var(--mopts-h,44px)_-_var(--mtask-h,65px)_-_16px))]" : ""}`}
      aria-label={TITLES[panel]}
    >
      {panel === "layers" ? (
        <Tabs
          className="flex min-h-0 flex-1 flex-col gap-0"
          selectedKey={outlineTab}
          onSelectionChange={(k) => set({ outlineTab: String(k) as "layers" | "issues" })}
        >
          <header className="flex min-h-11 flex-none items-center gap-1.5 border-b border-border px-2.5 py-1.5">
            <Tabs.ListContainer className="min-w-0 flex-1">
              <Tabs.List aria-label="Layers and issues">
                <Tabs.Tab id="layers" className="gap-1 px-2.5 text-xs" data-tip="Every object in stitch order — the bottom of the list sews first">
                  <Tabs.Indicator />
                  <span>Layers</span>
                  {objects > 0 && <span className="text-xs tabular-nums text-muted">{objects}</span>}
                </Tabs.Tab>
                <Tabs.Tab id="issues" className="gap-1 px-2.5 text-xs" data-tip="Checks for sewing problems — their markers show on the canvas while this tab is open">
                  <Tabs.Indicator />
                  <span>Issues</span>
                  {issues > 0 && (
                    <Chip size="sm" color="warning" className="h-4 min-w-4 px-1 text-[length:var(--fs-2xs)] leading-none">
                      {issues}
                    </Chip>
                  )}
                </Tabs.Tab>
              </Tabs.List>
            </Tabs.ListContainer>
            {headerControls}
          </header>
          <Tabs.Panel id="layers" ref={attach} className="@container mt-0 min-h-0 flex-1 overflow-y-auto overscroll-contain p-0">
            <PanelBoundary label={TITLES[panel]}>
              <LayersPanel />
            </PanelBoundary>
          </Tabs.Panel>
          <Tabs.Panel id="issues" ref={attach} className="@container mt-0 min-h-0 flex-1 overflow-y-auto overscroll-contain p-0">
            <PanelBoundary label={TITLES[panel]}>
              <IssuesPanel />
            </PanelBoundary>
          </Tabs.Panel>
        </Tabs>
      ) : panel === "properties" ? (
        <Tabs
          className="flex min-h-0 flex-1 flex-col gap-0"
          selectedKey={inspectorTab}
          onSelectionChange={(k) => set({ inspectorTab: String(k) as "selection" | "design" })}
        >
          <header className="flex min-h-11 flex-none items-center gap-1.5 border-b border-border px-2.5 py-1.5">
            <Tabs.ListContainer className="min-w-0 flex-1">
              <Tabs.List aria-label="Object and design settings">
                <Tabs.Tab
                  id="selection"
                  isDisabled={!hasSelection}
                  data-tip={hasSelection ? "The selected object's needle, stitch and transform settings" : "Select an object on the canvas to see its settings"}
                >
                  <Tabs.Indicator />
                  Object
                </Tabs.Tab>
                <Tabs.Tab id="design" data-tip="The whole design: hoop, fabric, stitch processing, machine and fabric look">
                  <Tabs.Indicator />
                  Design
                </Tabs.Tab>
              </Tabs.List>
            </Tabs.ListContainer>
            {headerControls}
          </header>
          <Tabs.Panel id="selection" ref={attach} className="@container mt-0 min-h-0 flex-1 overflow-y-auto overscroll-contain p-0">
            <PanelBoundary label={TITLES[panel]}>
              {hasSelection ? <PropertiesPanel /> : <ScenePanel />}
            </PanelBoundary>
          </Tabs.Panel>
          <Tabs.Panel id="design" ref={attach} className="@container mt-0 min-h-0 flex-1 overflow-y-auto overscroll-contain p-0">
            <PanelBoundary label={TITLES[panel]}>
              <ScenePanel />
            </PanelBoundary>
          </Tabs.Panel>
        </Tabs>
      ) : (
        <>
          <header className="flex min-h-11 flex-none items-center gap-1.5 border-b border-border px-3 py-1">
            <span className="min-w-0 flex-1 truncate font-sans text-base font-semibold">{TITLES[panel]}</span>
            {headerControls}
          </header>
          <div className="@container min-h-0 flex-1 overflow-y-auto overscroll-contain p-2" ref={attach}>
            <PanelBoundary key="history" label={TITLES[panel]}>
              <HistoryBody />
            </PanelBoundary>
          </div>
        </>
      )}
    </Surface>
  );
}
