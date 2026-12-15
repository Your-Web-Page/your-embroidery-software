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

/** The app colour (cherry thread on pale peach). */
export const APP_COLOR = "#b8283f";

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
  { color: APP_COLOR, label: "Cherry" },
  { color: "#d63d8e", label: "Rose" },
  { color: "#0e7c86", label: "Teal" },
  { color: "#b45309", label: "Amber" },
  { color: "#7c3aed", label: "Violet" },
  { color: "#15803d", label: "Forest" },
  { color: "#be123c", label: "Berry" },
  { color: "#475569", label: "Slate" },
];

const KEY = "yes.prefs";
/** Old defaults (warm rust and iris). A stored copy follows the cherry default. */
const OLD_DEFAULT_ACCENTS = new Set(["#b03e1b", "#4f46e5"]);

export function loadPrefs(): Prefs {
  const p = loadMerged(KEY, DEFAULT_PREFS);
  return OLD_DEFAULT_ACCENTS.has(p.accent.toLowerCase()) ? { ...p, accent: APP_COLOR } : p;
}

export function savePrefs(p: Prefs) {
  safeSetItem(KEY, JSON.stringify(p));
}

const rgb = (hex: string) => {
  const clean = hex.replace("#", "");
  const full = clean.length === 3 ? clean.replace(/./g, (c) => c + c) : clean.padEnd(6, "0").slice(0, 6);
  const v = parseInt(full, 16);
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

/** WCAG relative luminance of a hex colour. */
const luminance = (c: string) => {
  const [r, g, b] = rgb(c).map((v) => {
    const x = v / 255;
    return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};

/**
 * The interface colours from one accent: buttons and highlights. Fills are flat
 * blocks, so the button foreground is chosen against the accent itself, and
 * the accent is nudged just enough to keep 13 px button text at WCAG AA
 * (4.5:1). Accent text mixes toward the theme's ink until it reads on a sheet.
 */
const cssHex = (root: CSSStyleDeclaration, name: string, fallback: string) => {
  const raw = root.getPropertyValue(name).trim();
  return /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(raw) ? raw : fallback;
};

export function applyAccent(accent: string, theme: "light" | "dark") {
  const s = document.documentElement.style;
  const root = getComputedStyle(document.documentElement);
  const [r0, g0, b0] = rgb(accent);
  const safe = `#${[r0, g0, b0].map((x) => x.toString(16).padStart(2, "0")).join("")}`;
  const white = "#ffffff";
  const AA = 4.6; // a little headroom over the 4.5:1 AA threshold
  // Read the active theme's surfaces and ink from tokens.css, so a palette edit
  // flows into the contrast math without a second copy of the colours here.
  const sheet = cssHex(root, "--bg-3", theme === "dark" ? "#2c1d18" : "#fff8f0");
  const tint = cssHex(root, "--bg-2", theme === "dark" ? "#251915" : "#eec2a1");
  const ink = theme === "dark" ? cssHex(root, "--bg", "#17100e") : cssHex(root, "--text", "#2b1912");
  const lift = cssHex(root, "--text", "#fcecdf");

  let base = safe;
  let fg = white;
  if (theme === "dark") {
    // Dark surfaces carry lifted accents with dark ink; lift until the ink passes.
    let t = 0.12;
    base = mix(safe, white, t);
    while (t < 0.8 && contrast(ink, base) < AA) {
      t += 0.02;
      base = mix(safe, white, t);
    }
    fg = ink;
  } else if (contrast(ink, safe) >= AA) {
    // A light accent (yellow, mint) keeps its colour and takes dark ink.
    fg = ink;
  } else {
    // Mid-tone accents darken just enough to carry white text.
    let t = 0;
    while (t < 0.6 && contrast(white, base) < AA) {
      t += 0.01;
      base = mix(safe, "#000000", t);
    }
    fg = white;
  }

  const [r, g, b] = rgb(base);
  s.setProperty("--accent", base);
  s.setProperty("--accent-hover", theme === "dark" ? mix(base, white, 0.12) : mix(base, "#000000", 0.14));
  s.setProperty("--accent-soft", `rgba(${r}, ${g}, ${b}, ${theme === "dark" ? 0.2 : 0.12})`);
  s.setProperty("--accent-fg", fg);

  // Accent text sits on sheets and tinted controls; mix toward the theme's ink
  // and keep going until it reads clearly on both the sheet and the tint.
  let text = theme === "dark" ? mix(base, lift, 0.36) : mix(base, ink, 0.24);
  let t = theme === "dark" ? 0.36 : 0.24;
  while (t < 0.9 && (contrast(text, sheet) < AA || contrast(text, tint) < AA)) {
    t += 0.04;
    text = theme === "dark" ? mix(base, lift, t) : mix(base, ink, t);
  }
  s.setProperty("--accent-text", text);
}
