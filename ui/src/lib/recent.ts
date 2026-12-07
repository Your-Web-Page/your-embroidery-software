// The start screen's recent designs: a small snapshot of each design that was
// opened, saved or closed, so it can be opened again without finding its file.
// The snapshots live in local storage (store.ts), one list per account.

import type { StitchDocument } from "../types";

export interface RecentDesign {
  id: string;
  /** Where it was last saved, when it has a file (a path or a folder name). */
  filePath: string | null;
  /** It was closed with changes that never reached a file. */
  dirty: boolean;
  /** When it was last opened, saved or closed. */
  savedAt: number;
  doc: StitchDocument;
}

/** Enough to fill the table; older designs drop off the end. */
export const MAX_RECENT = 10;

/** Recent snapshots share local storage with the autosave: this is their slice. */
export const RECENT_BUDGET = 600_000;

/** The sample behind a fresh start screen: no row, so a saved earlier sample is never overwritten. */
export const SAMPLE_TAB_RECENT_ID = `sample-tab-${Math.random().toString(36).slice(2, 8)}`;

/** A blank design with no file and no changes is a placeholder, not a recent design. */
export const isRecentEmpty = (doc: StitchDocument, filePath: string | null, dirty: boolean): boolean => !doc.objects.length && !filePath && !dirty;

/** A design's row identity: the same file, or two designs that are both unsaved with the same name. */
export interface DesignRef {
  name: string;
  filePath: string | null;
}

export const sameDesign = (a: DesignRef, b: DesignRef): boolean =>
  (!!a.filePath && !!b.filePath && a.filePath === b.filePath) || (!a.filePath && !b.filePath && a.name === b.name);

/**
 * `list` with `doc` first: the entry for the same file (or the same unsaved
 * design) is replaced, so opening, saving and closing one design keeps one row.
 * A pathless design never matches a saved one: two designs can share a name.
 * Saving adopts the unsaved row, never a different saved file with that name.
 * An empty design is recent only when it has a file or unsaved changes.
 */
export function mergeRecent(
  list: RecentDesign[],
  doc: StitchDocument,
  filePath: string | null = null,
  at = Date.now(),
  id?: string,
  dirty = false,
  adoptUnsaved = false,
  targetId?: string | null,
): RecentDesign[] {
  const name = doc.name.trim() || "Untitled";
  const ref = { name, filePath };
  // A tab's own row id wins (its name and path may have changed); undefined
  // falls back to identity, null means it has no row yet (the sample, a blank).
  let atIndex =
    targetId !== undefined
      ? targetId === null
        ? -1
        : list.findIndex((e) => e.id === targetId)
      : list.findIndex((e) => sameDesign({ name: e.doc.name.trim() || "Untitled", filePath: e.filePath }, ref));
  // Save As: the design's own unsaved row gets the path (a saved file of the
  // same name is a different design and must stay where it is)
  if (targetId === undefined && atIndex < 0 && filePath && adoptUnsaved)
    atIndex = list.findIndex((e) => !e.filePath && (e.doc.name.trim() || "Untitled") === name);
  const prev = atIndex >= 0 ? list[atIndex] : undefined;
  if (isRecentEmpty(doc, filePath, dirty) && !prev) return list;
  const entry: RecentDesign = {
    id: prev?.id ?? targetId ?? id ?? `r${at.toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    filePath: filePath ?? prev?.filePath ?? null,
    dirty,
    savedAt: at,
    doc,
  };
  return [entry, ...list.filter((_, i) => i !== atIndex)].slice(0, MAX_RECENT);
}

/**
 * Keep the newest complete snapshots within their budget: the oldest designs
 * are dropped whole, so a recovered design never silently loses its traced
 * pictures. The newest design always stays; if it alone is over, storage is
 * tried smaller.
 */
export function fitRecent(list: RecentDesign[], budget = RECENT_BUDGET): RecentDesign[] {
  let out = [...list];
  const size = () => JSON.stringify(out).length;
  while (out.length > 1 && size() > budget) out = out.slice(0, -1);
  return out;
}

/** How long ago a recent design was used, in words. */
export function recentWhen(at: number, now = Date.now()): string {
  const minutes = Math.max(0, Math.floor((now - at) / 60_000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} ${hours === 1 ? "hour" : "hours"} ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "yesterday";
  if (days < 7) return `${days} days ago`;
  const date = new Date(at);
  const sameYear = date.getFullYear() === new Date(now).getFullYear();
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", ...(sameYear ? {} : { year: "numeric" }) });
}
