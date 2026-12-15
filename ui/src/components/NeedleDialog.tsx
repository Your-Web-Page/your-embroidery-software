// Machine settings: the one place for the machine you sew on, the hoops on it
// and the needle that sews each design colour. Pick the machine at the top,
// add or remove its hoops, add a needle, then choose the needle for every
// colour in the design. A machine is a device: its needles keep their colours
// for every design you open here. A new design opens this screen first.

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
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
      footerClass="nd-foot"
      footer={
        <>
          <div className="spacer" />
          <Btn variant="primary" onClick={onClose}>
            {fresh ? "Start designing" : "Done"}
          </Btn>
        </>
      }
    >
      {fresh && (
        <p className="nd-intro">
          {mine.length === 0 ? "Add your machine first: " : "Choose the machine, its hoop and the needle for each colour. "}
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
            ? "These are the needles this machine has. Change a needle's colour at any time."
            : selectionCount
              ? `${selectionCount} part${selectionCount === 1 ? "" : "s"} selected — tap the needle that should sew ${selectionCount === 1 ? "it" : "its colour"}.`
              : "Select parts on the canvas, then tap a needle. With nothing selected, a needle becomes the active needle for new parts."}
        </p>
      </div>

      <div className="nd-board" role="list">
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
            <div className={`nd-card ${on ? "on" : ""}`} role="listitem" key={i}>
              <div className="nd-card-top">
                <span className="nd-no" title={`Needle ${i + 1}`}>
                  {i + 1}
                </span>
                <span className="nd-name">{spool.name || spool.color.toUpperCase()}</span>
                {!fresh && !selectionCount && i === activeNeedle && (
                  <span className="nd-active" title="The needle new parts use">
                    Active
                  </span>
                )}
                <input
                  type="color"
                  className="nd-swatch"
                  value={spool.color}
                  aria-label={`Colour in needle ${i + 1}`}
                  title="Choose the colour in this needle — the colour loaded in it changes too"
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
                  <button
                    type="button"
                    className="nd-parts"
                    onClick={() => showNeedleParts(i)}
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

      {!fresh && colours.length > 0 && (
        <section className="nd-parts-sec" aria-label="Colours">
          <div className="nd-board-head">
            <h3>Colours</h3>
            <p>Pick the needle that sews each colour in the design. Every part of a colour follows it; tap a colour to select its parts.</p>
          </div>
          <ul className="nd-parts-list">
            {colours.map(({ thread: t, parts }) => {
              const i = needleOfThread(t);
              const name = t.name || t.color.toUpperCase();
              const selected = selection.some((id) => doc.objects.some((o) => o.id === id && partThreadIds(o).includes(t.id)));
              return (
                <li key={t.id} className={selected ? "sel" : ""}>
                  <button type="button" className="nd-part" onClick={() => showColourParts(t.id)} title={`Select every part of ${name}`}>
                    <span className="nd-dot" style={{ background: t.color }} />
                    <span className="nd-part-name">{name}</span>
                    <span className="nd-part-tag">
                      {parts} part{parts === 1 ? "" : "s"}
                    </span>
                  </button>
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
        <div className="nd-forget">
          <Btn size="small" variant="subtle" icon={<Trash2 size={13} />} onClick={forgetMachine} title="Remove this machine from this device">
            Forget this machine
          </Btn>
        </div>
      )}
    </Dialog>
  );
}
