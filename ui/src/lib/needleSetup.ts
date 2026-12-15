// The machine you sew on, and the thread loaded in each of its needles.
//
// A machine is a device, not a design: it stays threaded from one design to the
// next, so its needle board lives in local storage. Each design colour (thread)
// remembers its needle (Thread.needle), so every part of that colour follows it.

import { useSyncExternalStore } from "react";
import { MACHINES, machineById, type Frame, type MachineProfile } from "./machines";
import { LAST_HOOP_KEY, LAST_MACHINE_KEY, MACHINES_KEY } from "./machineData";
import { loadJson, safeSetItem, storedItem } from "./storage";
import type { Hoop } from "../types";

/** The colour loaded in one needle. */
export interface NeedleThread {
  /** #rrggbb. */
  color: string;
  name: string;
  brand: string;
  code: string;
}

export interface MachineSetup {
  /** A machine profile id, or `my:<id>` for a machine you made. */
  id: string;
  name: string;
  /** The profile it came from; `doc` when you made it yourself. */
  base: string;
  /** How many needles it has (1–16). */
  needles: number;
  /** The thread in each needle; a short list is filled from the design. */
  threads: NeedleThread[];
  /** The hoops you sew this machine in. */
  hoops: Hoop[];
  /** A machine you made and saved on this device. */
  mine?: boolean;
}

/** The hoop every machine starts with: round, 100 × 100 mm. */
export const STARTER_HOOP: Hoop = { name: "Round 100 × 100 mm", width: 100, height: 100, radius: 50 };

/** The document's copy of a hoop (name, size and shape only). */
export const hoopCopy = (h: Hoop): Hoop => ({
  name: h.name,
  width: h.width,
  height: h.height,
  ...(h.radius != null ? { radius: h.radius } : {}),
  ...(h.shape ? { shape: h.shape } : {}),
});

/** Two hoops are the same when they sew the same area: name, size and shape. */
export const sameHoop = (a: Hoop, b: Hoop) =>
  a.name === b.name && a.width === b.width && a.height === b.height && Math.abs((a.radius ?? 0) - (b.radius ?? 0)) < 0.5;

/** A frame of the machine, as a hoop you can sew in. */
export const hoopOfFrame = (m: MachineProfile, f: Frame): Hoop => ({
  name: `${m.name} ${f.name}`.trim(),
  width: f.width,
  height: f.height,
  ...(f.shape === "oval" ? { radius: Math.min(f.width, f.height) / 2 } : {}),
});

/** The most needles a home or commercial machine board has here. */
export const MAX_NEEDLES = 16;

/** Colours a new board starts with, so no needle is black by accident. */
export const NEEDLE_COLOURS: NeedleThread[] = [
  { color: "#c8102e", name: "Red", brand: "", code: "" },
  { color: "#f2a900", name: "Gold", brand: "", code: "" },
  { color: "#1f7a3d", name: "Green", brand: "", code: "" },
  { color: "#1e5aa8", name: "Blue", brand: "", code: "" },
  { color: "#7a3e9d", name: "Purple", brand: "", code: "" },
  { color: "#e36a1e", name: "Orange", brand: "", code: "" },
  { color: "#00a3a1", name: "Teal", brand: "", code: "" },
  { color: "#8c1d40", name: "Wine", brand: "", code: "" },
  { color: "#4a4a4a", name: "Charcoal", brand: "", code: "" },
  { color: "#f4e3c1", name: "Cream", brand: "", code: "" },
  { color: "#b07d2b", name: "Tan", brand: "", code: "" },
  { color: "#d9538a", name: "Pink", brand: "", code: "" },
  { color: "#2f6f8f", name: "Steel", brand: "", code: "" },
  { color: "#7a8b2f", name: "Olive", brand: "", code: "" },
  { color: "#5b3a8f", name: "Indigo", brand: "", code: "" },
  { color: "#a33b2a", name: "Rust", brand: "", code: "" },
];

// The stored keys (lib/machineKeys): they belong to the account, so they do not
// travel in the shared settings file.
const KEY = MACHINES_KEY;
/** The machine and hoop a new design starts with. */
const LAST_KEY = LAST_MACHINE_KEY;

const clamp = (n: number) => Math.max(1, Math.min(MAX_NEEDLES, Math.round(n)));

/** A machine profile, as a setup you can thread (only the generic one is bundled). */
function fromProfile(m: MachineProfile): MachineSetup {
  const hoops = m.frames.map((f) => hoopOfFrame(m, f));
  return { id: m.id, name: m.name, base: m.id, needles: clamp(m.needles ?? 1), threads: [], hoops };
}

const PRESETS: MachineSetup[] = MACHINES.map(fromProfile);

let cached: MachineSetup[] | null = null;
let combined: MachineSetup[] | null = null;
const listeners = new Set<() => void>();

const text = (v: unknown) => (typeof v === "string" ? v : "");
const colour = (v: unknown) => (/^#[0-9a-f]{6}$/i.test(text(v)) ? text(v).toLowerCase() : "#4a4a4a");

function readHoop(v: unknown): Hoop | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const name = text(o.name);
  const width = Number(o.width);
  const height = Number(o.height);
  if (!name || !Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) return null;
  return {
    name,
    width,
    height,
    ...(Number.isFinite(o.radius) ? { radius: Number(o.radius) } : {}),
    ...(o.shape === "rect" || o.shape === "oval" ? { shape: o.shape } : {}),
  };
}

function readThread(v: unknown): NeedleThread | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (!text(o.color)) return null;
  return { color: colour(o.color), name: text(o.name), brand: text(o.brand), code: text(o.code) };
}

function readSetup(v: unknown): MachineSetup | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const id = text(o.id);
  const name = text(o.name);
  if (!id.startsWith("my:") || !name) return null;
  const needles = clamp(Number(o.needles) || 1);
  const threads = Array.isArray(o.threads) ? o.threads.map(readThread).filter((t): t is NeedleThread => !!t) : [];
  const hoops = Array.isArray(o.hoops) ? o.hoops.map(readHoop).filter((h): h is Hoop => !!h) : [];
  return {
    id,
    name,
    base: text(o.base) || "doc",
    needles,
    threads: threads.slice(0, needles),
    hoops: hoops.length ? hoops : [hoopCopy(STARTER_HOOP)],
    mine: true,
  };
}

/** The machines saved on this device. */
function mineList(): MachineSetup[] {
  if (!cached) {
    const raw = loadJson<unknown>(KEY, null);
    cached = Array.isArray(raw) ? raw.map(readSetup).filter((s): s is MachineSetup => !!s) : [];
  }
  return cached;
}

const savedListeners = new Set<() => void>();

function saved() {
  for (const f of savedListeners) f();
}

function write(list: MachineSetup[]) {
  cached = list;
  combined = null;
  safeSetItem(KEY, JSON.stringify(list));
  for (const f of listeners) f();
  saved();
}

/** Called after a machine, its board or its hoops are saved (lib/cloudSettings copies them to the account). */
export function onMachineDataSaved(f: () => void): () => void {
  savedListeners.add(f);
  return () => savedListeners.delete(f);
}

/** Read the stored machines again, after another device changed them. */
export function reloadMachineData(): void {
  cached = null;
  combined = null;
  for (const f of listeners) f();
}

/** Called after a machine or its board changes (the dialog redraws). */
export function onMachineSetupsChange(f: () => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}

/** Every machine: yours first, then the bundled ones. */
export function machineSetups(): MachineSetup[] {
  if (!combined) combined = [...mineList(), ...PRESETS];
  return combined;
}

export function setupById(id: string | undefined): MachineSetup | undefined {
  return id ? machineSetups().find((s) => s.id === id) : undefined;
}

/** The setup a design uses; the generic one when its machine is unknown. */
export function setupOfDesign(profile: string | undefined): MachineSetup {
  return setupById(profile) ?? setupById("doc") ?? PRESETS[0];
}

/** Save a machine of your own (one of the bundled ones is never written). */
export function saveMachineSetup(s: MachineSetup) {
  if (!s.mine) return;
  const list = mineList();
  const i = list.findIndex((x) => x.id === s.id);
  write(i >= 0 ? list.map((x) => (x.id === s.id ? s : x)) : [...list, s]);
}

export function removeMachineSetup(id: string) {
  write(mineList().filter((s) => s.id !== id));
}

/**
 * A listed machine (one not yours) as a copy of your own, carrying the board's
 * spools. A machine that is already yours stays as it is.
 */
export function ownMachineCopy(setup: MachineSetup, spools: readonly NeedleThread[], hoop?: Hoop): MachineSetup {
  return setup.mine
    ? setup
    : {
        ...setup,
        id: `my:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
        name: setup.base === "doc" ? "My machine" : `My ${setup.name}`,
        mine: true,
        threads: [...spools],
        hoops: setup.hoops.length ? setup.hoops : hoop ? [hoopCopy(hoop)] : [],
      };
}

/** A new machine of your own, threaded with the default colours. */
export function newMachineSetup(name: string, needles: number): MachineSetup {
  const n = clamp(needles);
  return {
    id: `my:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
    name: name.trim() || "My machine",
    base: "doc",
    needles: n,
    threads: defaultSpools(n),
    hoops: [hoopCopy(STARTER_HOOP)],
    mine: true,
  };
}

export function defaultSpools(count: number): NeedleThread[] {
  return Array.from({ length: clamp(count) }, (_, i) => ({ ...NEEDLE_COLOURS[i % NEEDLE_COLOURS.length] }));
}

/** The board as saved on the machine, with a default colour in any empty slot. */
export function setupSpools(setup: MachineSetup): NeedleThread[] {
  return Array.from({ length: setup.needles }, (_, i) => ({ ...(setup.threads[i] ?? NEEDLE_COLOURS[i % NEEDLE_COLOURS.length]) }));
}

/**
 * What each needle holds: the design thread assigned to that needle (so the
 * board follows the design's colours), else the board's own saved thread, else
 * an unlinked design thread in that place, else a default.
 */
export function spoolsOf(setup: MachineSetup, designThreads: readonly (NeedleThread & { needle?: number })[]): NeedleThread[] {
  const loose = designThreads.filter((t) => t.needle === undefined);
  return Array.from({ length: setup.needles }, (_, i) => {
    const own = setup.threads[i];
    const linked = designThreads.filter((t) => t.needle === i);
    if (linked.length) {
      const pick = (own && linked.find((t) => t.color.toLowerCase() === own.color.toLowerCase())) || linked[0];
      return { color: pick.color, name: pick.name, brand: pick.brand, code: pick.code };
    }
    if (own) return own;
    const design = loose[i];
    if (design) return { color: design.color, name: design.name, brand: design.brand, code: design.code };
    return { ...NEEDLE_COLOURS[i % NEEDLE_COLOURS.length] };
  });
}

/** The name and maker of a colour the design already uses, else the hex. */
export function spoolForColour(color: string, designThreads: readonly NeedleThread[]): NeedleThread {
  const hit = designThreads.find((t) => t.color.toLowerCase() === color.toLowerCase());
  return hit
    ? { color: hit.color, name: hit.name, brand: hit.brand, code: hit.code }
    : { color: color.toLowerCase(), name: color.toUpperCase(), brand: "", code: "" };
}

export const useMachineSetups = () => useSyncExternalStore(onMachineSetupsChange, machineSetups, machineSetups);

/** The profile a setup reads its field, formats and limits from. */
export const profileOfSetup = (setup: MachineSetup): MachineProfile => machineById(setup.base);

/**
 * The preset a design's machine profile stands for: a machine you made maps to
 * the profile it came from, so the Design tab, Export and DST Studio read it
 * as the machine it is.
 */
export const presetIdOf = (profile: string | undefined): string => setupById(profile)?.base ?? profile ?? "doc";

/** Keep this machine for the next new design. */
export function rememberSetup(id: string) {
  safeSetItem(LAST_KEY, id);
  saved();
}

/** The machine the last design was set up on, if it is still here. */
export function lastSetup(): MachineSetup | undefined {
  return setupById(storedItem(LAST_KEY) ?? undefined);
}

/** Keep this hoop for the next new design. */
export function rememberHoop(h: Hoop) {
  safeSetItem(
    LAST_HOOP_KEY,
    JSON.stringify({
      name: h.name,
      width: h.width,
      height: h.height,
      ...(h.radius != null ? { radius: h.radius } : {}),
      ...(h.shape ? { shape: h.shape } : {}),
    }),
  );
  saved();
}

/** The hoop the last design was set up in, if it is a real size. */
export function lastHoop(): Hoop | null {
  const h = loadJson<Partial<Hoop> | null>(LAST_HOOP_KEY, null);
  if (!h || typeof h.name !== "string" || !Number.isFinite(h.width) || !Number.isFinite(h.height)) return null;
  return {
    name: h.name,
    width: h.width as number,
    height: h.height as number,
    ...(Number.isFinite(h.radius) ? { radius: h.radius } : {}),
    ...(h.shape === "rect" || h.shape === "oval" ? { shape: h.shape } : {}),
  };
}
