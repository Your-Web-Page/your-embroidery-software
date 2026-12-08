// Preferences: every setting of the app in one place, by section — look,
// canvas and editing, the machine of this design, export defaults, threads,
// the digitizer, optional downloads and files.

import { Brush, Cpu, Download, FileDown, FolderCog, Keyboard, MousePointer2, Sparkles } from "lucide-react";
import { Digitize, Spool } from "../icons/stitch";
import { useEffect, useState, type ReactNode } from "react";
import { aiLabel, aiSetup, type AiSetup } from "../lib/ai";
import { machineById } from "../lib/machines";
import { EXPORT_FORMATS, EXPORT_FORMAT_NOTE } from "../lib/exportPolicy";
import { MachineOptions } from "./MachineOptions";
import { DownloadsPanel } from "./DownloadsPanel";
import { ACCENTS, APP_COLOR, DEFAULT_PREFS } from "../lib/prefs";
import { loadMatchOptions, saveMatchOptions, useMyThreads } from "../lib/threads";
import { MATCH_PRESETS } from "../lib/threadMatch";
import { DEFAULT_TOOL_OPTIONS, useStore } from "../store";
import { Btn, Dialog, Num, Row, Seg, SelectBox, Toggle } from "./ui";
import { safeSetItem } from "../lib/storage";
import { dpiOf, pxPerMm, validCalibration } from "../lib/screen";

const IS_MAC = typeof navigator !== "undefined" && navigator.platform.toLowerCase().includes("mac");
const MOD_LABEL = IS_MAC ? "⌘" : "Ctrl+";
const CTRL_WORD = IS_MAC ? "⌘" : "Ctrl";

type Tab = "appearance" | "canvas" | "export" | "threads" | "digitizer" | "downloads" | "files" | "keys";
const TABS: { id: Tab; label: string; icon: ReactNode }[] = [
  { id: "appearance", label: "Appearance", icon: <Brush size={15} /> },
  { id: "canvas", label: "Editing", icon: <MousePointer2 size={15} /> },
  { id: "export", label: "Export", icon: <FileDown size={15} /> },
  { id: "threads", label: "Threads", icon: <Spool size={15} /> },
  { id: "digitizer", label: "Digitizer", icon: <Digitize size={15} /> },
  { id: "downloads", label: "Downloads", icon: <Download size={15} /> },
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

/** A remembered choice in local storage (export dialog defaults and the like). */
function useStored(key: string, fallback: string): [string, (v: string) => void] {
  const [v, setV] = useState(() => localStorage.getItem(key) ?? fallback);
  return [
    v,
    (x) => {
      safeSetItem(key, x);
      setV(x);
    },
  ];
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
          {tab === "export" && <ExportPrefs />}
          {tab === "threads" && <ThreadPrefs />}
          {tab === "digitizer" && <DigitizerPrefs />}
          {tab === "downloads" && <DownloadsPanel />}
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
      <Section title="Highlight colour" hint="Selections, active tools, buttons and handles. The default is Windows Blue.">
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
              <span>{a.color === APP_COLOR ? "Windows Blue" : a.label}</span>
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
  const [mid, setMid] = useStored("yes.machine", "doc");
  const [frame, setFrame] = useStored("yes.frame", "");
  const machine = machineById(mid);
  return (
    <>
      <Section title="Export" hint="DST is the default; pick another machine format in Export. All supported embroidery formats still import.">
        <Row label="Formats" title="The machine formats Export offers">
          <b>{EXPORT_FORMATS.map((f) => f.label.slice(1)).join(", ")}</b>
        </Row>
        <p className="hint">{EXPORT_FORMAT_NOTE}</p>
      </Section>
      <Section
        title="Machine for new designs"
        hint="Each design keeps its own machine and hoop (Design ▸ Machine); changing the machine in Export updates the current design."
      >
        <Row label="Default machine" title="The machine new designs start with (each design keeps its own in Design ▸ Machine)">
          <SelectBox
            value={mid}
            onChange={(e) => {
              setMid(e.target.value);
              setFrame("");
            }}
          >
            <MachineOptions />
          </SelectBox>
        </Row>
        {machine.frames.length > 0 && (
          <Row label="Hoop" title="The frame new designs start in">
            <SelectBox value={frame} onChange={(e) => setFrame(e.target.value)}>
              <option value="">Default (100 × 100 mm)</option>
              {machine.frames.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </SelectBox>
          </Row>
        )}
        <p className="hint">{machine.models}</p>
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
      <RemoteAi />
    </>
  );
}

/** Preferences ▸ Digitizer: the optional AI that suggests stitch settings, and how to set one up. */
function RemoteAi() {
  const [setup, setSetup] = useState<AiSetup | null | undefined>(undefined);
  useEffect(() => {
    void aiSetup().then(setSetup);
  }, []);
  return (
    <Section
      title="AI optimise"
      hint="Optional: a language model that suggests stitch settings for the design on screen. It runs only when you ask (Optimise ▸ AI optimise), and it is sent the design's settings — not the stitches or any picture."
    >
      {setup === undefined ? (
        <p className="hint">Looking for a provider…</p>
      ) : setup ? (
        <p className="hint">
          Ready: <b>{aiLabel(setup)}</b>
          {setup.via === "server"
            ? " — the key stays in the server's environment."
            : " — from this build's own environment, so the key is built into the page. Use a local or trusted endpoint."}
        </p>
      ) : (
        <>
          <p className="hint">
            Nothing is set up yet. Any OpenAI-compatible endpoint or Gemini will do, and the key goes in the environment, never in a dialog:
          </p>
          <ul className="st-list">
            <li>
              <code>AI_API_KEY</code> — with <code>AI_BASE_URL</code> (for example https://api.openai.com/v1) and <code>AI_MODEL</code> for an OpenAI-compatible
              endpoint
            </li>
            <li>
              <code>GEMINI_API_KEY</code> — with <code>GEMINI_MODEL</code> for Gemini; <code>AI_PROVIDER</code> chooses when both are set
            </li>
          </ul>
          <p className="hint">
            The server (server/main.mjs) reads those. A page built without it reads <code>VITE_OPENAI_KEY</code>, <code>VITE_OPENAI_URL</code>,{" "}
            <code>VITE_OPENAI_MODEL</code>, <code>VITE_GEMINI_KEY</code> and <code>VITE_GEMINI_MODEL</code> instead (ui/.env.example lists them).
          </p>
        </>
      )}
      <Btn size="small" onClick={() => useStore.getState().setDialog("ai")} title="Ask the model which stitch settings this design would sew better with">
        <Sparkles size={13} /> AI optimise…
      </Btn>
    </Section>
  );
}

function FilePrefs() {
  const prefs = useStore((s) => s.prefs);
  const [cleared, setCleared] = useState(false);
  return (
    <>
      <Section
        title="Autosave"
        hint="Keeps a recovery copy of your design in local storage while you work and restores it on launch. Signed in to Yes Cloud, the design you're working on is also kept there as you edit, so another computer opens it at its latest; Save still writes real project files."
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
