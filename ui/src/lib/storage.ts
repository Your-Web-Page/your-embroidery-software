// The app's settings for this session, held in memory only (lib/memory): no
// setting, recovery copy or token is saved on the device. Every change still
// goes to Yes's server (lib/serverSettings), which is the one copy that stays
// between launches and travels between devices.

import { memGet, memKeys, memRemove, memSet } from "./memory";
import { mirrorSetting } from "./serverSettings";

/** A stored value (from this session's memory), or null. */
export const storedItem = (key: string): string | null => memGet(key);

/** Every key this session has stored (for clearing or looking through them). */
export const storedKeys = (): string[] => memKeys();

/** Forget a value; the server's copy follows too (see lib/serverSettings). */
export function safeRemoveItem(key: string): void {
  memRemove(key);
  mirrorSetting(key);
}

/** Keep a value for this session; false when it could not be kept. The server's copy follows too. */
export function safeSetItem(key: string, value: string): boolean {
  if (!key.startsWith("yes.")) return false;
  memSet(key, value);
  mirrorSetting(key);
  return true;
}

/** What `key` holds as JSON, or `fallback` when nothing (readable) is stored. */
export function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = memGet(key);
    return raw == null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

/**
 * Saved settings over their defaults: what an older version saved keeps its
 * value, a setting added since gets its default. `defaults` when nothing
 * (readable) is stored.
 */
export function loadMerged<T extends object>(key: string, defaults: T): T {
  const v = loadJson<Partial<T> | null>(key, null);
  return v && typeof v === "object" ? { ...defaults, ...v } : defaults;
}
