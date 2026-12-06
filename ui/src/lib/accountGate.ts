// The sign-in rule: the editor opens only after an account is signed in. The
// one exception is a local server started with its CMS off (CMS_DISABLE),
// which says so on /api/health. Everything uncertain — a server that cannot be
// reached, a CMS that is starting, a page served as a plain file — fails
// closed, so no editor opens whose server requests would all be refused.

/**
 * Whether an account is required, from the same-origin /api/health answer.
 * Only a 200 that says `yes` with its CMS off opens the editor directly.
 */
export function accountsFromHealth(status: number, body: { yes?: unknown; cloud?: unknown } | null): boolean {
  if (status !== 200) return true;
  return !(body?.yes === true && body.cloud === false);
}
