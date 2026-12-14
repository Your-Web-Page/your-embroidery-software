// Preferences: every setting of the app in one place, by section — look,
// canvas and editing, the machine of this design, export defaults, threads,
// the digitizer, optional downloads and files.

import { Brush, Cog, Cpu, FileDown, FolderCog, Keyboard, MousePointer2, Plus, Trash2 } from "lucide-react";
import { Digitize, Spool } from "../icons/stitch";
import { useState, type ReactNode } from "react";
import { EXPORT_FORMAT_NOTE } from "../lib/exportPolicy";
import { fieldShapeRadius, type FieldShape } from "../lib/materials";
import {
  MAX_NEEDLES,
  hoopCopy,
  newMachineSetup,
  profileOfSetup,
  rememberHoop,
  rememberSetup,
  saveMachineSetup,
  setupOfDesign,
  spoolsOf,
  useMachineSetups,
} from "../lib/needleSetup";
import { ACCENTS, DEFAULT_PREFS } from "../lib/prefs";
import { loadMatchOptions, saveMatchOptions, useMyThreads } from "../lib/threads";
import { MATCH_PRESETS } from "../lib/threadMatch";
import { DEFAULT_TOOL_OPTIONS, useStore } from "../store";
import { Btn, Dialog, Num, Row, Seg, SelectBox, TextInput, Toggle } from "./ui";
import { dpiOf, pxPerMm, validCalibration } from "../lib/screen";

const IS_MAC = typeof navigator !== "undefined" && navigator.platform.toLowerCase().includes("mac");
const MOD_LABEL = IS_MAC ? "⌘" : "Ctrl+";
const CTRL_WORD = IS_MAC ? "⌘" : "Ctrl";

type Tab = "appearance" | "canvas" | "machine" | "export" | "threads" | "digitizer" | "files" | "keys";
const TABS: { id: Tab; label: string; icon: ReactNode }[] = [
  { id: "appearance", label: "Appearance", icon: <Brush size={15} /> },
  { id: "canvas", label: "Editing", icon: <MousePointer2 size={15} /> },
  { id: "machine", label: "Machine", icon: <Cog size={15} /> },
  { id: "export", label: "Export", icon: <FileDown size={15} /> },
  { id: "threads", label: "Threads", icon: <Spool size={15} /> },
  { id: "digitizer", label: "Digitizer", icon: <Digitize size={15} /> },
  { id: "files", label: "Files & data", icon: <FolderCog size={15} /> },
  { id: "keys", label: "Keyboard", icon: <Keyboard size={15} /> },
];

function Section({ title, hint, children }: { title: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <section className="st-sec">
      <h4>{title}</h4>
      {children}
      {hint && <p className="hint">{hint}</p>}
    </section>
  );
}

export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const stored = useStore((s) => s.settingsTab) as Tab;
  const tab: Tab = TABS.some((t) => t.id === stored) ? stored : "appearance";
  const setTab = (t: Tab) => useStore.setState({ settingsTab: t });
  return (
    <Dialog wide live title="Preferences" onClose={onClose}>
      <div className="st">
        <nav className="st-nav" aria-label="Preferences sections">
          {TABS.map((t) => (
            <button key={t.id} className={tab === t.id ? "on" : ""} aria-current={tab === t.id ? "true" : undefined} onClick={() => setTab(t.id)}>
              {t.icon}
              {t.label}
            </button>
          ))}
        </nav>
        <div className="st-body">
          {tab === "appearance" && <Appearance />}
          {tab === "canvas" && <CanvasPrefs />}
          {tab === "machine" && <MachinePrefs />}
          {tab === "export" && <ExportPrefs />}
          {tab === "threads" && <ThreadPrefs />}
          {tab === "digitizer" && <DigitizerPrefs />}
          {tab === "files" && <FilePrefs />}
          {tab === "keys" && <KeyPrefs />}
        </div>
      </div>
    </Dialog>
  );
}

function Appearance() {
  const theme = useStore((s) => s.theme);
  const prefs = useStore((s) => s.prefs);
  const { setTheme, setPrefs } = useStore.getState();
  const custom = !ACCENTS.some((a) => a.color === prefs.accent);
  return (
    <>
      <Section title="Theme">
        <Row label="Interface" title="Switch between the light and dark interface theme">
          <Seg
            value={theme}
            onChange={setTheme}
            options={[
              ["light", "Light", "Bright workspace with dark text"],
              ["dark", "Dark", "Low-glare dark workspace"],
            ]}
          />
        </Row>
      </Section>
      <Section title="Highlight colour" hint="Selections, active tools, buttons and handles. The default is Rust.">
        <div className="st-accents">
          {ACCENTS.map((a) => (
            <button
              key={a.color}
              className={prefs.accent === a.color ? "on" : ""}
              title={a.label}
              style={{ ["--c" as string]: a.color }}
              onClick={() => setPrefs({ accent: a.color })}
            >
              <i />
              <span>{a.label}</span>
            </button>
          ))}
          <label className={`st-custom ${custom ? "on" : ""}`} title="Choose a custom highlight colour">
            <input type="color" value={prefs.accent} onChange={(e) => setPrefs({ accent: e.target.value })} />
            <span>Custom</span>
          </label>
        </div>
      </Section>
    </>
  );
}

function CanvasPrefs() {
  const s = useStore();
  const p = s.prefs;
  return (
    <>
      <Section
        title="Snapping"
        hint="Smart guides and point snapping are also in View ▸ Snapping; grid, jumps, underlay and stitch colours in the View menu; the fabric's look in the Design tab."
      >
        <Row
          label="Smart guides"
          title={`Snap to other objects and the hoop while moving and scaling (hold ${CTRL_WORD} while dragging to disable temporarily)`}
        >
          <Toggle on={s.smartGuides} onChange={(v) => s.set({ smartGuides: v })} />
        </Row>
        <Row label="Snap to points" title={`Pen and Node tool: new and moved points snap to existing points (hold ${CTRL_WORD} to ignore)`}>
          <Toggle on={p.snapPoints} onChange={(v) => s.setPrefs({ snapPoints: v })} />
        </Row>
      </Section>
      <Section
        title="Screen"
        hint="Once the screen is calibrated, View ▸ Actual size (100%) and the zoom steps show the design true to the size it will be sewn."
      >
        <Row label="Actual size" title="Calibrate so 100% matches real millimetres — browsers assume 96 dpi, which few screens are">
          <span className="dz-inline">
            <span className="stat">{validCalibration(p.screenPxPerMm) ? `Calibrated: ${dpiOf(pxPerMm(p.screenPxPerMm))} dpi` : "Not calibrated (96 dpi)"}</span>
            <Btn size="small" onClick={() => s.setDialog("screen")}>
              Calibrate…
            </Btn>
          </span>
        </Row>
      </Section>
      <Section title="Arrow keys" hint="Hold Shift while pressing an arrow key to move by the larger step.">
        <Row label="Objects" title="Distance selected objects move per arrow key press (hold Shift for the larger step)">
          <span className="dz-inline">
            <Num label="Objects: arrow step" value={p.nudge} unit="mm" step={0.1} min={0.05} max={20} onChange={(v) => s.setPrefs({ nudge: v })} />
            <span className="stat">Shift</span>
            <Num
              label="Objects: arrow step with Shift"
              value={p.nudgeBig}
              unit="mm"
              step={0.5}
              min={0.1}
              max={100}
              onChange={(v) => s.setPrefs({ nudgeBig: v })}
            />
          </span>
        </Row>
        <Row label="Points" title="Distance selected curve points move per arrow key press in the Node tool (hold Shift for the larger step)">
          <span className="dz-inline">
            <Num label="Points: arrow step" value={p.nodeNudge} unit="mm" step={0.05} min={0.01} max={10} onChange={(v) => s.setPrefs({ nodeNudge: v })} />
            <span className="stat">Shift</span>
            <Num
              label="Points: arrow step with Shift"
              value={p.nodeNudgeBig}
              unit="mm"
              step={0.1}
              min={0.05}
              max={50}
              onChange={(v) => s.setPrefs({ nodeNudgeBig: v })}
            />
          </span>
        </Row>
      </Section>
      <Section title="Drawing tools" hint="Each tool remembers its settings from the context bar.">
        <Btn
          size="small"
          title="Restore default widths, stitch types and drawing options for all tools"
          onClick={() => {
            for (const k of Object.keys(DEFAULT_TOOL_OPTIONS) as (keyof typeof DEFAULT_TOOL_OPTIONS)[]) s.setToolOptions(k, DEFAULT_TOOL_OPTIONS[k]);
            s.toast("All drawing tool settings reset to defaults", "success");
          }}
        >
          Reset every tool's settings
        </Btn>
      </Section>
    </>
  );
}

function ExportPrefs() {
  const setDialog = useStore((s) => s.setDialog);
  return (
    <>
      <Section title="Export" hint="Every machine export writes DST. You can still open and import every other supported format.">
        <Row label="Format" title="The one machine format this editor writes">
          <b>.DST — Tajima</b>
        </Row>
        <p className="hint">{EXPORT_FORMAT_NOTE}</p>
      </Section>
      <Section
        title="Machines and hoops"
        hint="Each design keeps its own machine, hoops and needles. A new design opens on the machine you used last, in one of its hoops."
      >
        <Btn size="small" onClick={() => setDialog("needles")} title="Set the machine, its hoops, and the thread in each needle">
          Open machine settings…
        </Btn>
      </Section>
    </>
  );
}

/** Settings ▸ Machine: add a machine, its hoops and its needles without leaving the settings. */
function MachinePrefs() {
  const doc = useStore((s) => s.doc);
  const commit = useStore((s) => s.commit);
  const toast = useStore((s) => s.toast);
  const setups = useMachineSetups();
  const setup = setupOfDesign(doc.machine.profile);
  const profile = profileOfSetup(setup);
  const [addingMachine, setAddingMachine] = useState(false);
  const [machineName, setMachineName] = useState("");
  const [machineNeedles, setMachineNeedles] = useState(6);
  const [addingHoop, setAddingHoop] = useState(false);
  const [hoopName, setHoopName] = useState("");
  const [hoopW, setHoopW] = useState(100);
  const [hoopH, setHoopH] = useState(100);
  const [hoopShape, setHoopShape] = useState<FieldShape>("oval");

  // A new machine is a new setup with the starter hoop and default threads.
  const addMachine = () => {
    const name = machineName.trim();
    if (!name) return;
    if (setups.some((s) => s.name.toLowerCase() === name.toLowerCase())) {
      toast("A machine with that name is already here — give it another name", "error");
      return;
    }
    const made = newMachineSetup(name, machineNeedles);
    saveMachineSetup(made);
    commit((d) => ({ ...d, machine: { ...d.machine, profile: made.id }, hoop: hoopCopy(made.hoops[0]) }));
    rememberSetup(made.id);
    rememberHoop(made.hoops[0]);
    setMachineName("");
    setMachineNeedles(6);
    setAddingMachine(false);
    toast(`${made.name} added — add its hoops and needle colours`, "success");
  };

  // A listed machine is never changed: the first edit makes a copy of your own.
  const fork = () =>
    setup.mine
      ? setup
      : {
          ...setup,
          id: `my:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
          name: setup.base === "doc" ? "My machine" : `My ${setup.name}`,
          mine: true as const,
          threads: spoolsOf(setup, doc.threads),
        };

  const addHoop = () => {
    const w = Math.max(20, Math.min(2000, Math.round(hoopW)));
    const h = Math.max(20, Math.min(2000, Math.round(hoopH)));
    const word = hoopShape === "oval" ? (w === h ? "round" : "oval") : hoopShape === "rounded" ? "rounded" : "";
    const name = hoopName.trim() || `${w} × ${h} mm${word ? ` ${word}` : ""}`;
    if (setup.hoops.some((x) => x.name === name)) {
      toast("A hoop with that name is already on this machine — give it another name", "error");
      return;
    }
    const radius = fieldShapeRadius(hoopShape, w, h);
    const hoop = { name, width: w, height: h, ...(radius ? { radius } : {}) };
    const target = fork();
    saveMachineSetup({ ...target, hoops: [...target.hoops, hoop] });
    if (target.id !== setup.id) commit((d) => ({ ...d, machine: { ...d.machine, profile: target.id } }));
    commit((d) => ({ ...d, hoop: hoopCopy(hoop) }));
    rememberSetup(target.id);
    rememberHoop(hoop);
    setHoopName("");
    setHoopW(100);
    setHoopH(100);
    setAddingHoop(false);
    toast(`${name} added to ${target.name}`, "success");
  };

  const changeNeedles = (next: number) => {
    const count = Math.max(1, Math.min(MAX_NEEDLES, Math.round(next)));
    if (count === setup.needles) return;
    const target = fork();
    const grown = { ...target, needles: count };
    saveMachineSetup({ ...grown, threads: spoolsOf(grown, doc.threads) });
    if (target.id !== setup.id) commit((d) => ({ ...d, machine: { ...d.machine, profile: target.id } }));
    rememberSetup(target.id);
    toast(count > setup.needles ? `Needle ${count} added` : `Needle ${setup.needles} removed`, "info");
  };

  const removeHoop = (index: number) => {
    if (setup.hoops.length <= 1) return;
    const removed = setup.hoops[index];
    const target = fork();
    const next = target.hoops.filter((_, i) => i !== index);
    saveMachineSetup({ ...target, hoops: next });
    if (target.id !== setup.id) commit((d) => ({ ...d, machine: { ...d.machine, profile: target.id } }));
    if (removed.name === doc.hoop.name) commit((d) => ({ ...d, hoop: hoopCopy(next[0]) }));
    rememberSetup(target.id);
    rememberHoop(removed.name === doc.hoop.name ? next[0] : doc.hoop);
    toast(`${removed.name} removed`, "info");
  };

  const facts = `${setup.needles} needle${setup.needles === 1 ? "" : "s"} · ${setup.hoops.length} hoop${setup.hoops.length === 1 ? "" : "s"}${
    profile.field.width > 0 ? ` · ${profile.field.width / 10} × ${profile.field.height / 10} cm field` : ""
  }`;

  return (
    <>
      <Section title="Machine" hint="The machine you sew on. Its hoops and needles belong to it, and the last one you add is used for new designs.">
        <Row label="Sewing on" title="The machine selected for this design">
          <span className="dz-inline">
            <b>{setup.name}</b>
            <span className="stat">{facts}</span>
          </span>
        </Row>
        <div className="dz-inline" style={{ marginTop: 8 }}>
          <Btn size="small" icon={<Plus size={13} />} onClick={() => setAddingMachine((v) => !v)} aria-expanded={addingMachine}>
            Add machine
          </Btn>
          <Btn size="small" icon={<Plus size={13} />} onClick={() => setAddingHoop((v) => !v)} aria-expanded={addingHoop}>
            Add hoop
          </Btn>
          <Btn
            size="small"
            icon={<Plus size={13} />}
            onClick={() => changeNeedles(setup.needles + 1)}
            disabled={setup.needles >= MAX_NEEDLES}
            title={setup.needles >= MAX_NEEDLES ? `This editor holds up to ${MAX_NEEDLES} needles` : `Add needle ${setup.needles + 1}`}
          >
            Add needle
          </Btn>
          <Btn size="small" variant="subtle" onClick={() => useStore.getState().setDialog("needles")} title="Choose needle colours and assign parts">
            Needle board…
          </Btn>
        </div>

        {addingMachine && (
          <form
            className="nd-add"
            style={{ marginTop: 10 }}
            onSubmit={(e) => {
              e.preventDefault();
              addMachine();
            }}
          >
            <label className="nd-field">
              <span>Name</span>
              <TextInput autoFocus value={machineName} onChange={(e) => setMachineName(e.target.value)} placeholder="My machine" aria-label="Machine name" />
            </label>
            <label className="nd-field nd-field-n">
              <span>Needles</span>
              <Num value={machineNeedles} onChange={setMachineNeedles} min={1} max={MAX_NEEDLES} step={1} digits={0} label="Needles" live />
            </label>
            <Btn type="submit" variant="primary" size="small" disabled={!machineName.trim()} title="Add this machine and its starter hoop">
              Add machine
            </Btn>
            <Btn type="button" size="small" variant="subtle" onClick={() => setAddingMachine(false)}>
              Cancel
            </Btn>
          </form>
        )}

        {addingHoop && (
          <form
            className="nd-add"
            style={{ marginTop: 10 }}
            onSubmit={(e) => {
              e.preventDefault();
              addHoop();
            }}
          >
            <label className="nd-field">
              <span>Name</span>
              <TextInput
                autoFocus
                value={hoopName}
                onChange={(e) => setHoopName(e.target.value)}
                placeholder={`${hoopW} × ${hoopH} mm`}
                aria-label="Hoop name"
              />
            </label>
            <label className="nd-field nd-field-n">
              <span>Width</span>
              <Num value={hoopW} onChange={setHoopW} min={20} max={2000} step={5} digits={0} unit="mm" label="Hoop width" live />
            </label>
            <label className="nd-field nd-field-n">
              <span>Height</span>
              <Num value={hoopH} onChange={setHoopH} min={20} max={2000} step={5} digits={0} unit="mm" label="Hoop height" live />
            </label>
            <label className="nd-field">
              <span>Shape</span>
              <SelectBox value={hoopShape} onChange={(e) => setHoopShape(e.target.value as FieldShape)} aria-label="Hoop shape">
                <option value="oval">{hoopW === hoopH ? "Round" : "Oval"}</option>
                <option value="rounded">Rounded</option>
                <option value="square">Square</option>
              </SelectBox>
            </label>
            <Btn type="submit" variant="primary" size="small" title="Add this hoop to the selected machine">
              Add hoop
            </Btn>
            <Btn type="button" size="small" variant="subtle" onClick={() => setAddingHoop(false)}>
              Cancel
            </Btn>
          </form>
        )}
      </Section>

      <Section title="Hoops" hint="Select a hoop in Machine settings or the Hoop list. Each hoop belongs to this machine.">
        <ul className="nd-hoop-list" aria-label={`Hoops on ${setup.name}`}>
          {setup.hoops.map((h, i) => (
            <li key={h.name}>
              <span className="nd-hoop-name">{h.name}</span>
              <span className="nd-hoop-size">
                {h.width} × {h.height} mm
              </span>
              <Btn
                size="small"
                variant="subtle"
                icon={<Trash2 size={12} />}
                onClick={() => removeHoop(i)}
                disabled={setup.hoops.length <= 1}
                title={setup.hoops.length <= 1 ? "A machine keeps at least one hoop" : `Remove ${h.name}`}
              >
                Remove
              </Btn>
            </li>
          ))}
        </ul>
        <div className="dz-inline" style={{ marginTop: 8 }}>
          <Btn size="small" icon={<Plus size={13} />} onClick={() => setAddingHoop(true)}>
            Add hoop
          </Btn>
          <Btn
            size="small"
            variant="subtle"
            onClick={() => useStore.getState().setDialog("needles")}
            title="Choose a hoop and its shape in the full machine settings"
          >
            Choose a hoop…
          </Btn>
        </div>
      </Section>

      <Section title="Needles" hint="Add a needle here, then give it a colour and assign parts on the needle board.">
        <Row label="Needles on the machine" title="The machine's needle count, from 1 to 16">
          <span className="dz-inline">
            <b>{setup.needles}</b>
            <Btn size="small" icon={<Plus size={13} />} onClick={() => changeNeedles(setup.needles + 1)} disabled={setup.needles >= MAX_NEEDLES}>
              Add needle
            </Btn>
            <Btn size="small" variant="subtle" onClick={() => changeNeedles(setup.needles - 1)} disabled={setup.needles <= 1} title="Remove the last needle">
              Remove needle
            </Btn>
          </span>
        </Row>
      </Section>
    </>
  );
}

function ThreadPrefs() {
  const mine = useMyThreads();
  const [match, setMatch] = useState(loadMatchOptions);
  return (
    <>
      <Section title="Matching" hint={MATCH_PRESETS.find((p) => p.id === match.preset)?.hint ?? "Your own settings (Thread colours ▸ matching options)."}>
        <Row label="Fit threads" title="Default matching strategy when fitting design colours to a thread chart or My threads">
          <SelectBox
            value={match.preset}
            onChange={(e) => {
              const p = MATCH_PRESETS.find((x) => x.id === e.target.value);
              if (!p) return;
              const next = { ...match, ...p.opts, weights: { ...match.weights, ...(p.opts.weights ?? {}) }, preset: p.id };
              saveMatchOptions(next);
              setMatch(next);
            }}
          >
            {MATCH_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
            {match.preset === "custom" && <option value="custom">Custom</option>}
          </SelectBox>
        </Row>
      </Section>
      <Section title="My threads" hint="The spools you own — fit any design to them in Thread colours.">
        <Row label="Spools">
          <span className="dz-inline">
            <b>{mine.length}</b>
            <Btn size="small" onClick={() => useStore.getState().setDialog("threads")} title="Manage your spool inventory and match design threads">
              Thread colours…
            </Btn>
          </span>
        </Row>
      </Section>
    </>
  );
}

function DigitizerPrefs() {
  const [done, setDone] = useState(false);
  return (
    <>
      <Section title="Settings" hint="Auto-digitize remembers its settings between pictures.">
        <Btn
          size="small"
          disabled={done}
          title={done ? "Digitizer settings are already back to defaults" : "Restore all auto-digitizer controls to their default values"}
          onClick={() => {
            localStorage.removeItem("yes.digitize.v2");
            localStorage.removeItem("yes.digitize.pane");
            setDone(true);
            useStore.getState().toast("Digitizer settings reset to defaults", "success");
          }}
        >
          {done ? "Back to the defaults" : "Reset digitizer settings"}
        </Btn>
      </Section>
      <Section title="On-device AI" hint="Bundled with Your Embroidery Software and run locally on this computer — nothing is uploaded.">
        <ul className="st-list">
          <li>
            <Cpu size={13} /> Object selection — click to isolate, remove or separate objects in a picture
          </li>
          <li>
            <Cpu size={13} /> Edge detection — find crisp outlines for line art
          </li>
          <li>
            <Cpu size={13} /> Line drawing — turn photos and illustrations into clean single-line artwork
          </li>
          <li>
            <Cpu size={13} /> Text recognition — read text in a picture and convert it into editable lettering
          </li>
        </ul>
      </Section>
    </>
  );
}

function FilePrefs() {
  const prefs = useStore((s) => s.prefs);
  const [cleared, setCleared] = useState(false);
  return (
    <>
      <Section
        title="Autosave"
        hint="Keeps a recovery copy of your design in local storage while you work and restores it on launch. On a Yes server, the design you're working on is also kept there as you edit, so another computer opens it at its latest; Save still writes real project files."
      >
        <Row label="Autosave" title="Automatically save a recovery copy in app storage as you edit">
          <Toggle on={prefs.autosave} onChange={(v) => useStore.getState().setPrefs({ autosave: v })} />
        </Row>
        <Btn
          size="small"
          disabled={cleared}
          title={cleared ? "The autosaved recovery copy has been cleared" : "Delete the locally stored recovery copy of your design"}
          onClick={() => {
            if (!confirm("Clear the autosaved design from this device? Unsaved work from your last session won't be restored.")) return;
            // this device's copy only: the one in Yes Cloud is a saved design there (Cloud ▸ Saved designs)
            for (const key of ["yes.autosave", "yes.autosave.dirty.", "yes.autosave.edited."])
              for (const k of Object.keys(localStorage)) if (k === key || k.startsWith(key)) localStorage.removeItem(k);
            setCleared(true);
            useStore.getState().toast("Autosaved design cleared", "success");
          }}
        >
          {cleared ? "Autosave cleared" : "Clear the autosaved design"}
        </Btn>
      </Section>
      <Section title="Reset" hint="Restores appearance, hints, snapping and arrow-key steps to defaults (your designs, threads and My threads stay untouched).">
        <Btn
          size="small"
          title="Reset appearance, snapping, hints and arrow-key preferences to defaults"
          onClick={() => {
            if (!confirm("Reset appearance, hints, snapping and arrow-key preferences to defaults? Your designs and My threads won't be touched.")) return;
            useStore.getState().setPrefs(DEFAULT_PREFS);
            useStore.getState().toast("Preferences reset to defaults", "success");
          }}
        >
          Reset preferences
        </Btn>
      </Section>
    </>
  );
}

function KeyPrefs() {
  const p = useStore((s) => s.prefs);
  const s = useStore.getState();
  return (
    <Section title="Shortcuts" hint={`${MOD_LABEL}K finds any command by name; ? lists every shortcut.`}>
      <Row label="Shortcut hints" title="Show the tips bar along the bottom with keys and clicks for the active tool">
        <Toggle on={p.hints} onChange={(v) => s.setPrefs({ hints: v })} />
      </Row>
      <span className="dz-inline">
        <Btn size="small" onClick={() => s.setDialog("shortcuts")} title="Open the searchable list of keyboard shortcuts">
          All keyboard shortcuts…
        </Btn>
        <Btn variant="subtle" size="small" onClick={() => s.setDialog("palette")} title={`Search and run any command by name (${MOD_LABEL}K)`}>
          Command palette…
        </Btn>
      </span>
    </Section>
  );
}
