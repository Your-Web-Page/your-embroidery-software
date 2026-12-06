// A file dropped on the sign-in screen waits here for the account gate: it must
// not open into a workspace that the gate is about to replace with the
// account's own recovery copy.

let pending: File | null = null;
// The gate is assumed open until /api/health says otherwise: a file dropped in
// the first moments must not open into a workspace the gate then replaces.
let gate = true;

/** Whether the sign-in screen is showing (its workspace is not set up yet). */
export function setGateOpen(open: boolean): void {
  gate = open;
}

export function gateOpen(): boolean {
  return gate;
}

export function holdDroppedFile(file: File): void {
  pending = file;
}

export function takeDroppedFile(): File | null {
  const file = pending;
  pending = null;
  return file;
}
