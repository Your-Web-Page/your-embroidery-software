// The machine data's own rules: the stored keys (lib/needleSetup) and which
// copy wins. The keys belong to the signed-in account: lib/cloudSettings keeps
// them in its record on the server, and the shared settings file in the
// server's folder leaves them alone. This small module keeps those two from
// importing each other, and holds no browser code, so Node tests it
// (machineData.test.ts).

/** The machine setups and their needle boards. */
export const MACHINES_KEY = "yes.machines.v1";
/** The machine a new design starts with. */
export const LAST_MACHINE_KEY = "yes.machines.last";
/** The hoop a new design starts in. */
export const LAST_HOOP_KEY = "yes.hoop.last";
/** When this device last saved them to its account. */
export const MACHINES_SAVED_AT_KEY = "yes.machines.savedAt";
/** The account these machines on this device belong to. */
export const MACHINES_ACCOUNT_KEY = "yes.machines.account";
/** "1" while a change here has not reached the account yet. */
export const MACHINES_PENDING_KEY = "yes.machines.pending";

export const MACHINE_KEYS = [MACHINES_KEY, LAST_MACHINE_KEY, LAST_HOOP_KEY] as const;

/**
 * What this device keeps about its copy (and never sends): when it saved, whose
 * it is, and whether a save is still on its way. They stay on the device: in
 * the shared settings file they would tell another browser — or another
 * account — that these machines are its own.
 */
export const MACHINE_DEVICE_KEYS = [MACHINES_SAVED_AT_KEY, MACHINES_ACCOUNT_KEY, MACHINES_PENDING_KEY] as const;

/**
 * The copy to use: the account's when it saved after this device did, so the
 * machine a designer set up on the phone shows on the computer, and the one
 * they set up on the computer shows on the phone.
 */
export function newerCopy(localAt: string, remoteAt: string): "local" | "remote" {
  if (!remoteAt) return "local";
  // a device that never saved them has nothing to keep against the account's copy
  if (!localAt) return "remote";
  return remoteAt > localAt ? "remote" : "local";
}
