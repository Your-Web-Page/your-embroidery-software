// Machine settings: the one place for the machine you sew on, the hoops on it
// and the needle that sews each design colour. Pick the machine at the top,
// add or remove its hoops, add a needle, then choose the needle for every
// colour in the design. A machine is a device: its needles keep their colours
// for every design you open here. A new design opens this screen first.

import { Plus, TrashBin as Trash2 } from "@gravity-ui/icons";
import { useState } from "react";
import { activeThreadOf, useStore } from "../store";
import { profileValues } from "../lib/machines";
import { fieldShape, fieldShapeRadius, type FieldShape } from "../lib/materials";
import { fitHoopToDesign } from "../lib/actions";
import { assignNeedlesForSetup, designColours, needleOfThread, partThreadIds } from "../lib/needleBoard";
import { assignColoursToNeedle, assignToNeedle, changeNeedleColour } from "../lib/needleBoardStore";
import {
  MAX_NEEDLES,
  type MachineSetup,
  hoopCopy,
  newMachineSetup,
  ownMachineCopy,
  profileOfSetup,
  rememberHoop,
  rememberSetup,
  removeMachineSetup,
  sameHoop,
  saveMachineSetup,
  setupById,
  setupOfDesign,
  setupSpools,
  spoolsOf,
  useMachineSetups,
} from "../lib/needleSetup";
import type { DesignObject, Hoop } from "../types";
import { Btn, Dialog, Num, SelectBox, TextInput } from "./ui";

const formatMm = (h: { width: number; height: number }) => `${h.width} × ${h.height} mm`;

/** The shape of a hoop in a few words: square, rounded, oval or round. */
const shapeWord = (h: Hoop) => {
  const shape = fieldShape(h);
  if (shape === "square") return "";
  if (shape === "oval") return h.width === h.height ? "round" : "oval";
  return "rounded";
};

export function NeedleDialog({ onClose }: { onClose: () => void }) {
  const doc = useStore((s) => s.doc);
  const selection = useStore((s) => s.selection);
  const activeThread = useStore((s) => activeThreadOf(s));
  const commit = useStore((s) => s.commit);
  const setups = useMachineSetups();
  // no machine is bundled: a new install starts with the Add machine button
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [renameName, setRenameName] = useState("");
  const [newName, setNewName] = useState("");
  const [newNeedles, setNewNeedles] = useState(6);
  const [hoopsOpen, setHoopsOpen] = useState(false);
  const [newHoopName, setNewHoopName] = useState("");
  const [newW, setNewW] = useState(100);
  const [newH, setNewH] = useState(100);
  const [newShape, setNewShape] = useState<FieldShape>("oval");

  const setup = setupOfDesign(doc.machine.profile);
  const mine = setups.filter((s) => s.mine);
  const bundled = setups.filter((s) => !s.mine && s.id !== "doc");
  const spools = spoolsOf(setup, doc.threads);
  const profile = profileOfSetup(setup);
  const hoops = setup.hoops;
  const selectionCount = selection.length;
  // a new design has no parts yet: the screen sets the machine and hoop first
  const fresh = doc.objects.length === 0;

  const needleOfColour = (id: string) => {
    const n = needleOfThread(doc.threads.find((t) => t.id === id));
    return n >= 0 && n < spools.length ? n : -1;
  };
  const objectNeedles = (o: DesignObject) => [
    ...new Set(
      partThreadIds(o)
        .map(needleOfColour)
        .filter((n) => n >= 0),
    ),
  ];
  const needlesById = new Map(doc.objects.map((o) => [o.id, objectNeedles(o)]));
  const partsOf = (index: number) => doc.objects.filter((o) => needlesById.get(o.id)?.includes(index)).map((o) => o.id);
  const colours = designColours(doc);
  const activeColour = doc.threads.find((t) => t.id === (activeThread ?? doc.threads[0]?.id));
  const activeNeedleRaw = needleOfThread(activeColour);
  const activeNeedle = activeNeedleRaw >= 0 && activeNeedleRaw < spools.length ? activeNeedleRaw : -1;

  /** The board as a machine of your own, so a listed machine is never changed. */
  const fork = (): MachineSetup => ownMachineCopy(setup, spools, doc.hoop);

  const switchTo = (id: string, keep = true) => {
    commit((d) => {
      const nextSetup = setupById(id);
      const threads = nextSetup ? assignNeedlesForSetup(d, nextSetup, keep) : d.threads;
      return {
        ...d,
        ...(threads !== d.threads ? { threads } : {}),
        machine: { ...d.machine, profile: id },
      };
    });
    rememberSetup(id);
  };

  const pickMachine = (id: string) => {
    const next = setupById(id);
    if (!next) return;
    setRenaming(false);
    const values = next.base === "doc" ? null : profileValues(profileOfSetup(next));
    // a preset without a cutter clears the old one (as the Design tab does);
    // every colour moves to a needle of the new machine
    commit((d) => {
      const threads = assignNeedlesForSetup(d, next, false);
      return {
        ...d,
        ...(threads !== d.threads ? { threads } : {}),
        machine: values ? { ...d.machine, cutter: undefined, cutOver: undefined, ...values, profile: next.id } : { ...d.machine, profile: next.id },
      };
    });
    rememberSetup(next.id);
    useStore.getState().toast(`${next.name} selected`, "success");
  };

  const setNeedles = (n: number) => {
    const count = Math.max(1, Math.min(MAX_NEEDLES, Math.round(n)));
    if (count === setup.needles) return;
    const target = fork();
    const grown = { ...target, needles: count };
    saveMachineSetup({ ...grown, threads: setupSpools(grown) });
    const forked = target.id !== setup.id;
    commit((d) => {
      const threads = assignNeedlesForSetup(d, grown, true);
      return {
        ...d,
        ...(threads !== d.threads ? { threads } : {}),
        ...(forked ? { machine: { ...d.machine, profile: target.id } } : {}),
      };
    });
    if (forked) rememberSetup(target.id);
  };

  const setSpool = (i: number, color: string) => {
    changeNeedleColour(i, color);
  };

  const assign = (i: number) => {
    const r = assignToNeedle(selection, i);
    if (!r) return;
    const s = useStore.getState();
    if (r.count) {
      const many = r.threadIds.length > 1 ? ` in ${r.threadIds.length} colours` : "";
      s.toast(`${r.count} part${r.count === 1 ? "" : "s"}${many} now sew with needle ${i + 1}`, "success");
    } else s.toast(`Needle ${i + 1} is the active needle — the next parts you draw use it`, "info");
  };

  const assignColour = (threadId: string, i: number) => {
    if (i < 0 || !spools[i]) return;
    const r = assignColoursToNeedle([threadId], i);
    if (!r) return;
    const t = doc.threads.find((x) => x.id === threadId);
    const name = t?.name || t?.color.toUpperCase() || "Colour";
    const s = useStore.getState();
    s.toast(`“${name}” now sews with needle ${i + 1}${r.count > 1 ? ` — ${r.count} parts follow` : ""}`, "success");
  };

  const showColourParts = (threadId: string) => {
    const ids = doc.objects.filter((o) => partThreadIds(o).includes(threadId)).map((o) => o.id);
    if (ids.length) useStore.getState().select(ids);
  };

  const showNeedleParts = (i: number) => {
    const ids = partsOf(i);
    if (!ids.length) return;
    useStore.getState().select(ids);
    useStore.getState().toast(`${ids.length} part${ids.length === 1 ? "" : "s"} sew with needle ${i + 1}`, "info");
  };

  const addMachine = () => {
    const taken = setups.some((s) => s.name.toLowerCase() === newName.trim().toLowerCase());
    if (taken) {
      useStore.getState().toast("A machine with that name is already here — give it another name", "error");
      return;
    }
    const made = newMachineSetup(newName, newNeedles);
    saveMachineSetup(made);
    // the new machine starts in its own hoop, with every colour on a needle
    commit((d) => ({ ...d, threads: assignNeedlesForSetup(d, made, false), machine: { ...d.machine, profile: made.id }, hoop: hoopCopy(made.hoops[0]) }));
    rememberSetup(made.id);
    rememberHoop(made.hoops[0]);
    setAdding(false);
    setNewName("");
    useStore.getState().toast(`${made.name} added — choose the needle for each colour`, "success");
  };

  const renameMachine = () => {
    const name = renameName.trim();
    if (!setup.mine || !name) return;
    if (name === setup.name) {
      setRenaming(false);
      return;
    }
    if (setups.some((s) => s.id !== setup.id && s.name.toLowerCase() === name.toLowerCase())) {
      useStore.getState().toast("A machine with that name is already here — give it another name", "error");
      return;
    }
    saveMachineSetup({ ...setup, name });
    setRenaming(false);
    useStore.getState().toast(`“${setup.name}” is now “${name}”`, "success");
  };

  const forgetMachine = () => {
    if (!setup.mine) return;
    if (!confirm(`Forget “${setup.name}” on this device? The design keeps its colours.`)) return;
    removeMachineSetup(setup.id);
    // no machine is bundled: the design falls back to the generic profile
    switchTo("doc", false);
    setRenaming(false);
    useStore.getState().toast(`${setup.name} forgotten`, "info");
  };

  // hoops
  const current = hoops.find((h) => sameHoop(h, doc.hoop));
  const setHoop = (h: Hoop) => {
    commit((d) => ({ ...d, hoop: hoopCopy(h) }));
    rememberHoop(h);
  };
  const pickHoop = (v: string) => {
    if (v === "fit") return fitHoopToDesign();
    const h = hoops[Number(v)];
    if (h) setHoop(h);
  };
  const addHoop = () => {
    const w = Math.max(20, Math.min(2000, Math.round(newW)));
    const h = Math.max(20, Math.min(2000, Math.round(newH)));
    const word = newShape === "oval" ? (w === h ? "round" : "oval") : newShape === "rounded" ? "rounded" : "";
    const name = newHoopName.trim() || `${w} × ${h} mm${word ? ` ${word}` : ""}`;
    if (hoops.some((x) => x.name === name)) {
      useStore.getState().toast("A hoop with that name is already on this machine — give it another name", "error");
      return;
    }
    const radius = fieldShapeRadius(newShape, w, h);
    const hoop: Hoop = { name, width: w, height: h, ...(radius ? { radius } : {}) };
    const target = fork();
    saveMachineSetup({ ...target, hoops: [...target.hoops, hoop] });
    if (target.id !== setup.id) switchTo(target.id);
    setHoop(hoop);
    setNewHoopName("");
    setNewW(100);
    setNewH(100);
    useStore.getState().toast(`${name} added to ${target.name}`, "success");
  };
  const removeHoopAt = (i: number) => {
    const h = hoops[i];
    if (!h || hoops.length <= 1) return;
    const target = fork();
    const next = target.hoops.filter((_, k) => k !== i);
    saveMachineSetup({ ...target, hoops: next });
    if (target.id !== setup.id) switchTo(target.id);
    if (sameHoop(h, doc.hoop) && next[0]) setHoop(next[0]);
    useStore.getState().toast(`${h.name} removed`, "info");
  };

  const needleWord = setup.needles === 1 ? "needle" : "needles";
  const field = profile.field.width > 0 ? `${formatMm(profile.field)} field` : "any field";
  const hoopWord = hoops.length === 1 ? "hoop" : "hoops";
  const facts =
    mine.length === 0
      ? "No machine yet — add yours below, with its needles."
      : `${setup.needles} ${needleWord} · ${setup.mine ? "your machine" : setup.name} · ${hoops.length} ${hoopWord} · ${field}`;

  return (
    <Dialog
      title="Machine settings"
      wide
      onClose={onClose}
      footerClass="max-[700px]:grid max-[700px]:grid-cols-1 max-[700px]:gap-1.5"
      footer={
        <>
          <div className="flex-1 max-[700px]:hidden" />
          <Btn variant="primary" onClick={onClose}>
            {fresh ? "Start designing" : "Done"}
          </Btn>
        </>
      }
    >
      {fresh && (
        <p className="mb-3 mt-0 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">
          {mine.length === 0 ? "Add your machine first: " : "Choose the machine, its hoop and the needle for each colour. "}
          Hoops belong to the machine, so add as many as you use. You can change all of it later.
        </p>
      )}
      <section className="grid gap-2 rounded-[var(--r-lg)] border border-[var(--border)] bg-[var(--bg-3)] p-3" aria-label="Machine and hoop">
        <div className="grid grid-cols-[96px_minmax(0,1fr)] items-center gap-2 max-[700px]:grid-cols-1 max-[700px]:gap-1">
          <label className="text-[length:var(--fs-sm)] font-semibold text-[var(--muted)]" htmlFor="nd-machine">
            Machine
          </label>
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <SelectBox id="nd-machine" value={setup.id} onChange={(e) => pickMachine(e.target.value)} title="The machine you sew on — its needles and hoops">
              {mine.length > 0 && (
                <optgroup label="My machines">
                  {mine.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.needles})
                    </option>
                  ))}
                </optgroup>
              )}
              {bundled.length > 0 && (
                <optgroup label="Bundled">
                  {bundled.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.needles})
                    </option>
                  ))}
                </optgroup>
              )}
              {setup.id === "doc" && <option value="doc">Generic (design hoop)</option>}
            </SelectBox>
            <Btn size="small" icon={<Plus width={13} height={13} />} onClick={() => setAdding((v) => !v)} title="Add a machine of your own, with its own hoops and needles">
              Add machine
            </Btn>
            {setup.mine && (
              <Btn
                size="small"
                onClick={() => {
                  setRenameName(setup.name);
                  setRenaming((v) => !v);
                }}
                title="Change the name of this machine"
                aria-expanded={renaming}
              >
                Rename
              </Btn>
            )}
          </div>
        </div>
        <p className="m-0 pl-[calc(var(--sp-unit)*26)] text-[length:var(--fs-xs)] text-[var(--muted)] max-[700px]:pl-0">{facts}</p>

        {adding && (
          <form
            className="flex flex-wrap items-end gap-2 rounded-[var(--r-md)] border border-[var(--border)] bg-[var(--bg-2)] p-2"
            aria-label="Add a machine"
            onSubmit={(e) => {
              e.preventDefault();
              addMachine();
            }}
          >
            <label className="grid min-w-0 flex-[1_1_160px] gap-1 text-[length:var(--fs-xs)] text-[var(--muted)]">
              <span>Name</span>
              <TextInput autoFocus value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="My machine" aria-label="Machine name" />
            </label>
            <label className="grid min-w-0 flex-[0_0_96px] gap-1 text-[length:var(--fs-xs)] text-[var(--muted)]">
              <span>Needles</span>
              <Num value={newNeedles} onChange={setNewNeedles} min={1} max={MAX_NEEDLES} step={1} digits={0} label="Needles" live />
            </label>
            <Btn type="submit" variant="primary" size="small" disabled={!newName.trim()} title="Save this machine on this device">
              Add
            </Btn>
            <Btn type="button" size="small" variant="subtle" onClick={() => setAdding(false)}>
              Cancel
            </Btn>
          </form>
        )}

        {renaming && setup.mine && (
          <form
            className="flex flex-wrap items-end gap-2 rounded-[var(--r-md)] border border-[var(--border)] bg-[var(--bg-2)] p-2"
            onSubmit={(e) => {
              e.preventDefault();
              renameMachine();
            }}
          >
            <label className="grid min-w-0 flex-[1_1_160px] gap-1 text-[length:var(--fs-xs)] text-[var(--muted)]">
              <span>Name</span>
              <TextInput autoFocus value={renameName} onChange={(e) => setRenameName(e.target.value)} aria-label="Machine name" />
            </label>
            <Btn type="submit" variant="primary" size="small" disabled={!renameName.trim()} title="Save the new name on this device">
              Save
            </Btn>
            <Btn type="button" size="small" variant="subtle" onClick={() => setRenaming(false)}>
              Cancel
            </Btn>
          </form>
        )}

        <div className="grid grid-cols-[96px_minmax(0,1fr)] items-center gap-2 max-[700px]:grid-cols-1 max-[700px]:gap-1">
          <label className="text-[length:var(--fs-sm)] font-semibold text-[var(--muted)]" htmlFor="nd-hoop">
            Hoop
          </label>
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <SelectBox
              id="nd-hoop"
              value={current ? String(hoops.indexOf(current)) : "custom"}
              onChange={(e) => pickHoop(e.target.value)}
              title="A hoop on this machine"
            >
              {!current && <option value="custom">{`Current: ${doc.hoop.name} (${formatMm(doc.hoop)})`}</option>}
              <optgroup label={`On ${setup.name}`}>
                {hoops.map((h, i) => (
                  <option key={i} value={String(i)}>
                    {h.name} — {formatMm(h)}
                    {shapeWord(h) ? ` · ${shapeWord(h)}` : ""}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Custom">
                <option value="fit" disabled={!doc.objects.length}>
                  Fit to the design
                </option>
              </optgroup>
            </SelectBox>
            <Btn size="small" onClick={() => setHoopsOpen((v) => !v)} title="Add or remove the hoops on this machine" aria-expanded={hoopsOpen}>
              Add or remove hoops…
            </Btn>
          </div>
        </div>

        {hoopsOpen && (
          <div className="ml-[calc(var(--sp-unit)*26)] grid gap-2 max-[700px]:ml-0">
            <ul className="m-0 grid list-none gap-1 p-0 [&_li]:flex [&_li]:items-center [&_li]:gap-2 [&_li]:text-[length:var(--fs-sm)]" aria-label={`Hoops on ${setup.name}`}>
              {hoops.map((h, i) => (
                <li key={i}>
                  <span className="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap">{h.name}</span>
                  <span className="text-[length:var(--fs-xs)] tabular-nums text-[var(--muted)]">
                    {formatMm(h)}
                    {shapeWord(h) ? ` · ${shapeWord(h)}` : ""}
                  </span>
                  <Btn
                    size="small"
                    variant="subtle"
                    icon={<Trash2 width={12} height={12} />}
                    onClick={() => removeHoopAt(i)}
                    disabled={hoops.length <= 1}
                    title={hoops.length <= 1 ? "A machine keeps at least one hoop" : `Remove ${h.name} from this machine`}
                  >
                    Remove
                  </Btn>
                </li>
              ))}
            </ul>
            <form
              className="flex flex-wrap items-end gap-2 rounded-[var(--r-md)] border border-[var(--border)] bg-[var(--bg-2)] p-2"
              onSubmit={(e) => {
                e.preventDefault();
                addHoop();
              }}
            >
              <label className="grid min-w-0 flex-[1_1_160px] gap-1 text-[length:var(--fs-xs)] text-[var(--muted)]">
                <span>Name</span>
                <TextInput
                  value={newHoopName}
                  onChange={(e) => setNewHoopName(e.target.value)}
                  placeholder={`${newW} × ${newH} mm${newShape === "oval" ? " round" : newShape === "rounded" ? " rounded" : ""}`}
                  aria-label="Hoop name"
                />
              </label>
              <label className="grid min-w-0 flex-[0_0_96px] gap-1 text-[length:var(--fs-xs)] text-[var(--muted)]">
                <span>Width</span>
                <Num value={newW} onChange={setNewW} min={20} max={2000} step={5} digits={0} unit="mm" label="Hoop width" live />
              </label>
              <label className="grid min-w-0 flex-[0_0_96px] gap-1 text-[length:var(--fs-xs)] text-[var(--muted)]">
                <span>Height</span>
                <Num value={newH} onChange={setNewH} min={20} max={2000} step={5} digits={0} unit="mm" label="Hoop height" live />
              </label>
              <label className="grid min-w-0 flex-[1_1_160px] gap-1 text-[length:var(--fs-xs)] text-[var(--muted)]">
                <span>Shape</span>
                <SelectBox
                  value={newShape}
                  onChange={(e) => setNewShape(e.target.value as FieldShape)}
                  aria-label="Hoop shape"
                  title="Square corners, rounded corners or a full oval (a circle when the sides are equal)"
                >
                  <option value="oval">{newW === newH ? "Round" : "Oval"}</option>
                  <option value="rounded">Rounded</option>
                  <option value="square">Square</option>
                </SelectBox>
              </label>
              <Btn type="submit" variant="primary" size="small" title="Add this hoop to the machine">
                Add hoop
              </Btn>
              <Btn type="button" size="small" variant="subtle" onClick={() => setHoopsOpen(false)}>
                Done
              </Btn>
            </form>
          </div>
        )}

        <div className="grid grid-cols-[96px_minmax(0,1fr)] items-center gap-2 max-[700px]:grid-cols-1 max-[700px]:gap-1">
          <span className="text-[length:var(--fs-sm)] font-semibold text-[var(--muted)]">Needles</span>
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <Num value={setup.needles} onChange={setNeedles} min={1} max={MAX_NEEDLES} step={1} digits={0} label="Needles on the machine" />
            <Btn
              size="small"
              icon={<Plus width={13} height={13} />}
              onClick={() => setNeedles(setup.needles + 1)}
              disabled={setup.needles >= MAX_NEEDLES}
              title={setup.needles >= MAX_NEEDLES ? `This editor holds up to ${MAX_NEEDLES} needles` : `Add needle ${setup.needles + 1}`}
            >
              Add needle
            </Btn>
            <Btn
              size="small"
              variant="subtle"
              onClick={() => setNeedles(setup.needles - 1)}
              disabled={setup.needles <= 1}
              title="Remove the last needle from the board"
            >
              Remove needle
            </Btn>
            <span className="flex-[1_1_100%] text-[length:var(--fs-xs)] text-[var(--muted)]">Add the needles this machine has. Changing a listed machine makes your own copy.</span>
          </div>
        </div>
      </section>

      <div className="mt-4 flex flex-wrap items-baseline gap-1 max-[700px]:grid [&_h3]:m-0 [&_h3]:text-[length:var(--fs-md)] [&_h3]:font-semibold [&_p]:m-0 [&_p]:flex-[1_1_240px] [&_p]:text-[length:var(--fs-xs)] [&_p]:text-[var(--muted)] max-[700px]:[&_p]:flex-none">
        <h3>Needle board</h3>
        <p>
          {fresh
            ? "These are the needles this machine has. Change a needle's colour at any time."
            : selectionCount
              ? `${selectionCount} part${selectionCount === 1 ? "" : "s"} selected — tap the needle that should sew ${selectionCount === 1 ? "it" : "its colour"}.`
              : "Select parts on the canvas, then tap a needle. With nothing selected, a needle becomes the active needle for new parts."}
        </p>
      </div>

      <div className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(158px,1fr))] gap-2 max-[700px]:grid-cols-2" role="list">
        {spools.map((spool, i) => {
          const parts = partsOf(i);
          const on =
            selectionCount > 0
              ? selection.every((id) => {
                  const ns = needlesById.get(id) ?? [];
                  return ns.length > 0 && ns.every((n) => n === i);
                })
              : !fresh && activeNeedle === i;
          const named = spool.name && spool.name.toUpperCase() !== spool.color.toUpperCase();
          const meta = [spool.brand, spool.code].filter(Boolean).join(" ") || (named ? spool.color.toUpperCase() : "");
          return (
            <div className={`grid gap-1.5 rounded-[var(--r-lg)] border p-2 shadow-[var(--shadow-sm)] max-[700px]:p-1.5 ${on ? "border-[var(--text)] bg-[var(--accent-soft)]" : "border-[var(--border)] bg-[var(--bg-3)]"}`} role="listitem" key={i}>
              <div className="flex min-w-0 items-center gap-1.5">
                <span className={`grid size-[calc(var(--sp-unit)*5.5)] flex-none place-items-center rounded-[var(--r-full)] border text-[length:var(--fs-xs)] font-semibold ${on ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]" : "border-[var(--border)] bg-[var(--bg-2)]"}`} title={`Needle ${i + 1}`}>
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap text-[length:var(--fs-sm)] font-semibold">{spool.name || spool.color.toUpperCase()}</span>
                {!fresh && !selectionCount && i === activeNeedle && (
                  <span className="flex-none rounded-[var(--r-full)] bg-[var(--accent)] px-1.5 py-px text-[length:var(--fs-xs)] font-semibold leading-[var(--lh-normal)] text-[var(--accent-fg)]" title="The needle new parts use">
                    Active
                  </span>
                )}
                <input
                  type="color"
                  className="size-[calc(var(--sp-unit)*6.5)] flex-none cursor-pointer appearance-none rounded-[var(--r-full)] border-0 bg-transparent p-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--select)] max-[700px]:size-[calc(var(--sp-unit)*8.5)] [&::-webkit-color-swatch]:rounded-[var(--r-full)] [&::-webkit-color-swatch]:border [&::-webkit-color-swatch]:border-[var(--swatch-edge)] [&::-webkit-color-swatch-wrapper]:p-0 [&::-moz-color-swatch]:rounded-[var(--r-full)] [&::-moz-color-swatch]:border [&::-moz-color-swatch]:border-[var(--swatch-edge)]"
                  value={spool.color}
                  aria-label={`Colour in needle ${i + 1}`}
                  title="Choose the colour in this needle — the colour loaded in it changes too"
                  onChange={(e) => setSpool(i, e.target.value)}
                />
              </div>
              <p className="m-0 min-h-3.5 overflow-hidden text-ellipsis whitespace-nowrap text-[length:var(--fs-2xs)] text-[var(--muted)]" title={meta || spool.color.toUpperCase()}>
                {meta || spool.color.toUpperCase()}
              </p>
              {!fresh && (
                <div className="flex items-center gap-1 max-[700px]:grid max-[700px]:grid-cols-1 [&>*]:min-w-0 [&>*]:flex-1 max-[700px]:[&>*]:min-h-11">
                  <Btn
                    size="small"
                    variant={on ? "primary" : "secondary"}
                    onClick={() => assign(i)}
                    title={
                      selectionCount
                        ? `Sew the selected colours with needle ${i + 1}`
                        : i === activeNeedle
                          ? `Needle ${i + 1} is the active needle for new parts`
                          : `Use needle ${i + 1} for new parts`
                    }
                  >
                    {selectionCount ? `Sew selection` : i === activeNeedle ? "Active needle" : `Use needle ${i + 1}`}
                  </Btn>
                  <Btn
                    type="button"
                    variant="subtle"
                    size="small"
                    onClick={() => showNeedleParts(i)}
                    disabled={!parts.length}
                    title="Select every part sewn with this needle"
                  >
                    {parts.length ? `${parts.length} part${parts.length === 1 ? "" : "s"}` : "No parts"}
                  </Btn>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {!fresh && colours.length > 0 && (
        <section className="mt-4" aria-label="Colours">
          <div className="mt-4 flex flex-wrap items-baseline gap-1 max-[700px]:grid [&_h3]:m-0 [&_h3]:text-[length:var(--fs-md)] [&_h3]:font-semibold [&_p]:m-0 [&_p]:flex-[1_1_240px] [&_p]:text-[length:var(--fs-xs)] [&_p]:text-[var(--muted)] max-[700px]:[&_p]:flex-none">
            <h3>Colours</h3>
            <p>Pick the needle that sews each colour in the design. Every part of a colour follows it; tap a colour to select its parts.</p>
          </div>
          <ul className="m-0 mt-2 grid max-h-[34vh] list-none gap-1 overflow-auto p-0 [&_li]:grid [&_li]:grid-cols-[minmax(0,1fr)_190px] [&_li]:items-center [&_li]:gap-2 [&_li]:rounded-[var(--r-md)] [&_li]:border [&_li]:border-[var(--border)] [&_li]:bg-[var(--bg-3)] [&_li]:px-2 [&_li]:py-1 max-[700px]:[&_li]:grid-cols-1">
            {colours.map(({ thread: t, parts }) => {
              const i = needleOfThread(t);
              const name = t.name || t.color.toUpperCase();
              const selected = selection.some((id) => doc.objects.some((o) => o.id === id && partThreadIds(o).includes(t.id)));
              return (
                <li key={t.id} className={selected ? "!border-[var(--text)] !bg-[var(--accent-soft)]" : ""}>
                  <Btn type="button" variant="subtle" size="small" className="w-full justify-start gap-2" onClick={() => showColourParts(t.id)} title={`Select every part of ${name}`}>
                    <span className="size-4 shrink-0 rounded-[var(--r-full)]" style={{ background: t.color}} />
                    <span className="truncate">{name}</span>
                    <span className="ml-auto text-xs text-muted">
                      {parts} part{parts === 1 ? "" : "s"}
                    </span>
                  </Btn>
                  <SelectBox
                    value={String(i >= 0 && i < spools.length ? i : "")}
                    onChange={(e) => {
                      if (e.target.value !== "") assignColour(t.id, Number(e.target.value));
                    }}
                    aria-label={`Needle for ${name}`}
                    title={`The needle that sews ${name}`}
                  >
                    {i < 0 || i >= spools.length ? <option value="">Pick a needle</option> : null}
                    {spools.map((s, k) => (
                      <option key={k} value={k}>
                        {k + 1} · {s.name || s.color.toUpperCase()}
                      </option>
                    ))}
                  </SelectBox>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {setup.mine && (
        <div className="mt-3 flex justify-start">
          <Btn size="small" variant="subtle" icon={<Trash2 width={13} height={13} />} onClick={forgetMachine} title="Remove this machine from this device">
            Forget this machine
          </Btn>
        </div>
      )}
    </Dialog>
  );
}
