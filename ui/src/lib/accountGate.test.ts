// The sign-in decision (npm run test:match accountGate): only a healthy server
// that says its CMS is off opens the editor without an account; everything
// else, including answers that are not ours, opens the sign-in screen.

import { accountsFromHealth } from "./accountGate";

let failed = 0;
const check = (ok: boolean, msg: string) => {
  if (!ok) {
    failed++;
    console.log("FAIL", msg);
  }
};

check(accountsFromHealth(200, { yes: true, cloud: true }), "a server with accounts on requires sign-in");
check(!accountsFromHealth(200, { yes: true, cloud: false }), "a server with its CMS off opens the editor");
check(accountsFromHealth(503, { yes: true, cloud: false }), "a CMS that is starting fails closed");
check(accountsFromHealth(503, null), "an unreadable 503 fails closed");
check(accountsFromHealth(200, null), "a page that is not our server (HTML) fails closed");
check(accountsFromHealth(200, {}), "an answer without the flags fails closed");
check(accountsFromHealth(404, null), "no health route fails closed");

console.log(failed ? `${failed} FAILED` : "ok  sign-in rule");
if (failed) throw new Error(`${failed} sign-in rule checks failed`);
