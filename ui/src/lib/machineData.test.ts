// The machine data's rules in Node: the keys the account keeps, and which copy
// of them wins when a phone and a computer both changed them.

import { existsSync, readFileSync } from "node:fs";
import { MACHINE_KEYS, MACHINES_SAVED_AT_KEY, newerCopy } from "./machineData";

const check = (ok: boolean, name: string) => {
  if (!ok) throw new Error(name);
  console.log(`ok   ${name}`);
};

check(MACHINE_KEYS.length === 3, "the machines, the last machine and the last hoop travel together");
check(MACHINE_KEYS.includes("yes.machines.v1"), "the machine setups are one of them");
check(
  MACHINE_KEYS.every((key) => key.startsWith("yes.")),
  "every key is the editor's own",
);

// The account's copy is the one the editor should show when it is newer.
check(newerCopy("2026-12-14T10:00:00.000Z", "2026-12-14T11:00:00.000Z") === "remote", "the account's later copy wins");
check(newerCopy("2026-12-14T11:00:00.000Z", "2026-12-14T10:00:00.000Z") === "local", "this device's later copy wins");
check(newerCopy("2026-12-14T11:00:00.000Z", "2026-12-14T11:00:00.000Z") === "local", "the same time keeps this device's copy");
// A phone that never saved them takes the account's: the machines set up on
// the computer are there on the first sign-in.
check(newerCopy("", "2026-12-14T11:00:00.000Z") === "remote", "a new device takes the account's machines");
// A device with machines and no account record yet keeps them (they are sent up).
check(newerCopy("2026-12-14T11:00:00.000Z", "") === "local", "a device with no account copy keeps its own");
check(MACHINES_SAVED_AT_KEY.startsWith("yes."), "the saved time is a stored key too");
// The server keeps only these keys per account: each one must be on its list,
// or the account's record would refuse the machines this device sends.
const at = (path: string) => (existsSync(`../${path}`) ? `../${path}` : path);
const cloud = readFileSync(at("server/cloud.mjs"), "utf8");
for (const key of MACHINE_KEYS) check(cloud.includes(`"${key}"`), `the server keeps ${key} in the account`);
check(cloud.includes('head === "settings"'), "the server has the account settings route");

console.log("all passed");
