// The editor's settings — preferences, tool options, the panel layout and the
// rest of its browser storage — are kept on Yes's server: they survive an
// update or a rebuild, and every device (the web page, the Windows and desktop
// app and the Android app) loads the same settings from the server before the
// editor starts and again after unlocking or coming back to the window.
import { memGet, memKeys, memRemove, memSet } from "./memory";
import { accountScope } from "./accountScope";
import { MACHINE_DEVICE_KEYS, MACHINE_KEYS } from "./machineData";
import { CLOUD_AUTH_KEY, CLOUD_SERVER_KEY, storedCloudAccountKey } from "./cloudAuth";
import { readStoredSettings, serverAvailable, writeStoredSettings } from "./serverFiles";

/** The keys the editor keeps in its browser storage (lib/storage writes them). */
const PREFIX = "yes.";
// The cloud token and the server choice belong to this device, not to the
// shared settings file. Sending the token there would let any signed-in user
// read it from /api/settings.
const PRIVATE = new Set([CLOUD_AUTH_KEY, CLOUD_SERVER_KEY, "yes.settingsOwner"]);
// The autosave is a per-account recovery copy of open designs, not a setting:
// it stays on the device and must not be copied into another account's file.
const AUTOSAVE = "yes.autosave";
const isAutosave = (key: string) => key === AUTOSAVE || key.startsWith(`${AUTOSAVE}.`);
const OWNER_KEY = "yes.settingsOwner";
// The start screen's recent designs are per device and per account (their own
// keys in store.ts): they are not a setting and do not travel in the settings
// file, which keeps that file small.
const RECENT_KEY = "yes.recentDesigns";
const isRecent = (key: string) => key === RECENT_KEY || key.startsWith(`${RECENT_KEY}.`);
// The machines and hoops are the account's, kept in its own record in the
// database (lib/cloudSettings): the shared settings file must not carry them
// from one signed-in account to another.
const ACCOUNT_KEYS = new Set<string>([...MACHINE_KEYS, ...MACHINE_DEVICE_KEYS]);
const isAccountKey = (key: string) => ACCOUNT_KEYS.has(key);
// This browser's copy of another account's settings while a different account
// is signed in: nothing is deleted when accounts change over.
const STASH = "yes.settings.";
const stashKey = (owner: string) => STASH + accountScope(owner);

function stash(owner: string, settings: Record<string, string>): void {
  try {
    memSet(stashKey(owner), JSON.stringify(settings));
  } catch {
    // a full storage: the account's file in the folder keeps them
  }
}

function stashed(owner: string): Record<string, string> | null {
  try {
    const raw = memGet(stashKey(owner));
    const v = raw ? (JSON.parse(raw) as unknown) : null;
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, string>) : null;
  } catch {
    return null;
  }
}

/**
 * One account's settings in this browser. The account that was signed in
 * before keeps its own copy (put aside here), and the one signing in gets its
 * copy back: switching accounts loses nothing and shows nothing of the other's.
 *
 * Returns whether the settings in place belong to this account already. A
 * browser that never held this account's settings keeps the ones it has:
 * without a folder copy (the desktop app, an offline page) a wipe would leave
 * the editor on defaults at every start.
 */
function swapSettings(owner: string | null): boolean {
  // Signed out: the sign-in screen keeps the look the editor had.
  if (!owner) return false;
  const held = memGet(OWNER_KEY);
  if (held === owner) return true;
  const now = snapshot();
  // Put the signed-out account's settings aside before another account's come back.
  if (held) stash(held, now);
  const back = stashed(owner);
  if (!back) {
    // Another account's settings must not stay; one that was signed out here
    // keeps its own to come back to.
    if (held) for (const key of Object.keys(now)) memRemove(key);
    memSet(OWNER_KEY, owner);
    return false;
  }
  for (const key of Object.keys(now)) memRemove(key);
  for (const [key, value] of Object.entries(back)) {
    try {
      memSet(key, value);
    } catch {
      // a full or blocked storage: the folder's file follows below
    }
  }
  return true;
}

let timer: ReturnType<typeof setTimeout> | undefined;

/** Whether a browser-storage key is a setting the server keeps for every device. */
function isSynced(key: string): boolean {
  return key.startsWith(PREFIX) && !PRIVATE.has(key) && !isAutosave(key) && !isRecent(key) && !isAccountKey(key) && !key.startsWith(STASH) && key !== OWNER_KEY;
}

/** What the editor has saved in this browser, for the server to keep. */
function snapshot(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const key of memKeys()) {
    if (!isSynced(key)) continue;
    const value = memGet(key);
    if (value != null) out[key] = value;
  }
  return out;
}

const sameSettings = (a: Record<string, string>, b: Record<string, string>): boolean => {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => a[key] === b[key]);
};

/** Drop this browser's synced settings, so only the server's copy stays. */
function clearSynced(): void {
  for (const key of memKeys()) if (isSynced(key)) memRemove(key);
}

/**
 * Load the account's settings from the server, before the editor starts and
 * after unlocking. Another account's browser settings are dropped first; the
 * server's copy replaces this browser's settings completely. Only when the
 * account has no settings file yet are this device's settings sent up to make
 * one. Returns whether the settings changed.
 */
export async function hydrateSettings(): Promise<boolean> {
  const owner = storedCloudAccountKey();
  if (!owner) return false;
  // this account's own settings first, then the server's copy over them
  swapSettings(owner);
  if (!(await serverAvailable())) return false;
  let saved: Record<string, string> | null = null;
  try {
    saved = await readStoredSettings();
  } catch {
    return false;
  }
  if (!saved) {
    // The account has no settings file yet: keep this device's settings there.
    memSet(OWNER_KEY, owner);
    await push();
    stash(owner, snapshot());
    return false;
  }
  const before = snapshot();
  clearSynced();
  for (const [key, value] of Object.entries(saved)) {
    if (!isSynced(key) || typeof value !== "string") continue;
    try {
      memSet(key, value);
    } catch {
      // a full or blocked storage: the editor starts on what it can keep
    }
  }
  const after = snapshot();
  memSet(OWNER_KEY, owner);
  stash(owner, after);
  return !sameSettings(before, after);
}

/**
 * Read the account's settings from the server again (on focus or a timer, so a
 * change made on another device shows here). Skips while a local change is
 * waiting to be sent, so the older server copy cannot replace it.
 */
export function refreshSettings(): Promise<boolean> {
  if (timer) return Promise.resolve(false);
  return hydrateSettings();
}

/**
 * A setting changed (`key` is what changed): the server's copy follows, once
 * for a burst of changes. Only the editor's own keys are sent.
 */
export function mirrorSetting(key: string): void {
  if (!isSynced(key)) return;
  clearTimeout(timer);
  timer = setTimeout(() => void push(), 500);
}

async function push(): Promise<void> {
  const owner = storedCloudAccountKey();
  if (!owner || !(await serverAvailable())) return;
  try {
    const settings = snapshot();
    await writeStoredSettings(settings);
    memSet(OWNER_KEY, owner);
    stash(owner, settings);
  } catch {
    // the browser kept the setting anyway; the next change sends them all again
  }
}
