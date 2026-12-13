// The storage scope of a signed-in account: one id for one account, whatever
// way its server address is written (npm run test:match accountScope).

import { accountScope, adoptLegacyKeys, legacyScope, normalServer, scopeAccountId, type KeyStore } from "./accountScope";

let failed = 0;
const check = (ok: boolean, msg: string) => {
  if (!ok) {
    failed++;
    console.log("FAIL", msg);
  } else console.log("ok  ", msg);
};

check(normalServer("https://example.com/") === "https://example.com", "a trailing slash is the same server");
check(normalServer("HTTPS://Example.COM") === "https://example.com", "the case of the address does not matter");
check(normalServer("https://example.com:443") === "https://example.com", "a default port is the same server");
check(normalServer("https://example.com/app/") === "https://example.com", "the server is its origin");

const a = accountScope("https://embroidery.example.ca|1");
const b = accountScope("https://embroidery.example.ca/|1");
const c = accountScope("HTTPS://Embroidery.Example.ca:443|1");
check(a !== "" && a === b && a === c, "one account, three spellings, one scope");
check(accountScope("https://other.example.ca|1") !== a, "the same id on another server is another account");
check(accountScope("https://embroidery.example.ca|2") !== a, "another id on the same server is another account");
check(accountScope("1") === accountScope("1"), "an old key (the id alone) still gives a scope");
check(accountScope(null) === "", "no account, no scope");
check(/^a[0-9a-z]+$/.test(a), `the scope is short and safe (${a})`);

check(legacyScope("https://embroidery.example.ca|1") === "https___embroidery_example_ca_1", "older versions' key form is recognised");
check(scopeAccountId("https___embroidery_example_ca_1") === "1", "an older key's account id is read");

// A storage like the browser's, to prove an older version's work is found again
function fakeStore(initial: Record<string, string>): KeyStore & { keys: () => string[] } {
  const map = new Map(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    key: (i) => [...map.keys()][i] ?? null,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
    keys: () => [...map.keys()].sort(),
  };
}

const BASES = ["yes.autosave", "yes.autosave.dirty", "yes.autosave.edited.", "yes.recentDesigns"];
const CURRENT = "https://embroidery.yourwebpage.ca|1";
const NEW = accountScope(CURRENT);

// the design saved by an older version, under the key it wrote then
const old = fakeStore({
  "yes.autosave.https___embroidery_yourwebpage_ca_1": "{design}",
  "yes.recentDesigns.https___embroidery_yourwebpage_ca_1": "[rows]",
  "yes.prefs": '{"accent":"#0067c0"}',
});
const taken = adoptLegacyKeys(old, BASES, CURRENT, NEW);
check(taken.length === 2, "the recovery copy and the recents are taken over");
check(old.getItem(`yes.autosave.${NEW}`) === "{design}", "the design is under this account's key");
check(old.getItem(`yes.recentDesigns.${NEW}`) === "[rows]", "the recents are too");
check(old.getItem("yes.autosave.https___embroidery_yourwebpage_ca_1") === null, "the old key is dropped");
check(old.getItem("yes.prefs") != null, "nothing else is touched");

// the same account, its server address written with a trailing slash
const respelled = fakeStore({ "yes.autosave.https___embroidery_yourwebpage_ca__1": "{design}" });
const taken2 = adoptLegacyKeys(respelled, BASES, CURRENT, NEW);
check(taken2.length === 1 && respelled.getItem(`yes.autosave.${NEW}`) === "{design}", "another spelling of the same server is found by the account id");

// a value already here is never replaced
const kept = fakeStore({ [`yes.autosave.${NEW}`]: "{newer}", "yes.autosave.https___embroidery_yourwebpage_ca_1": "{older}" });
check(adoptLegacyKeys(kept, BASES, CURRENT, NEW).length === 0, "an account's own copy is not overwritten");
check(kept.getItem(`yes.autosave.${NEW}`) === "{newer}", "the newer copy stays");

// two accounts of id 1 on two servers: whose copy is it? Nobody's.
const ambiguous = fakeStore({ "yes.autosave.https___a_example_ca_1": "{a}", "yes.autosave.https___b_example_ca_1": "{b}" });
check(adoptLegacyKeys(ambiguous, BASES, CURRENT, NEW).length === 0, "with two candidates, nothing is guessed");

check(adoptLegacyKeys(old, BASES, "1", accountScope("1")).length === 0, "an account with nothing saved takes nothing");

if (failed) {
  console.log(`${failed} failed`);
  process.exit(1);
}
console.log("all passed");
