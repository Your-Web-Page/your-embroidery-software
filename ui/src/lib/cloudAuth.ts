// The signed-in Yes Cloud token, read without importing the cloud client. The
// editor's own server API (serverFiles.ts) and the optional AI use this same
// token; keeping it in a tiny module avoids a cloud.ts ↔ platform.ts cycle.

export const CLOUD_AUTH_KEY = "yes.cloud.auth";
export const CLOUD_SERVER_KEY = "yes.cloud.server";

/** The app's own server, unless the user signed in to another one. */
export const DEFAULT_SERVER = "https://embroidery.yourwebpage.ca";

/**
 * The server this device uses (the one it signed in to, else the default).
 * The desktop and phone builds read the Windows and Google font folders from
 * it: the UI inside the app carries only the small folders.
 */
export function storedCloudServer(): string {
  const saved = typeof localStorage === "undefined" ? "" : (localStorage.getItem(CLOUD_SERVER_KEY) || "").trim();
  return (saved || DEFAULT_SERVER).replace(/\/+$/, "");
}

export function storedCloudToken(): string | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const auth = JSON.parse(localStorage.getItem(CLOUD_AUTH_KEY) || "null") as { token?: unknown } | null;
    return typeof auth?.token === "string" && auth.token ? auth.token : null;
  } catch {
    return null;
  }
}

/**
 * The account plus the server it belongs to. Two self-hosted servers both
 * start with account id 1, so the account id alone is not a safe storage key.
 */
export function storedCloudAccountKey(): string | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const auth = JSON.parse(localStorage.getItem(CLOUD_AUTH_KEY) || "null") as { user?: { id?: unknown }; server?: unknown } | null;
    if (auth?.user?.id == null) return null;
    return `${typeof auth.server === "string" ? auth.server : ""}|${auth.user.id}`;
  } catch {
    return null;
  }
}
