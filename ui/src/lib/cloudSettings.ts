// The machines you sew on, in the account: the machine setups, their needle
// boards and their hoops (lib/needleSetup) live in the account's own record on
// the server (/payload/settings, a row in the cloud database), so a phone and a
// computer signed in to the same account start from the same machines.
//
// The device keeps its copy for startup and offline use. After sign-in the
// account's copy replaces this device's when the account saved it later; a
// change on this device (a machine saved, a hoop remembered) is sent once for a
// burst of edits.

import { cloudSettingsGet, cloudSettingsPut, signedIn } from "./cloud";
import { storedCloudAccountKey } from "./cloudAuth";
import { MACHINE_KEYS, MACHINES_ACCOUNT_KEY, MACHINES_PENDING_KEY, MACHINES_SAVED_AT_KEY, newerCopy } from "./machineData";
import { onMachineDataSaved, reloadMachineData } from "./needleSetup";
import { safeRemoveItem, safeSetItem } from "./storage";

/** When this device last saved the machines to its account (an ISO time). */
const SAVED_AT_KEY = MACHINES_SAVED_AT_KEY;
const ACCOUNT_KEY = MACHINES_ACCOUNT_KEY;
const PENDING_KEY = MACHINES_PENDING_KEY;

/** A marker on this device: read without the shared settings file's mirroring. */
function marker(key: string): string {
  try {
    return localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

/** Mark on this device only: these are not settings, and they do not travel. */
function mark(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // a blocked storage: the account's record still has the machines
  }
}

/** The machine copy on this device goes away (another account signs in). */
function dropMachineData(): void {
  for (const key of MACHINE_KEYS) safeRemoveItem(key);
  safeRemoveItem(SAVED_AT_KEY);
  safeRemoveItem(PENDING_KEY);
  reloadMachineData();
}

/** The machine values on this device, as they are stored. */
export function localMachineSettings(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const key of MACHINE_KEYS) {
    try {
      const value = localStorage.getItem(key);
      if (value != null) out[key] = value;
    } catch {
      // a blocked storage: nothing to send from here
    }
  }
  return out;
}

/** Put the account's machines on this device (the dialogs read these keys). */
export function applyMachineSettings(settings: Record<string, string>, updatedAt?: string): number {
  let applied = 0;
  for (const key of MACHINE_KEYS) {
    const value = settings[key];
    if (typeof value !== "string") continue;
    try {
      if (localStorage.getItem(key) === value) continue;
    } catch {
      continue;
    }
    if (safeSetItem(key, value)) applied++;
  }
  if (updatedAt) mark(SAVED_AT_KEY, updatedAt);
  // the machine lists cache what they read: they read it again
  if (applied) reloadMachineData();
  return applied;
}

/** Save this device's machines to the account. A failure keeps the local copy. */
export async function pushMachineSettings(): Promise<boolean> {
  if (!signedIn()) return false;
  const settings = localMachineSettings();
  if (!Object.keys(settings).length) return false;
  try {
    const doc = await cloudSettingsPut(settings);
    mark(SAVED_AT_KEY, doc.updatedAt);
    mark(PENDING_KEY, "0");
    return true;
  } catch {
    // the machines stay on this device; the next change sends them again, and
    // the pending mark keeps the account's copy from replacing them first
    return false;
  }
}

/** Take the account's machines when they are newer than this device's copy. */
export async function pullMachineSettings(): Promise<boolean> {
  if (!signedIn()) return false;
  try {
    const doc = await cloudSettingsGet();
    if (!doc || !doc.settings) return false;
    let localAt = "";
    try {
      localAt = localStorage.getItem(SAVED_AT_KEY) ?? "";
    } catch {
      localAt = "";
    }
    if (newerCopy(localAt, doc.updatedAt) !== "remote") return false;
    return applyMachineSettings(doc.settings, doc.updatedAt) > 0;
  } catch {
    // no answer: this device keeps its own machines
    return false;
  }
}

/**
 * Sign-in and start: take the account's machines, or give the account the ones
 * this device has (the first device to sign in).
 */
export async function syncMachineSettings(): Promise<void> {
  if (!signedIn()) return;
  const owner = storedCloudAccountKey() ?? "";
  const known = marker(ACCOUNT_KEY);
  // Another account's machines are on this device. Its own record is read
  // first, so its machines are there; only then does this device's old copy
  // go, and it is never pushed into the new account.
  if (owner && known && known !== owner) {
    let doc: Awaited<ReturnType<typeof cloudSettingsGet>> = null;
    try {
      doc = await cloudSettingsGet();
    } catch {
      doc = null;
    }
    dropMachineData();
    if (doc?.settings) applyMachineSettings(doc.settings, doc.updatedAt);
    mark(ACCOUNT_KEY, owner);
    return;
  }
  if (owner) mark(ACCOUNT_KEY, owner);
  // A change this device made and could not send goes up first: the account's
  // copy must not replace it.
  if (marker(PENDING_KEY) === "1") {
    await pushMachineSettings();
    return;
  }
  if (await pullMachineSettings()) return;
  await pushMachineSettings();
}

let timer: ReturnType<typeof setTimeout> | null = null;

/** After a machine changes: save it to the account, once for a burst of edits. */
export function mirrorMachines(): void {
  if (!signedIn()) return;
  mark(PENDING_KEY, "1");
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void pushMachineSettings();
  }, 800);
}

// A machine saved in the machine dialog, or the hoop remembered for the next
// design, is in the account a moment later.
onMachineDataSaved(mirrorMachines);
