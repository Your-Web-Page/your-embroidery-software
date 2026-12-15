// The cloud autosave: while Autosave is on and Yes Cloud is signed in, the
// design on screen is written to the account's Yes Cloud library as you edit —
// the same saved design updated in place, not a new copy each time. On another
// device it is in Saved designs and always the latest, so work started on one
// computer is where you left it on the next (a later edit there wins; nothing
// merges).
//
// This module keeps the rules and remembers which tab is auto-saved; the
// writing and loading are cloudSync.ts, so the two don't import each other.

import { memGet } from "./memory";
import { useStore } from "../store";
import { CLOUD_AUTH_KEY } from "./cloudAuth";

/** How Yes Cloud spells a saved design's file, as `cloudDownload` names it on disk. */
export const cloudPath = (title: string) => `cloud:${title}.yes`;
export const isCloudPath = (path: string | null | undefined): path is string => !!path && path.startsWith("cloud:");

/** The account signed in on this device, in the server|id form lib/cloudAuth uses. */
export function cloudOwner(): string | null {
  try {
    const auth = JSON.parse(memGet(CLOUD_AUTH_KEY) || "null") as { user?: { id?: unknown }; server?: unknown } | null;
    if (auth?.user?.id == null) return null;
    return `${typeof auth.server === "string" ? auth.server : ""}|${auth.user.id}`;
  } catch {
    return null;
  }
}
export const titleOfCloudPath = (path: string) => path.slice("cloud:".length).replace(/\.yes$/i, "");

/** Which saved design (by title) each tab is auto-saved to, and which tab has the marker. */
const titleOfTab = new Map<string, string>();
let ownerTab: string | null = null;

export const cloudAutosaveTitle = (tab: string): string | null => titleOfTab.get(tab) ?? null;

/** The tab whose design is the one being auto-saved, if any. */
export const cloudAutosaveTab = (): string | null => ownerTab;

/** The auto-saved design the tab on screen keeps, if that tab has one. */
export function cloudAutosaveOpen(): { title: string } | null {
  const tab = useStore.getState().activeTab;
  const title = ownerTab === tab ? titleOfTab.get(tab) : null;
  return title ? { title } : null;
}

export function rememberCloudTitle(tab: string, title: string | null): void {
  if (title) titleOfTab.set(tab, title);
  else titleOfTab.delete(tab);
}

/** This tab's design is the one to auto-save (the first time it was uploaded here). */
export function claimCloudAutosave(title: string | null): void {
  rememberCloudTitle(useStore.getState().activeTab, title);
  ownerTab = title ? useStore.getState().activeTab : null;
}

/** Nothing of an earlier account is kept once another signs in on this device. */
export function forgetCloudAutosave(): void {
  titleOfTab.clear();
  ownerTab = null;
}

/**
 * Where the design on screen is auto-saved, if it is: to the saved design its
 * tab was given, or to one named after it. A design on this computer's disk
 * is left to that file; a blank "Untitled" is not worth a copy on the server.
 * `unsaved` is a design that has never been uploaded from this tab.
 */
export function autosaveTarget(s: {
  prefs: { autosave: boolean };
  doc: { name: string };
  tabs: string[];
  activeTab: string;
}): { kind: "saved"; title: string } | { kind: "new"; title: string } | null {
  if (!s.prefs.autosave) return null;
  if (!s.tabs.includes(s.activeTab)) return null;
  const title = cloudAutosaveTitle(s.activeTab);
  if (title) return { kind: "saved", title };
  const name = s.doc.name.trim();
  if (!name || /^Untitled( \d+)?$/i.test(name)) return null;
  return { kind: "new", title: name };
}
