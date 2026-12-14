// User preferences that outlive a design: look, hints, nudging, autosave.
// The view toggles (grid, guides, …) are remembered by the store itself.
import type { Fabric, OptimizeSteps } from "../types";
import { loadMerged, safeSetItem } from "./storage";
import { FABRICS } from "../generated/engine";

export interface Prefs {
  /** Highlight colour of the interface (hex). */
  accent: string;
  /** Contextual shortcut hints along the bottom. */
  hints: boolean;
  /** Arrow keys move objects by this much (mm), with Shift by `nudgeBig`. */
  nudge: number;
  nudgeBig: number;
  /** Arrow keys move selected points (node tool). */
  nodeNudge: number;
  nodeNudgeBig: number;
  /** Keep the design in the browser storage while working. */
  autosave: boolean;
  /** New points (pen, node tool) snap to existing points. */
  snapPoints: boolean;
  /** This screen's size: device pixels per mm, measured with a ruler (lib/screen). Absent: 96 dpi. */
  screenPxPerMm?: number;
  /** What Optimise may change (the flyout beside the button); missing steps: their defaults. */
  optimize?: Partial<OptimizeSteps>;
}

/** Optimise's steps when nothing is chosen: all but moving locked objects, keeping to the selection, centre out and outlines with their shape. */
export const DEFAULT_OPTIMIZE: OptimizeSteps = {
  colors: true,
  travel: true,
  foamLast: true,
  ends: true,
  links: true,
  locked: false,
  selectionOnly: false,
  centerOut: false,
  outlines: false,
};

/** Fabrics that are sewn centre out unless you choose otherwise: caps (bottom up too) and the ones that stretch (the engine's optimize.rs). */
export const CENTER_OUT_FABRICS: Fabric[] = (Object.keys(FABRICS) as Fabric[]).filter((f) => FABRICS[f].centerOut);

/** The steps Optimise takes on this fabric, with the defaults filled in: on fabrics that stretch, outlines right after their shape (the engine's optimize.rs). */
export const optimizeSteps = (p: Pick<Prefs, "optimize">, fabric?: Fabric): OptimizeSteps => ({
  ...DEFAULT_OPTIMIZE,
  centerOut: !!fabric && CENTER_OUT_FABRICS.includes(fabric),
  outlines: !!fabric && FABRICS[fabric].stretch,
  ...p.optimize,
});

/** Do these steps leave the order as it is (only the scope is ticked)? */
export const optimizesNothing = (s: OptimizeSteps) => !s.colors && !s.travel && !s.centerOut && !s.foamLast && !s.ends && !s.links && !s.outlines;

/** The app colour (rust thread). */
export const APP_COLOR = "#b03e1b";

export const DEFAULT_PREFS: Prefs = {
  accent: APP_COLOR,
  hints: true,
  nudge: 0.5,
  nudgeBig: 5,
  nodeNudge: 0.1,
  nodeNudgeBig: 1,
  autosave: true,
  snapPoints: true,
};

export const ACCENTS: { color: string; label: string }[] = [
  { color: APP_COLOR, label: "Rust" },
  { color: "#3f51b5", label: "Indigo" },
  { color: "#8a3d68", label: "Plum" },
  { color: "#a16207", label: "Ochre" },
  { color: "#1f6f6b", label: "Teal" },
  { color: "#4f6b3a", label: "Moss" },
  { color: "#b3203a", label: "Crimson" },
  { color: "#4a4a45", label: "Graphite" },
];

const KEY = "yes.prefs";

export function loadPrefs(): Prefs {
  return loadMerged(KEY, DEFAULT_PREFS);
}

export function savePrefs(p: Prefs) {
  safeSetItem(KEY, JSON.stringify(p));
}

const rgb = (hex: string) => {
  const v = parseInt(hex.replace("#", "").padEnd(6, "0").slice(0, 6), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
};
const hex = (c: number[]) =>
  "#" +
  c
    .map((x) =>
      Math.round(Math.max(0, Math.min(255, x)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("");
/** a + (b − a)·t */
const mix = (a: string, b: string, t: number) => {
  const x = rgb(a);
  const y = rgb(b);
  return hex(x.map((v, i) => v + (y[i] - v) * t));
};

/**
 * The interface colours from one accent: buttons, highlights and the canvas
 * selection (plain hex — the canvas appends alpha to it).
 */
export function applyAccent(accent: string, theme: "light" | "dark") {
  const s = document.documentElement.style;
  const [r, g, b] = rgb(accent);
  if (theme === "dark") {
    const a = mix(accent, "#ffffff", 0.12);
    s.setProperty("--accent", a);
    s.setProperty("--accent-hover", accent);
    s.setProperty("--accent-soft", `rgba(${r}, ${g}, ${b}, 0.2)`);
    s.setProperty("--select", mix(accent, "#ffffff", 0.3));
  } else {
    s.setProperty("--accent", accent);
    s.setProperty("--accent-hover", mix(accent, "#000000", 0.14));
    s.setProperty("--accent-soft", `rgba(${r}, ${g}, ${b}, 0.1)`);
    s.setProperty("--select", accent);
  }
  // A light accent cannot carry white text: pick the readable ink instead.
  const [lr, lg, lb] = rgb(getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || accent);
  const luminance = (0.2126 * lr + 0.7152 * lg + 0.0722 * lb) / 255;
  s.setProperty("--accent-fg", luminance > 0.55 ? "#241d16" : "#fffaf3");
  s.setProperty("--accent-text", theme === "dark" ? mix(accent, "#f6eee1", 0.32) : mix(accent, "#241d16", 0.22));
}
