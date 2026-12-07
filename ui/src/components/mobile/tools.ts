// The phone workspace's tools, grouped the way a professional drawing app
// groups them: one row per kind of work in the Tools drawer, and a kind with
// alternatives opens its own list of named tools. Nothing hides behind a long
// press, and the canvas keeps the width the old rail took.
import type { Tool } from "../../types";

export interface ToolInfo {
  label: string;
  hint: string;
}

export const TOOL_INFO: Record<Tool, ToolInfo> = {
  select: { label: "Select", hint: "Pick objects, move, resize, turn and skew them" },
  node: { label: "Nodes", hint: "Move points and handles, shape curves" },
  pan: { label: "Pan", hint: "Move the canvas; two fingers do this from any tool" },
  ruler: { label: "Measure", hint: "Measure distance and angle on the canvas" },
  pen: { label: "Pen", hint: "Draw paths point by point, with curves" },
  curve: { label: "Curve", hint: "Click points and the path curves through them" },
  freehand: { label: "Freehand", hint: "Sketch by hand with automatic smoothing" },
  satin: { label: "Satin", hint: "Draw satin columns stroke by stroke" },
  rect: { label: "Shape", hint: "Rectangles, polygons, stars, hearts, arrows and more" },
  ellipse: { label: "Ellipse", hint: "Draw ellipses; hold Shift for a circle" },
  text: { label: "Lettering", hint: "Add stitched text, straight or on a curve" },
  gradient: { label: "Gradient", hint: "Blend fills, shade them or vary their density" },
  guides: { label: "Direction", hint: "Steer a satin's stitch angle with direction guides" },
  split: { label: "Split", hint: "Cut a fill into satin columns" },
  builder: { label: "Builder", hint: "Combine overlapping shapes into one" },
  cut: { label: "Cut", hint: "Cut paths at a point, or a fill in two" },
};

export interface ToolGroup {
  id: string;
  label: string;
  hint: string;
  tools: Tool[];
}

/** The less-used tools: the options bar names the one in hand. */
export const MORE_TOOLS: ToolGroup = {
  id: "more",
  label: "More tools",
  hint: "Measure, direction, split, builder and cut",
  tools: ["ruler", "guides", "split", "builder", "cut"],
};

/** The drawer from top to bottom: one kind of work per row. A single-tool kind
 *  says what the tool does; a kind of several says what its list holds. */
export const TOOL_GROUPS: ToolGroup[] = [
  { id: "select", label: TOOL_INFO.select.label, hint: TOOL_INFO.select.hint, tools: ["select"] },
  { id: "node", label: TOOL_INFO.node.label, hint: TOOL_INFO.node.hint, tools: ["node"] },
  { id: "pan", label: TOOL_INFO.pan.label, hint: TOOL_INFO.pan.hint, tools: ["pan"] },
  { id: "draw", label: "Draw", hint: "Pen, Curve or Freehand", tools: ["pen", "curve", "freehand"] },
  { id: "satin", label: TOOL_INFO.satin.label, hint: TOOL_INFO.satin.hint, tools: ["satin"] },
  { id: "shape", label: "Shapes", hint: "Rectangles, polygons, stars, hearts, arrows and more", tools: ["rect", "ellipse"] },
  { id: "text", label: TOOL_INFO.text.label, hint: TOOL_INFO.text.hint, tools: ["text"] },
  { id: "gradient", label: TOOL_INFO.gradient.label, hint: TOOL_INFO.gradient.hint, tools: ["gradient"] },
  MORE_TOOLS,
];
