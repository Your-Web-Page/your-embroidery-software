// One icon per tool, shared by the tool rail, the Tools menu and the command
// palette so they never disagree.

import { ArrowUpLeft, Hand, ScalesBalanced, VectorSquare, Pencil, Route, PencilToLine, ChartBar, SlidersVertical, Shapes3, Circle, Text, Sparkles, MathUnionShape } from "@gravity-ui/icons";
import type { Tool } from "../types";
import type { IconType } from "./iconTypes";

export const TOOL_ICONS: Record<Tool, IconType> = {
  select: ArrowUpLeft,
  pan: Hand,
  ruler: ScalesBalanced,
  node: VectorSquare,
  pen: Pencil,
  curve: Route,
  freehand: PencilToLine,
  satin: ChartBar,
  guides: SlidersVertical,
  rect: Shapes3,
  ellipse: Circle,
  text: Text,
  gradient: Sparkles,
  builder: MathUnionShape,
};
