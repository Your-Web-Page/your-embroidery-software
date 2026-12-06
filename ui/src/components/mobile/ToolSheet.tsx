// The phone's tool tray: every drawing and editing tool, the view modes and
// the full tool rail's extras (import, auto-digitize, thread colours) in one
// sheet, in the rail's order. Picking a tool closes the sheet, so the canvas
// is there when the finger comes back.
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { useStore } from "../../store";
import { TOOL_ICONS } from "../../icons/toolIcons";
import type { Tool } from "../../types";

/** The rail's tools, in the order the desktop rail shows them. */
export const PHONE_TOOLS: { tool: Tool; label: string; hint: string }[] = [
  { tool: "select", label: "Select", hint: "Pick objects, move and resize them" },
  { tool: "node", label: "Edit nodes", hint: "Move points and handles, shape curves" },
  { tool: "pen", label: "Pen", hint: "Draw paths point by point with curves" },
  { tool: "curve", label: "Curve", hint: "Draw smooth curves freehand-style" },
  { tool: "freehand", label: "Freehand", hint: "Sketch lines with the pen or a finger" },
  { tool: "satin", label: "Satin column", hint: "Rail a satin column stroke by stroke" },
  { tool: "rect", label: "Shapes", hint: "Draw a rectangle, ellipse, polygon and more" },
  { tool: "text", label: "Lettering", hint: "Add stitched text, straight or curved" },
  { tool: "gradient", label: "Gradient", hint: "Blend fills or vary their density" },
  { tool: "guides", label: "Direction guides", hint: "Steer the stitch angle of satins" },
  { tool: "split", label: "Split into satins", hint: "Cut a fill into satin columns" },
  { tool: "builder", label: "Shape builder", hint: "Combine overlapping shapes into one" },
  { tool: "cut", label: "Cut", hint: "Cut paths at a point" },
  { tool: "ruler", label: "Measure", hint: "Measure distances on the canvas" },
  { tool: "pan", label: "Pan", hint: "Move the canvas" },
];

export const VIEW_MODES: { id: "vector" | "stitch" | "realistic"; label: string; hint: string }[] = [
  { id: "vector", label: "Vector", hint: "Clean shapes and outlines for drawing" },
  { id: "stitch", label: "Stitch", hint: "Individual stitch paths and needle points" },
  { id: "realistic", label: "Realistic", hint: "Simulated thread sheen and fabric" },
];

export function ToolSheet({ onClose, extra }: { onClose: () => void; extra: ReactNode }) {
  const tool = useStore((s) => s.tool);
  const mode = useStore((s) => s.viewMode);
  const finished = useStore((s) => s.finished);
  const s = useStore.getState();
  return (
    <div className="msheet toolsheet" role="dialog" aria-label="Tools">
      <div className="msheet-head">
        <b className="msheet-title">Tools</b>
        <button className="mbtn" onClick={onClose} aria-label="Close">
          <X size={18} />
        </button>
      </div>
      <div className="msheet-scroll">
        <div className="mchips" role="group" aria-label="View mode">
          {VIEW_MODES.map((m) => (
            <button key={m.id} className={`mchip${mode === m.id ? " on" : ""}`} aria-pressed={mode === m.id} onClick={() => s.setViewMode(m.id)} title={m.hint}>
              {m.label}
            </button>
          ))}
          <button
            className={`mchip${finished ? " on" : ""}`}
            aria-pressed={finished}
            disabled={mode === "vector"}
            onClick={() => s.set({ finished: !finished })}
            title="Hides jump threads you snip and basting you pull out, as the piece looks when done"
          >
            Finished piece
          </button>
        </div>
        <div className="mgrid tools">
          {PHONE_TOOLS.map((t) => {
            const Icon = TOOL_ICONS[t.tool];
            return (
              <button
                key={t.tool}
                className={`mtool${tool === t.tool ? " on" : ""}`}
                aria-pressed={tool === t.tool}
                title={t.hint}
                onClick={() => {
                  s.setTool(t.tool);
                  onClose();
                }}
              >
                <Icon size={21} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
        {extra}
      </div>
    </div>
  );
}
