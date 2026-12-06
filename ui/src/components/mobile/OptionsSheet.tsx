// What a tool's bar cannot show on a phone, and the design's and the
// object's settings: the desktop's context bar (the tool's options) on top,
// then the properties panel's tabs (Object, Design, AI).
import { X } from "lucide-react";
import { useStore } from "../../store";
import { ContextBar } from "../Bars";
import { PropertiesPanel, ScenePanel } from "../Dock";
import { AiChatPanel } from "../AiChatPanel";
import { PanelBoundary } from "../PanelBoundary";

export const TOOL_LABEL: Record<string, string> = {
  select: "Select",
  node: "Nodes",
  pen: "Pen",
  curve: "Curve",
  freehand: "Freehand",
  satin: "Satin",
  rect: "Shapes",
  text: "Lettering",
  gradient: "Gradient",
  guides: "Guides",
  split: "Split",
  builder: "Builder",
  cut: "Cut",
  ruler: "Measure",
  pan: "Pan",
};

export function OptionsSheet({ onClose }: { onClose: () => void }) {
  const tab = useStore((s) => s.inspectorTab);
  const set = useStore((s) => s.set);
  const hasSelection = useStore((s) => s.selection.length > 0);
  return (
    <div className="msheet tall" role="dialog" aria-label="Tool and object settings">
      <div className="msheet-head">
        <b className="msheet-title">Settings</b>
        <button className="mbtn" onClick={onClose} aria-label="Close">
          <X size={18} />
        </button>
      </div>
      <div className="msheet-ctx">
        <ContextBar />
      </div>
      <div className="mchips wide">
        <button className={`mchip${tab === "selection" ? " on" : ""}`} onClick={() => set({ inspectorTab: "selection" })} disabled={!hasSelection}>
          {hasSelection ? `Object` : "No selection"}
        </button>
        <button className={`mchip${tab === "design" ? " on" : ""}`} onClick={() => set({ inspectorTab: "design" })}>
          Design
        </button>
        <button className={`mchip${tab === "ai" ? " on" : ""}`} onClick={() => set({ inspectorTab: "ai" })}>
          AI
        </button>
      </div>
      <div className="msheet-scroll">
        <PanelBoundary key={tab} label="Settings">
          {tab === "ai" ? <AiChatPanel /> : hasSelection && tab === "selection" ? <PropertiesPanel /> : <ScenePanel />}
        </PanelBoundary>
      </div>
    </div>
  );
}
