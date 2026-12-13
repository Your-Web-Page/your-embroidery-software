// A small, exact app-location answer that works without an AI provider. It is
// deliberately not a conversational model: it reads the live menus and a short
// map of the places people ask for, so a phone or a fresh install can still
// answer "where is…" with the app's own labels.

import { buildMenus, flattenMenus } from "../components/menuModel";
import type { Shell } from "./appKnowledgeFormat";

const WORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "from",
  "this",
  "that",
  "where",
  "what",
  "which",
  "how",
  "does",
  "can",
  "you",
  "your",
  "app",
  "please",
  "change",
  "find",
  "locate",
  "open",
  "access",
  "there",
  "here",
  "other",
  "shell",
  "device",
  "phone",
  "desktop",
  "mobile",
  "button",
  "menu",
  "panel",
  "setting",
  "command",
  "tool",
  "option",
  "label",
  "called",
]);

interface Topic {
  match: RegExp;
  desktop: string;
  phone: string;
}

const TOPICS: Topic[] = [
  { match: /\b(ai|assistant|agent|chat)\b/i, desktop: "Properties ▸ AI tab", phone: "AI on the task bar" },
  {
    match: /\b(machine|machines|needles?|multi-needle)\b/i,
    desktop: "the machine chip in the title bar ▸ Machine, hoop & needles…",
    phone: "Colour on the task bar ▸ Machine, hoop & needles…",
  },
  {
    match: /\b(hoop|hoops|frame|frames)\b/i,
    desktop: "the Hoop picker in the title bar (the machine's hoops), or the machine chip ▸ Machine, hoop & needles…",
    phone: "Colour on the task bar ▸ Machine, hoop & needles; Properties ▸ Design has the size too",
  },
  {
    match: /\b(fabric|stabilis|stabiliz|backing|topping|needle)\b/i,
    desktop: "Properties ▸ Design ▸ Fabric & thread; the Fabric picker in the title bar is the quick route",
    phone: "Properties ▸ Design ▸ Fabric & thread",
  },
  {
    match: /\b(stitch settings|density|pull comp|underlay|fill angle|row spacing|satin width)\b/i,
    desktop: "Properties ▸ Selection, or the context bar",
    phone: "Properties ▸ Object, or the options bar",
  },
  {
    match: /\b(export|pes|dst|jef|machine file)\b/i,
    desktop: "Export in the title bar, or File ▸ Export embroidery…",
    phone: "Export in the top bar, or ☰ Menu ▸ File ▸ Export embroidery…",
  },
  { match: /\b(layers?|objects list)\b/i, desktop: "the Layers panel on the left", phone: "Layers on the task bar" },
  {
    match: /\b(zoom|fit)\b/i,
    desktop: "the zoom button in the bottom bar; the mouse wheel, + or −",
    phone: "the zoom pill at the bottom: the Tools button, −, the zoom readout, +, Fit and the ⋯ view menu",
  },
  {
    match: /\b(grid|snap|snapping)\b/i,
    desktop: "View ▸ Show ▸ Grid / Grid spacing / Snapping",
    phone: "☰ Menu ▸ View ▸ Show ▸ Grid / Grid spacing / Snapping",
  },
  {
    match: /\b(preferences|settings)\b/i,
    desktop: "Edit ▸ Preferences…",
    phone: "☰ Menu ▸ Edit ▸ Preferences…",
  },
  { match: /\b(docs|guide|help)\b/i, desktop: "Help ▸ Docs (F1)", phone: "the Docs book in the top bar, or ☰ Menu ▸ Help ▸ Docs" },
  {
    match: /\b(thread colou?rs?|palette|threads)\b/i,
    desktop: "Threads ▸ Thread colours…, or the swatches in the bottom bar",
    phone: "Colour on the task bar, then Thread colours… in its footer",
  },
  {
    match: /\b(keyboard|shortcut|shortcuts)\b/i,
    desktop: "? or Help ▸ Keyboard shortcuts",
    phone: "a hardware keyboard's ? or ☰ Menu ▸ Help ▸ Keyboard shortcuts",
  },
  {
    match: /\b(theme|dark|light)\b/i,
    desktop: "View ▸ Theme",
    phone: "☰ Menu ▸ View ▸ Theme",
  },
  {
    match: /\b(panels|properties)\b/i,
    desktop: "View ▸ Panels, or the panel's ×",
    phone: "the task bar's Layers, Properties, Colour, History and AI buttons",
  },
  {
    match: /\b(vector view|stitch view|realistic view|view modes?|finished piece)\b/i,
    desktop: "the buttons in the canvas's top-right corner, or View",
    phone: "the ⋯ Canvas menu beside the zoom pill, or ☰ Menu ▸ View",
  },
  {
    match: /\b(tools? drawer|drawing tools?|pick a tool|change tools?)\b/i,
    desktop: "the tool rail on the left, or the Tools menu",
    phone: "the Tools button beside the zoom pill (it shows the tool in hand)",
  },
  {
    match: /\b(shape builder|builder)\b/i,
    desktop: "Tools ▸ Shape builder (B)",
    phone: "the Tools button beside the zoom pill ▸ More tools ▸ Builder",
  },
  {
    match: /\b(stitch direction|direction guides?)\b/i,
    desktop: "Tools ▸ Stitch direction (D)",
    phone: "the Tools button beside the zoom pill ▸ More tools ▸ Direction",
  },
  {
    match: /\b(pen|curvature|curve|freehand)\b/i,
    desktop: "Tools ▸ Pen / Curvature / Freehand",
    phone: "the Tools button beside the zoom pill ▸ Draw ▸ Pen, Curve or Freehand",
  },
  {
    match: /\b(shape|ellipse)\b/i,
    desktop: "Tools ▸ Shape / Ellipse",
    phone: "the Tools button beside the zoom pill ▸ Shapes ▸ Shape or Ellipse",
  },
  {
    match: /\b(satin column|satin tool)\b/i,
    desktop: "Tools ▸ Satin column (S)",
    phone: "the Tools button beside the zoom pill ▸ Satin",
  },
  {
    match: /\b(lettering|text tool)\b/i,
    desktop: "Tools ▸ Lettering (T)",
    phone: "the Tools button beside the zoom pill ▸ Lettering",
  },
  {
    match: /\b(gradient tool|gradient)\b/i,
    desktop: "Tools ▸ Gradient (G)",
    phone: "the Tools button beside the zoom pill ▸ Gradient",
  },
  {
    match: /\b(edit nodes|nodes tool)\b/i,
    desktop: "Tools ▸ Edit nodes (A)",
    phone: "the Tools button beside the zoom pill ▸ Nodes",
  },
  {
    match: /\b(ruler|measure tool)\b/i,
    desktop: "Tools ▸ Ruler (M)",
    phone: "the Tools button beside the zoom pill ▸ More tools ▸ Measure",
  },
];

const APP_INTENT =
  /\b(where|find|locate|how do i|how to|which|what is|whats|on (the )?phone|on desktop|mobile|menu|button|panel|setting|command|tool|shortcut|label|called|open|access)\b/i;

/** The current shell's route first, then the other shell when it differs. */
function topicLines(topic: Topic, phone: boolean): string[] {
  const lines = [`On this ${phone ? "phone" : "desktop"}: ${phone ? topic.phone : topic.desktop}.`];
  const other = phone ? topic.desktop : topic.phone;
  const mine = phone ? topic.phone : topic.desktop;
  if (other !== mine) lines.push(`On the ${phone ? "desktop" : "phone"}: ${other}.`);
  return lines;
}

function commandLines(prompt: string, phone: boolean): string[] {
  const words = prompt
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length >= 3 && !WORDS.has(word));
  if (!words.length) return [];
  const scored = flattenMenus(buildMenus())
    .map(({ path, item }) => {
      const label = item.label.toLowerCase();
      const trail = path.join(" ").toLowerCase();
      const hint = (item.hint ?? "").toLowerCase();
      const score = words.reduce((total, word) => total + (label.includes(word) ? 4 : 0) + (trail.includes(word) ? 2 : 0) + (hint.includes(word) ? 1 : 0), 0);
      return { path, item, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
  if (!scored.length) return [];
  const lines = ["Closest commands:"];
  for (const { path, item } of scored) {
    const trail = path.join(" ▸ ");
    const route = phone ? `☰ Menu ▸ ${trail}; desktop: Menu bar ▸ ${trail}` : `Menu bar ▸ ${trail}; phone: ☰ Menu ▸ ${trail}`;
    lines.push(`- ${item.label} — ${route}${item.hint ? `. ${item.hint}` : ""}`);
  }
  return lines;
}

/**
 * An answer from the live menus for a location question, or a candid pointer
 * when the words do not match. `null` means this is not an app question and
 * belongs to the conversational model (or its design fallback).
 */
export function localAppAnswer(prompt: string, platform: Shell): string | null {
  const phone = platform === "phone";
  const topics = TOPICS.filter((topic) => topic.match.test(prompt)).slice(0, /\b(and|&|plus)\b/i.test(prompt) ? 2 : 1);
  const commands = topics.length ? [] : commandLines(prompt, phone);
  if (!topics.length && !commands.length && !APP_INTENT.test(prompt)) return null;

  const lines: string[] = [];
  for (const topic of topics) lines.push(...topicLines(topic, phone));
  if (!topics.length) {
    if (commands.length) lines.push(...commands);
    else {
      lines.push("I could not match that to a command in this version.");
      lines.push("Try the menu's search, or the guide:");
    }
  }
  lines.push(`${phone ? "☰ Menu ▸ Help ▸ Docs" : "Help ▸ Docs"} → Desktop and phone reference has the full map of both shells.`);
  if (!topics.length && !commands.length) {
    lines.push(`${phone ? "☰ Menu" : "The menu bar"} also has Search every command / the Command palette (Ctrl+K).`);
  }
  lines.push("Connect an AI provider in Preferences for a conversational answer.");
  return lines.join("\n");
}
