// The cloud autosave's writing and loading (the rules are in lib/cloudAutosave).
//
// Writing: a design is written to Yes Cloud as it is edited, 1.5 s after the
// last change (the local recovery copy is written the same way, so an edit
// costs a small upload at most once every second and a half, cancelled when a
// newer one is ready). The first write uploads the design once; every later one
// writes that saved design's file in place.
//
// Loading: the first time this device shows the account, if its Yes Cloud has
// a design marked as auto-saved and that was saved after this account's last
// change on this device, that design opens — work from another computer is
// what you see, not the copy this device held. Edits made on this device after
// that are never overwritten by an older one.

import { projectBytes } from "./projectFile";
import { CloudAuthError, cloudAutosaved, cloudDownload, cloudMarkAutosaved, cloudProjects, cloudUpload, cloudWrite, type CloudProject } from "./cloud";
import { claimCloudAutosave, cloudAutosaveOpen, cloudAutosaveTab, cloudAutosaveTitle, cloudOwner, cloudPath, forgetCloudAutosave } from "./cloudAutosave";
import { openDocumentBytes } from "./actions";
import { flushAutosave, loadAutosave, useStore } from "../store";

/** What this browser keeps: the account the cloud autosave belongs to, the design, and when this device last changed it. */
interface Record {
  owner: string;
  id: string;
  updatedAt: string;
  editedAt: number;
}
const KEY = "yes.cloud.autosave";
const WAIT = 1500;
const MAX_BYTES = 250 * 1024 * 1024;

let record: Record | null = loadRecord();
/** This device already had a marker from the server: write into it rather than uploading again. */
let claimOnWrite = false;
let timer: ReturnType<typeof setTimeout> | null = null;

function loadRecord(): Record | null {
  try {
    const r = JSON.parse(localStorage.getItem(KEY) || "null") as Record | null;
    return r && typeof r.id === "string" && typeof r.editedAt === "number" ? r : null;
  } catch {
    return null;
  }
}

function writeRecord(next: Record | null): void {
  record = next;
  try {
    if (next) localStorage.setItem(KEY, JSON.stringify(next));
    else localStorage.removeItem(KEY);
  } catch {
    // a blocked storage: this launch still keeps it in memory
  }
}

/** Whether this device has a design it writes to Yes Cloud. */
export const cloudAutosaveMine = (): boolean => !!record && record.owner === cloudOwner();

// ---------------------------------------------------------------------------
// Starting a launch: another device's design

/**
 * The account's designs are showing (the recovery copy, or the sample): open
 * the one Yes Cloud marks as auto-saved when it is newer than what this device
 * showed. `localEditedAt` is when this device last changed what it restored.
 */
export function cloudAutosaveStart(localEditedAt: number): void {
  void (async () => {
    const owner = cloudOwner();
    if (!owner) return;
    if (record && record.owner !== owner) writeRecord(null);
    try {
      const found = await cloudAutosaved();
      if (!found) return;
      // this device already has it (or has moved on): only the marker's name is new
      if (record?.owner === owner && record.id === found.id) {
        claimCloudAutosave(found.title);
        return;
      }
      const remote = Date.parse(found.updatedAt);
      if (Number.isFinite(remote) && remote <= (record ? Math.max(record.editedAt, localEditedAt) : localEditedAt)) return;
      if (!mayReplaceLocal()) return;
      const bytes = await cloudDownload(found);
      // At launch the start screen stays up; the design joins its table as open.
      const stayOnStart = useStore.getState().home;
      if (!(await openDocumentBytes(found.filename || `${found.title}.yes`, bytes))) return;
      useStore.getState().setDialog(null);
      claimCloudAutosave(found.title);
      cloudOpened(found);
      if (stayOnStart) useStore.setState({ home: true });
      // what is on screen is this device's copy now: the next launch compares against it
      useStore.setState({ saved: true });
      flushAutosave();
      useStore.getState().toast(`Opened “${found.title}”, the latest from Yes Cloud`, "success");
    } catch (e) {
      // the session ended: the sign-in screen takes over; otherwise try again next launch
      if (!(e instanceof CloudAuthError)) console.warn("Yes Cloud autosave:", e);
    }
  })();
}

/**
 * Another computer's design replaces this device's when this device shows
 * nothing of its own (the blank start, or the sample); a design whose changes
 * are not in a file anywhere is this device's work, and is asked about first.
 */
function mayReplaceLocal(): boolean {
  const s = useStore.getState();
  const sample = s.tabs.length === 1 && (s.doc.name === "Mountain badge" || !s.doc.objects.length);
  if (sample) return true;
  // the recovery copy says whether it holds changes not in a file; it was flushed on pagehide
  const restored = s.prefs.autosave ? loadAutosave() : null;
  const dirty = !!restored && restored.tabs.some((t) => t.dirty && t.doc.name === s.doc.name);
  if (!dirty) return true;
  return confirm(
    "Open the design saved on your other computer? The changes in the design here aren't saved to a file, and opening the other one replaces them.",
  );
}

// ---------------------------------------------------------------------------
// Writing as the design changes

/** A newer local change is ready: write it to Yes Cloud once the edits stop. */
export function cloudAutosaveChanged(): void {
  const s = useStore.getState();
  const owner = cloudOwner();
  if (!owner || !s.prefs.autosave) return;
  if (record?.owner === owner) writeRecord({ ...record, editedAt: Date.now() });
  if (!cloudAutosaveTab() || !cloudAutosaveTitle(cloudAutosaveTab()!)) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void writeNow(), WAIT);
}

/** The design on screen, written to Yes Cloud as the auto-saved one. */
async function writeNow(): Promise<void> {
  timer = null;
  const owner = cloudOwner();
  const s = useStore.getState();
  const tab = cloudAutosaveTab();
  if (!owner || !tab || tab !== s.activeTab || !s.prefs.autosave) return;
  const title = cloudAutosaveTitle(tab);
  if (!title) return;
  const doc = s.doc;
  const bytes = projectBytes(doc);
  if (bytes.length > MAX_BYTES) return;
  const at = Date.now();
  try {
    if (record?.owner === owner && record.id) {
      const claim = claimOnWrite;
      const saved = await cloudWrite({ id: record.id, title, updatedAt: record.updatedAt }, bytes, claim);
      claimOnWrite = false;
      if (claim) useStore.getState().toast(`“${title}” now auto-saves to Yes Cloud as you edit`, "info");
      writeRecord({ owner, id: saved.id, updatedAt: saved.updatedAt, editedAt: at });
      return;
    }
    const saved = await cloudUpload(title, bytes, doc.name);
    writeRecord({ owner, id: saved.id, updatedAt: saved.updatedAt, editedAt: at });
    claimCloudAutosave(title);
    // where the design on screen is saved, so Save writes back here
    if (useStore.getState().doc === doc) useStore.setState({ filePath: cloudPath(title) });
  } catch (e) {
    if (e instanceof CloudAuthError) return;
    // a slow or offline server: the next edit tries again
  }
}

/**
 * Once an account is signed in and its designs are showing: pick up another
 * device's design, then write this one if it is new.
 */
export function cloudAutosaveAfterSignIn(localEditedAt: number): void {
  cloudAutosaveChanged();
  cloudAutosaveStart(localEditedAt);
}

/**
 * Back at the window, with nothing edited here since the last write: open the
 * account's design again if Yes Cloud has a newer one (an edit made on the
 * other device shows up now, not at the next launch).
 */
export function cloudAutosavePickUp(): void {
  const local = record && record.owner === cloudOwner() ? record.editedAt : 0;
  cloudAutosaveStart(local);
}

/**
 * A saved design was deleted in Yes Cloud: a design here that was writing to it
 * stops (the next write would have no file to write).
 */
export function cloudDeleted(id: string): void {
  const open = cloudAutosaveOpen();
  const wasOpen = !!open && (record?.id === id || !record);
  if (record?.id === id || wasOpen) {
    writeRecord(null);
    claimOnWrite = false;
  }
  if (wasOpen) forgetCloudAutosave();
}

/** Another account signed in on this device: nothing of the first one's cloud copy stays. */
export function cloudAutosaveForget(): void {
  if (timer) clearTimeout(timer);
  timer = null;
  claimOnWrite = false;
  forgetCloudAutosave();
  if (record && record.owner !== cloudOwner()) writeRecord(null);
}

// ---------------------------------------------------------------------------
// Saving: Ctrl+S on a design from Yes Cloud, and copies

/** A saved design by its title, the newest first (the marker's design, when its id is not known yet). */
async function savedByTitle(title: string): Promise<CloudProject | null> {
  const page = await cloudProjects(1);
  return page.docs.find((p) => p.title === title) ?? null;
}

/**
 * Save the design on screen back to its saved copy in Yes Cloud (Ctrl+S after
 * opening one from there), and mark it as the one to auto-save. False when it
 * has no saved copy any more.
 */
export async function saveCloudProject(): Promise<boolean> {
  const owner = cloudOwner();
  const title =
    cloudAutosaveOpen()?.title ??
    (useStore.getState().filePath?.startsWith("cloud:")
      ? useStore
          .getState()
          .filePath!.slice("cloud:".length)
          .replace(/\.yes$/i, "")
      : null);
  if (!owner || !title) return false;
  try {
    const doc = useStore.getState().doc;
    const id = record?.owner === owner && record.id ? record.id : (await savedByTitle(title))?.id;
    if (!id) return false;
    const saved = await cloudWrite({ id, title, updatedAt: record?.updatedAt ?? "" }, projectBytes(doc), true);
    writeRecord({ owner, id: saved.id, updatedAt: saved.updatedAt, editedAt: Date.now() });
    claimCloudAutosave(title);
    return true;
  } catch {
    return false;
  }
}

/** Save the design on screen as a new design in Yes Cloud (a copy), under `suggestedName`. */
export async function saveCloudCopy(bytes: Uint8Array, suggestedName: string): Promise<boolean> {
  if (!cloudOwner()) return false;
  try {
    const saved = await cloudUpload(suggestedName.replace(/\.yes$/i, ""), bytes, useStore.getState().doc.name);
    useStore.getState().toast(`Saved “${saved.title}” to Yes Cloud`, "success");
    return true;
  } catch {
    return false;
  }
}

/**
 * A design opened from Saved designs: its file is in Yes Cloud, so Save writes
 * that one, and this device auto-saves it as you edit (when auto-save is on).
 */
export function cloudOpened(project: CloudProject): void {
  const s = useStore.getState();
  const owner = cloudOwner();
  if (!owner) return;
  claimCloudAutosave(project.title);
  useStore.setState({ filePath: cloudPath(project.title), saved: true });
  if (!s.prefs.autosave) {
    useStore.getState().toast(`Auto-save is off: “${project.title}” is kept on this device until you save it again`, "info");
    return;
  }
  writeRecord({ owner, id: project.id, updatedAt: project.updatedAt, editedAt: Date.now() });
  // the marker moves to this design, so another device opens this one
  void cloudMarkAutosaved(project.id).catch(() => {});
  // its edits are written from now on
  cloudAutosaveChanged();
}
