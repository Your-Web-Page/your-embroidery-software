// Preferences: the app settings that are not part of a design — look,
// canvas and editing, the digitizer, files and keyboard.

import { Brush, Cpu, FolderCog, Keyboard, MousePointer2 } from "lucide-react";
import { Digitize } from "../icons/stitch";
import { useState, type ReactNode } from "react";
import { ACCENTS, DEFAULT_PREFS } from "../lib/prefs";
import { DEFAULT_TOOL_OPTIONS, useStore } from "../store";
import { Btn, Dialog, Num, Row, Seg, Toggle } from "./ui";
import { dpiOf, pxPerMm, validCalibration } from "../lib/screen";

const IS_MAC = typeof navigator !== "undefined" && navigator.platform.toLowerCase().includes("mac");
const MOD_LABEL = IS_MAC ? "⌘" : "Ctrl+";
const CTRL_WORD = IS_MAC ? "⌘" : "Ctrl";

type Tab = "appearance" | "canvas" | "digitizer" | "files" | "keys";
const TABS: { id: Tab; label: string; icon: ReactNode }[] = [
  { id: "appearance", label: "Appearance", icon: <Brush size={15} /> },
  { id: "canvas", label: "Editing", icon: <MousePointer2 size={15} /> },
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
      <Section title="Highlight colour" hint="Selections, active tools, buttons and handles. The default is Cherry.">
        <div className="st-accents">
          {ACCENTS.map((a) => (
            <button
              key={a.color}
              className={prefs.accent === a.color ? "on" : ""}
              aria-pressed={prefs.accent === a.color}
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
      <Section title="Reset" hint="Restores appearance, hints, snapping and arrow-key steps to defaults (your designs and machine setups stay untouched).">
        <Btn
          size="small"
          title="Reset appearance, snapping, hints and arrow-key preferences to defaults"
          onClick={() => {
            if (!confirm("Reset appearance, hints, snapping and arrow-key preferences to defaults? Your designs and machine setups won't be touched.")) return;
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
