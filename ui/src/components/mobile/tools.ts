// The phone workspace's tools, grouped the way a professional drawing app
// groups them: one button per kind of work, with the alternatives behind a
// hold. The labels and hints are the rail's, the flyout's and the tooltip's.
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

export interface RailGroup {
  id: string;
  label: string;
  tools: Tool[];
}

/** One rail button: a single tool, or a kind of work with alternatives. */
export const GROUPS: Record<string, RailGroup> = {
  select: { id: "select", label: "Select", tools: ["select"] },
  node: { id: "node", label: "Nodes", tools: ["node"] },
  pan: { id: "pan", label: "Pan", tools: ["pan"] },
  measure: { id: "measure", label: "Measure", tools: ["ruler"] },
  draw: { id: "draw", label: "Draw", tools: ["pen", "curve", "freehand"] },
  satin: { id: "satin", label: "Satin", tools: ["satin"] },
  shape: { id: "shape", label: "Shapes", tools: ["rect", "ellipse"] },
  text: { id: "text", label: "Lettering", tools: ["text"] },
  gradient: { id: "gradient", label: "Gradient", tools: ["gradient"] },
  guides: { id: "guides", label: "Direction guides", tools: ["guides"] },
  split: { id: "split", label: "Split into satins", tools: ["split"] },
  builder: { id: "builder", label: "Shape builder", tools: ["builder"] },
  cut: { id: "cut", label: "Cut", tools: ["cut"] },
};

/** The rail from top to bottom; "-" is a hairline between kinds of work. */
export const RAIL: (string | "-")[] = [
  "select",
  "node",
  "pan",
  "measure",
  "-",
  "draw",
  "satin",
  "shape",
  "text",
  "gradient",
  "-",
  "guides",
  "split",
  "builder",
  "cut",
];

/** The tool a group's button stands for while it is the tool in hand. */
export function activeOf(group: RailGroup, tool: Tool): Tool {
  return group.tools.includes(tool) ? tool : group.tools[0];
}
