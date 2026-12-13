// The storage scope of a signed-in account.
//
// The recovery copy, the start screen's recent designs and the dirty flag are
// kept per account, so two people sharing a browser never see each other's
// work. The key is the server the account lives on plus its id, because two
// self-hosted servers both start at account id 1.
//
// The server is a web address, and people write it in several ways
// ("https://example.com", "https://example.com/", "HTTPS://Example.com:443").
// The scope is hashed from the normal form of the address, so all of them are
// the same account, and a change of spelling does not lose the work saved
// under the old ones (the editor adopts those keys once: store.ts,
// adoptLegacyOwnerKeys).

/** The normal form of a server address: one spelling for one server. */
export function normalServer(server: string): string {
  const text = server.trim();
  try {
    const u = new URL(text);
    // the same origin, whatever the case, a trailing slash or a default port
    return `${u.protocol}//${u.host}`.toLowerCase();
  } catch {
    return text.toLowerCase().replace(/\/+$/, "");
  }
}

/** FNV-1a: a short id for a long account key. */
function hash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

/** The scope of an account key ("<server>|<id>", or the id alone): a short, stable id. */
export function accountScope(key: string | null): string {
  if (!key) return "";
  const cut = key.lastIndexOf("|");
  const server = cut >= 0 ? normalServer(key.slice(0, cut)) : "";
  const id = cut >= 0 ? key.slice(cut + 1) : key.trim();
  if (!id) return "";
  return `a${hash(`${server}|${id}`)}`;
}

/** How older versions wrote an account key into a storage key. */
export const legacyScope = (key: string): string => key.replace(/[^a-zA-Z0-9_-]/g, "_");

/**
 * The account id at the end of an older version's scope: "https___host_1" →
 * "1", and a trailing slash in the address ("…_host__1") gives the same.
 */
export const scopeAccountId = (scope: string): string => {
  const trimmed = scope.replace(/[^a-zA-Z0-9]+$/, "");
  return trimmed.slice(trimmed.lastIndexOf("_") + 1);
};

/** The part of `Storage` this needs (a test can pass an object). */
export interface KeyStore {
  readonly length: number;
  key(i: number): string | null;
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

/**
 * Take over what an older version saved for this account: its keys were
 * `<base>.<server as written><id>`, so a change of spelling — http for https,
 * a trailing slash, a port — left the recovery copy and the recents under a
 * key nothing looked for. Each `<base>` is copied to this account's scope once
 * (and the old key dropped), and never over a value already there. Returns
 * the keys that were taken over.
 */
export function adoptLegacyKeys(store: KeyStore, bases: string[], key: string, scope: string): string[] {
  const cut = key.lastIndexOf("|");
  const id = (cut >= 0 ? key.slice(cut + 1) : key).trim();
  const old = legacyScope(key);
  const taken: string[] = [];
  for (const base of bases) {
    const mine = `${base}.${scope}`;
    try {
      if (store.getItem(mine) != null) continue;
      // this account's own older key, else the one older key of this account id
      const wanted = [`${base}.${old}`, ...(id ? [`${base}.${id}`] : [])];
      let from = wanted.find((k) => store.getItem(k) != null) ?? null;
      if (!from && id) {
        const others: string[] = [];
        for (let i = 0; i < store.length; i++) {
          const k = store.key(i);
          if (k?.startsWith(`${base}.`) && scopeAccountId(k.slice(base.length + 1)) === id) others.push(k);
        }
        if (others.length === 1) from = others[0];
      }
      const value = from ? store.getItem(from) : null;
      if (from && value != null) {
        store.setItem(mine, value);
        store.removeItem(from);
        taken.push(mine);
      }
    } catch {
      // a full or blocked storage: the copy stays where it is for the next launch
    }
  }
  return taken;
}
