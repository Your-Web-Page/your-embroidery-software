// The canvas view modes, once for the desktop's floating switches and the
// phone's canvas menu. The number is the keyboard shortcut shown on desktop.
import { Box, Spline, type LucideIcon } from "lucide-react";
import { StitchRunning } from "../icons/stitch";
import type { ViewMode } from "../types";

export interface ViewModeOption {
  id: ViewMode;
  /** The keyboard shortcut number, shown in the desktop button's tooltip. */
  number: string;
  label: string;
  icon: LucideIcon;
  hint: string;
}

export const VIEW_MODE_OPTIONS: ViewModeOption[] = [
  {
    id: "vector",
    number: "1",
    label: "Vector view",
    icon: Spline,
    hint: "clean shapes and outlines for drawing and editing",
  },
  {
    id: "stitch",
    number: "2",
    label: "Stitch view",
    icon: StitchRunning,
    hint: "individual stitch paths, needle points and stitch direction",
  },
  {
    id: "realistic",
    number: "3",
    label: "Realistic view",
    icon: Box,
    hint: "simulated thread sheen and fabric texture",
  },
];

/** What Finished piece does, and why it is unavailable in Vector view. */
export const FINISHED_PIECE_HINT = "hides the jump threads you snip by hand and the basting you pull out, as the piece looks when done";

export const finishedPieceTitle = (view: ViewMode): string =>
  `Finished piece (4) — ${view === "vector" ? "switch to Stitch or Realistic view to use it" : FINISHED_PIECE_HINT}`;

