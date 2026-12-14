// Machine settings: the one place for the machine you sew on, the hoops on it
// and the thread in each needle. Pick the machine at the top, add or remove its
// hoops, add a needle, give each needle its colour, then select parts on the
// canvas and tap the needle that should sew them. A machine is a device: it
// stays threaded for every design you open here. A new design opens this screen
// first.

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useStore } from "../store";
import { profileValues } from "../lib/machines";
import { fieldShape, fieldShapeRadius, type FieldShape } from "../lib/materials";
import { fitHoopToDesign } from "../lib/actions";
import { uid } from "../lib/geometry";
import {
  MAX_NEEDLES,
  type MachineSetup,
  hoopCopy,
  newMachineSetup,
  profileOfSetup,
  rememberHoop,
  rememberSetup,
  removeMachineSetup,
  sameHoop,
  saveMachineSetup,
  setupById,
  setupOfDesign,
  spoolForColour,
  spoolsOf,
  useMachineSetups,
} from "../lib/needleSetup";
import type { Hoop } from "../types";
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

  const threadColour = (id: string | undefined): string | null => {
    const t = doc.threads.find((x) => x.id === id);
    return t ? t.color.toLowerCase() : null;
  };
  const colourOf = new Map(doc.objects.map((o) => [o.id, threadColour(o.thread)]));
  const partsOf = (spool: { color: string }) => {
    const c = spool.color.toLowerCase();
    return doc.objects.filter((o) => colourOf.get(o.id) === c).map((o) => o.id);
  };
  const threadOfObject = (o: { thread?: string }) => doc.threads.find((t) => t.id === o.thread);
  const needleOfObject = (o: { thread?: string }) => {
    const c = threadOfObject(o)?.color.toLowerCase();
    return c ? spools.findIndex((s) => s.color.toLowerCase() === c) : -1;
  };
  const usedColours = new Set(doc.threads.filter((t) => doc.objects.some((o) => o.thread === t.id)).map((t) => t.color.toLowerCase()));
  const boardColours = new Set(spools.map((s) => s.color.toLowerCase()));
  const loose = [...usedColours].filter((c) => !boardColours.has(c));
  const looseIds = doc.objects
    .filter((o) => {
      const c = colourOf.get(o.id);
      return !!c && !boardColours.has(c);
    })
    .map((o) => o.id);

  /** The board as a machine of your own, so a listed machine is never changed. */
  const fork = (): MachineSetup =>
    setup.mine
      ? setup
      : {
          ...setup,
          id: `my:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
          name: setup.base === "doc" ? "My machine" : `My ${setup.name}`,
          mine: true,
          threads: spools,
        };

  const switchTo = (id: string) => {
    commit((d) => ({ ...d, machine: { ...d.machine, profile: id } }));
    rememberSetup(id);
  };

  const pickMachine = (id: string) => {
    const next = setupById(id);
    if (!next) return;
    setRenaming(false);
    const values = next.base === "doc" ? null : profileValues(profileOfSetup(next));
    // a preset without a cutter clears the old one (as the Design tab does)
    commit((d) => ({
      ...d,
      machine: values ? { ...d.machine, cutter: undefined, cutOver: undefined, ...values, profile: next.id } : { ...d.machine, profile: next.id },
    }));
    rememberSetup(next.id);
    useStore.getState().toast(`${next.name} selected`, "success");
  };

  const setNeedles = (n: number) => {
    const count = Math.max(1, Math.min(MAX_NEEDLES, Math.round(n)));
    if (count === setup.needles) return;
    const target = fork();
    const grown = { ...target, needles: count };
    saveMachineSetup({ ...grown, threads: spoolsOf(grown, doc.threads) });
    if (target.id !== setup.id) switchTo(target.id);
  };

  const setSpool = (i: number, color: string) => {
    const old = spools[i];
    const target = fork();
    const next = spools.map((t, k) => (k === i ? spoolForColour(color, doc.threads) : t));
    saveMachineSetup({ ...target, threads: next });
    if (target.id !== setup.id) switchTo(target.id);
    // the parts this needle sews change with its spool
    const oldColour = old?.color.toLowerCase();
    if (!oldColour || oldColour === color.toLowerCase()) return;
    if (next.some((t, k) => k !== i && t.color.toLowerCase() === oldColour)) return;
    const named = spoolForColour(color, doc.threads);
    commit((d) => ({
      ...d,
      threads: d.threads.map((t) => (t.color.toLowerCase() === oldColour ? { ...t, color: named.color, name: named.name || named.color.toUpperCase() } : t)),
    }));
  };

  const assign = (i: number) => {
    const spool = spools[i];
    const s = useStore.getState();
    const hit = s.doc.threads.find((t) => t.color.toLowerCase() === spool.color.toLowerCase());
    const id = hit?.id ?? uid("t");
    const ids = new Set(selection);
    // one step in the history: the part's thread and, if it is new, the colour
    if (ids.size || !hit) {
      s.commit((d) => ({
        ...d,
        threads: hit ? d.threads : [...d.threads, { id, name: spool.name || spool.color.toUpperCase(), color: spool.color, brand: "", code: "" }],
        objects: ids.size ? d.objects.map((o) => (ids.has(o.id) ? { ...o, thread: id } : o)) : d.objects,
      }));
    }
    s.set({ activeThread: id });
    if (ids.size) s.toast(`${ids.size} part${ids.size === 1 ? "" : "s"} now sew with needle ${i + 1}`, "success");
    else s.toast(`Needle ${i + 1} is the active thread — the next parts you draw use it`, "info");
  };

  const assignPart = (o: (typeof doc.objects)[number], i: number) => {
    if (i < 0 || !spools[i]) return;
    const spool = spools[i];
    const s = useStore.getState();
    const id = s.ensureThread(spool.color, spool.name || spool.color.toUpperCase());
    s.updateObject(o.id, { thread: id });
    s.select([o.id]);
    s.toast(`“${o.name || "The part"}” now sews with needle ${i + 1}`, "success");
  };

  const showParts = (ids: string[], i?: number) => {
    if (!ids.length) {
      useStore.getState().toast(i == null ? "No parts are off the needle board" : `No parts sew with needle ${(i ?? 0) + 1} yet`, "info");
      return;
    }
    useStore.getState().select(ids);
    useStore
      .getState()
      .toast(
        i == null
          ? `${ids.length} part${ids.length === 1 ? "" : "s"} in colours that are not on a needle`
          : `${ids.length} part${ids.length === 1 ? "" : "s"} sew with needle ${i + 1}`,
        "info",
      );
  };

  const addMachine = () => {
    const taken = setups.some((s) => s.name.toLowerCase() === newName.trim().toLowerCase());
    if (taken) {
      useStore.getState().toast("A machine with that name is already here — give it another name", "error");
      return;
    }
    const made = newMachineSetup(newName, newNeedles);
    saveMachineSetup(made);
    switchTo(made.id);
    // the new machine starts in its own hoop
    commit((d) => ({ ...d, hoop: hoopCopy(made.hoops[0]) }));
    rememberHoop(made.hoops[0]);
    setAdding(false);
    setNewName("");
    useStore.getState().toast(`${made.name} added — give each needle its colour`, "success");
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
    switchTo("doc");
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
      ? "No machine yet — add yours below, with its needles and the thread in each."
      : `${setup.needles} ${needleWord} · ${setup.mine ? "your machine" : setup.name} · ${hoops.length} ${hoopWord} · ${field}`;

  return (
    <Dialog
      title="Machine settings"
      wide
      onClose={onClose}
      footerClass="nd-foot"
      footer={
        <>
          {!fresh && (
            <Btn onClick={() => useStore.getState().setDialog("threads")} title="All thread colours, spool matching and My threads">
              Thread colours…
            </Btn>
          )}
          <div className="spacer" />
          <Btn variant="primary" onClick={onClose}>
            {fresh ? "Start designing" : "Done"}
          </Btn>
        </>
      }
    >
      {fresh && (
        <p className="nd-intro">
          {mine.length === 0 ? "Add your machine first: " : "Choose the machine, its hoop and the thread in each needle. "}
          Hoops belong to the machine, so add as many as you use. You can change all of it later.
        </p>
      )}
      <section className="nd-top" aria-label="Machine and hoop">
        <div className="nd-row">
          <label className="nd-label" htmlFor="nd-machine">
            Machine
          </label>
          <div className="nd-control">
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
            <Btn size="small" icon={<Plus size={13} />} onClick={() => setAdding((v) => !v)} title="Add a machine of your own, with its own hoops and needles">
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
        <p className="nd-facts">{facts}</p>

        {adding && (
          <form
            className="nd-add"
            aria-label="Add a machine"
            onSubmit={(e) => {
              e.preventDefault();
              addMachine();
            }}
          >
            <label className="nd-field">
              <span>Name</span>
              <TextInput autoFocus value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="My machine" aria-label="Machine name" />
            </label>
            <label className="nd-field nd-field-n">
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
            className="nd-add"
            onSubmit={(e) => {
              e.preventDefault();
              renameMachine();
            }}
          >
            <label className="nd-field">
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

        <div className="nd-row">
          <label className="nd-label" htmlFor="nd-hoop">
            Hoop
          </label>
          <div className="nd-control">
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
          <div className="nd-hoop-panel">
            <ul className="nd-hoop-list" aria-label={`Hoops on ${setup.name}`}>
              {hoops.map((h, i) => (
                <li key={i}>
                  <span className="nd-hoop-name">{h.name}</span>
                  <span className="nd-hoop-size">
                    {formatMm(h)}
                    {shapeWord(h) ? ` · ${shapeWord(h)}` : ""}
                  </span>
                  <Btn
                    size="small"
                    variant="subtle"
                    icon={<Trash2 size={12} />}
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
              className="nd-add"
              onSubmit={(e) => {
                e.preventDefault();
                addHoop();
              }}
            >
              <label className="nd-field">
                <span>Name</span>
                <TextInput
                  value={newHoopName}
                  onChange={(e) => setNewHoopName(e.target.value)}
                  placeholder={`${newW} × ${newH} mm${newShape === "oval" ? " round" : newShape === "rounded" ? " rounded" : ""}`}
                  aria-label="Hoop name"
                />
              </label>
              <label className="nd-field nd-field-n">
                <span>Width</span>
                <Num value={newW} onChange={setNewW} min={20} max={2000} step={5} digits={0} unit="mm" label="Hoop width" live />
              </label>
              <label className="nd-field nd-field-n">
                <span>Height</span>
                <Num value={newH} onChange={setNewH} min={20} max={2000} step={5} digits={0} unit="mm" label="Hoop height" live />
              </label>
              <label className="nd-field">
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

        <div className="nd-row">
          <span className="nd-label">Needles</span>
          <div className="nd-control">
            <Num value={setup.needles} onChange={setNeedles} min={1} max={MAX_NEEDLES} step={1} digits={0} label="Needles on the machine" />
            <Btn
              size="small"
              icon={<Plus size={13} />}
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
            <span className="nd-hint">Add the needles this machine has. Changing a listed machine makes your own copy.</span>
          </div>
        </div>
      </section>

      <div className="nd-board-head">
        <h3>Needle board</h3>
        <p>
          {fresh
            ? "These are the colours the machine will sew with. Change a needle's colour at any time."
            : selectionCount
              ? `${selectionCount} part${selectionCount === 1 ? "" : "s"} selected — tap the needle that should sew ${selectionCount === 1 ? "it" : "them"}.`
              : "Select parts on the canvas, then tap a needle. With nothing selected, a needle becomes the active thread."}
        </p>
      </div>

      <div className="nd-board" role="list">
        {spools.map((spool, i) => {
          const parts = partsOf(spool);
          const on = selectionCount > 0 && selection.every((id) => colourOf.get(id) === spool.color.toLowerCase());
          const named = spool.name && spool.name.toUpperCase() !== spool.color.toUpperCase();
          const meta = [spool.brand, spool.code].filter(Boolean).join(" ") || (named ? spool.color.toUpperCase() : "");
          return (
            <div className={`nd-card ${on ? "on" : ""}`} role="listitem" key={i}>
              <div className="nd-card-top">
                <span className="nd-no" title={`Needle ${i + 1}`}>
                  {i + 1}
                </span>
                <span className="nd-name">{spool.name || spool.color.toUpperCase()}</span>
                <input
                  type="color"
                  className="nd-swatch"
                  value={spool.color}
                  aria-label={`Colour in needle ${i + 1}`}
                  title="Choose the colour of the thread in this needle — parts sewn with it change too"
                  onChange={(e) => setSpool(i, e.target.value)}
                />
              </div>
              <p className="nd-meta" title={meta || spool.color.toUpperCase()}>
                {meta || spool.color.toUpperCase()}
              </p>
              {!fresh && (
                <div className="nd-card-actions">
                  <Btn
                    size="small"
                    variant={on ? "primary" : "secondary"}
                    onClick={() => assign(i)}
                    title={`Sew the selection with the thread in needle ${i + 1}`}
                  >
                    {selectionCount ? `Sew selection` : `Use needle ${i + 1}`}
                  </Btn>
                  <button
                    type="button"
                    className="nd-parts"
                    onClick={() => showParts(parts, i)}
                    disabled={!parts.length}
                    title="Select every part sewn with this needle"
                  >
                    {parts.length ? `${parts.length} part${parts.length === 1 ? "" : "s"}` : "No parts"}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {loose.length > 0 && (
        <div className="nd-loose">
          <span>
            {loose.length} colour{loose.length === 1 ? "" : "s"} in the design {loose.length === 1 ? "is" : "are"} not on a needle.
          </span>
          <Btn size="small" onClick={() => showParts(looseIds)} title="Select the parts whose colours are not on a needle">
            {looseIds.length === 1 ? "Select its part" : `Select their ${looseIds.length} parts`}
          </Btn>
        </div>
      )}

      {!fresh && (
        <section className="nd-parts-sec" aria-label="Parts">
          <div className="nd-board-head">
            <h3>Parts</h3>
            <p>Pick a part to see it on the canvas, then pick the needle that sews it. Parts of one colour share a needle.</p>
          </div>
          <ul className="nd-parts-list">
            {doc.objects.map((o) => {
              const t = threadOfObject(o);
              const i = needleOfObject(o);
              return (
                <li key={o.id} className={selection.includes(o.id) ? "sel" : ""}>
                  <button type="button" className="nd-part" onClick={() => useStore.getState().select([o.id])} title="Select this part on the canvas">
                    <span className="nd-dot" style={{ background: t?.color ?? "var(--bg-2)" }} />
                    <span className="nd-part-name">{o.name || "Part"}</span>
                    {!o.visible && <span className="nd-part-tag">hidden</span>}
                  </button>
                  <SelectBox
                    value={String(i)}
                    onChange={(e) => assignPart(o, Number(e.target.value))}
                    aria-label={`Needle for ${o.name || "part"}`}
                    title="The needle that sews this part"
                  >
                    {i < 0 && <option value="-1">Not on a needle</option>}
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
        <div className="nd-forget">
          <Btn size="small" variant="subtle" icon={<Trash2 size={13} />} onClick={forgetMachine} title="Remove this machine from this device">
            Forget this machine
          </Btn>
        </div>
      )}
    </Dialog>
  );
}
