// Preferences: the app settings that are not part of a design — look,
// canvas and editing, the digitizer, files and keyboard.

import { ArrowUpLeft as MousePointer2, Cpu, FolderCode as FolderCog, Keyboard } from "@gravity-ui/icons";
import { Digitize } from "../icons/stitch";
import { useState, type ReactNode } from "react";
import { DEFAULT_PREFS } from "../lib/prefs";
import { safeRemoveItem, storedKeys } from "../lib/storage";
import { DEFAULT_TOOL_OPTIONS, useStore } from "../store";
import { Btn, Dialog, Num, Row, Seg, Toggle } from "./ui";
import { dpiOf, pxPerMm, validCalibration } from "../lib/screen";

const IS_MAC = typeof navigator !== "undefined" && navigator.platform.toLowerCase().includes("mac");
const MOD_LABEL = IS_MAC ? "⌘" : "Ctrl+";
const CTRL_WORD = IS_MAC ? "⌘" : "Ctrl";

type Tab = "canvas" | "digitizer" | "files" | "keys";
const TABS: { id: Tab; label: string; icon: ReactNode }[] = [
  { id: "canvas", label: "Editing", icon: <MousePointer2 width={15} height={15} /> },
  { id: "digitizer", label: "Digitizer", icon: <Digitize width={15} height={15} /> },
  { id: "files", label: "Files & data", icon: <FolderCog width={15} height={15} /> },
  { id: "keys", label: "Keyboard", icon: <Keyboard width={15} height={15} /> },
];

const HINT = "text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]";
const STAT = "whitespace-nowrap text-[length:var(--fs-sm)] tabular-nums text-[var(--muted)]";
const FIELD_ROW = "inline-flex flex-wrap items-center gap-[var(--sp-1-5)]";

function Section({ title, hint, children }: { title: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-[var(--r-xl)] border border-[var(--border)] bg-[var(--bg-3)] px-[var(--sp-4)] py-[var(--sp-3-5)] shadow-[var(--shadow-sm)]">
      <h4 className="mb-[var(--sp-1-5)] mt-0 text-[var(--text)] [font-family:var(--display)] text-[length:var(--fs-lg)] font-semibold tracking-normal">{title}</h4>
      {children}
      {hint && <p className={`m-0 pt-[var(--sp-2)] ${HINT}`}>{hint}</p>}
    </section>
  );
}

export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const stored = useStore((s) => s.settingsTab) as Tab;
  const tab: Tab = TABS.some((t) => t.id === stored) ? stored : "canvas";
  const theme = useStore((s) => s.theme);
  const setTheme = useStore((s) => s.setTheme);
  const setTab = (t: Tab) => useStore.setState({ settingsTab: t });
  return (
    <Dialog wide live title="Preferences" onClose={onClose}>
      <div className="flex flex-col gap-[var(--sp-3)]">
        <div className="flex items-center justify-between gap-[var(--sp-3)] rounded-[var(--r-md)] border border-[var(--border)] bg-[var(--bg-3)] px-[var(--sp-3)] py-[var(--sp-2)]">
          <span className="text-[length:var(--fs-sm)] font-medium text-[var(--text)]">Theme</span>
          <Seg
            value={theme}
            onChange={setTheme}
            options={[
              ["dark", "Dark", "Low-glare dark workspace"],
              ["light", "Light", "Bright workspace with dark text"],
              ["system", "System", "Follow the device's light or dark setting"],
            ]}
          />
        </div>
        <div className="grid h-[min(56vh,calc(var(--sp-12)*10))] min-h-[calc(var(--sp-12)*7)] grid-cols-[calc(var(--sp-12)*4)_minmax(0,1fr)] gap-[var(--sp-5)] max-[860px]:h-auto max-[860px]:min-h-0 max-[860px]:grid-cols-1 max-[860px]:gap-[var(--sp-2-5)]">
          <nav className="flex flex-col gap-[var(--sp-1)] self-start rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-3)] p-[var(--sp-1)] max-[860px]:flex-row max-[860px]:flex-wrap max-[860px]:border-b max-[860px]:border-r-0 max-[860px]:pb-[var(--sp-1-5)] max-[860px]:pr-0" aria-label="Preferences sections">
            {TABS.map((t) => (
              <Btn key={t.id} variant={tab === t.id ? "primary" : "subtle"} size="small" className="h-[calc(var(--control-lg)+var(--sp-0-5))] w-full justify-start gap-[var(--sp-2)] rounded-[var(--r-md)] px-[var(--sp-3)] py-0 text-[length:var(--fs-sm)] font-medium max-[860px]:h-[calc(var(--sp-unit)*8.5)] max-[860px]:px-[var(--sp-2)]" aria-current={tab === t.id ? "true" : undefined} onClick={() => setTab(t.id)}>
                {t.icon}
                {t.label}
              </Btn>
            ))}
          </nav>
          <div className="flex min-w-0 flex-col gap-[var(--sp-3)] overflow-y-auto pr-[var(--sp-2)]">
            {tab === "canvas" && <CanvasPrefs />}
            {tab === "digitizer" && <DigitizerPrefs />}
            {tab === "files" && <FilePrefs />}
            {tab === "keys" && <KeyPrefs />}
          </div>
        </div>
      </div>
    </Dialog>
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
          <span className={FIELD_ROW}>
            <span className={STAT}>{validCalibration(p.screenPxPerMm) ? `Calibrated: ${dpiOf(pxPerMm(p.screenPxPerMm))} dpi` : "Not calibrated (96 dpi)"}</span>
            <Btn size="small" onClick={() => s.setDialog("screen")}>
              Calibrate…
            </Btn>
          </span>
        </Row>
      </Section>
      <Section title="Arrow keys" hint="Hold Shift while pressing an arrow key to move by the larger step.">
        <Row label="Objects" title="Distance selected objects move per arrow key press (hold Shift for the larger step)">
          <span className={FIELD_ROW}>
            <Num label="Objects: arrow step" value={p.nudge} unit="mm" step={0.1} min={0.05} max={20} onChange={(v) => s.setPrefs({ nudge: v })} />
            <span className={STAT}>Shift</span>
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
          <span className={FIELD_ROW}>
            <Num label="Points: arrow step" value={p.nodeNudge} unit="mm" step={0.05} min={0.01} max={10} onChange={(v) => s.setPrefs({ nodeNudge: v })} />
            <span className={STAT}>Shift</span>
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
            safeRemoveItem("yes.digitize.v2");
            safeRemoveItem("yes.digitize.pane");
            setDone(true);
            useStore.getState().toast("Digitizer settings reset to defaults", "success");
          }}
        >
          {done ? "Back to the defaults" : "Reset digitizer settings"}
        </Btn>
      </Section>
      <Section title="On-device AI" hint="Bundled with Your Embroidery Software and run locally on this computer — nothing is uploaded.">
        <ul className="m-0 flex list-none flex-col gap-[var(--sp-2)] p-0 pt-[var(--sp-1)]">
          <li className="flex items-center gap-[var(--sp-2)] text-[length:var(--fs-sm)] leading-[var(--lh-normal)] text-[var(--muted)] [&>svg]:shrink-0 [&>svg]:text-[var(--accent-text)]">
            <Cpu width={13} height={13} /> Object selection — click to isolate, remove or separate objects in a picture
          </li>
          <li className="flex items-center gap-[var(--sp-2)] text-[length:var(--fs-sm)] leading-[var(--lh-normal)] text-[var(--muted)] [&>svg]:shrink-0 [&>svg]:text-[var(--accent-text)]">
            <Cpu width={13} height={13} /> Edge detection — find crisp outlines for line art
          </li>
          <li className="flex items-center gap-[var(--sp-2)] text-[length:var(--fs-sm)] leading-[var(--lh-normal)] text-[var(--muted)] [&>svg]:shrink-0 [&>svg]:text-[var(--accent-text)]">
            <Cpu width={13} height={13} /> Line drawing — turn photos and illustrations into clean single-line artwork
          </li>
          <li className="flex items-center gap-[var(--sp-2)] text-[length:var(--fs-sm)] leading-[var(--lh-normal)] text-[var(--muted)] [&>svg]:shrink-0 [&>svg]:text-[var(--accent-text)]">
            <Cpu width={13} height={13} /> Text recognition — read text in a picture and convert it into editable lettering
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
              for (const k of storedKeys()) if (k === key || k.startsWith(key)) safeRemoveItem(k);
            setCleared(true);
            useStore.getState().toast("Autosaved design cleared", "success");
          }}
        >
          {cleared ? "Autosave cleared" : "Clear the autosaved design"}
        </Btn>
      </Section>
      <Section title="Reset" hint="Restores hints, snapping and arrow-key steps to defaults (your designs and machine setups stay untouched).">
        <Btn
          size="small"
          title="Reset hints, snapping and arrow-key preferences to defaults"
          onClick={() => {
            if (!confirm("Reset hints, snapping and arrow-key preferences to defaults? Your designs and machine setups won't be touched.")) return;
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
      <span className={`${FIELD_ROW} mt-[var(--sp-1-5)]`}>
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
