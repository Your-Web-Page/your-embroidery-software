import { FontPickerDialog } from "./Lettering";
import { HoopManagerDialog } from "./HoopManager";
import { RouteDialog } from "./RouteDialog";
import { KnockdownDialog } from "./KnockdownDialog";
import { HoopSplitDialog } from "./HoopSplitDialog";
import { CrossStitchDialog } from "./CrossStitchAssistant";
import { ScreenDialog } from "./ScreenDialog";
import { CalibrateDialog } from "./CalibrateDialog";
import { TestSwatchesDialog } from "./TestSwatches";
import { LicensesDialog } from "./Licenses";
import { OutlineDialog, RepeatDialog } from "./ArrangeTools";
import { ConvertDialog } from "./ConvertTools";
import { useMemo, useState } from "react";
import { CommandPalette } from "./CommandPalette";
import { pending } from "../lib/actions";
import { useStore } from "../store";
import { Btn, Dialog, TextInput } from "./ui";
import { DigitizeDialog } from "./DigitizeDialog";
import { ThreadListDialog } from "./ThreadListDialog";
import { RebuildShapesDialog } from "./RebuildShapes";
import { PrintDialog } from "./PrintDialog";
import { ExportDialog } from "./ExportDialog";
import { SettingsDialog } from "./SettingsDialog";
import { ThreadManager } from "./ThreadManager";
import { ShapeEffectsDialog } from "./ShapeEffects";
import { FilesDialog } from "./FilesDialog";
import { CloudDialog } from "./CloudDialog";
import { AiOptimizeDialog } from "./AiOptimizeDialog";
import { HistoryDialog } from "./HistoryDialog";
import { DstWorkshopDialog } from "./DstWorkshopDialog";
import { DocsDialog } from "./DocsDialog";
import { UpdatesDialog } from "./UpdatesDialog";
import { GroupExportDialog } from "./GroupExportDialog";
import { RenameDialog } from "./RenameDialog";
import { AppliqueCutDialog } from "./AppliqueCutDialog";
import { SpecialtyDialog } from "./SpecialtyDialog";
import { PhotoStitchDialog } from "./PhotoStitchDialog";
import { MonogramDialog } from "./MonogramDialog";
import { BorderDialog } from "./BorderDialog";
import { QuiltDialog } from "./QuiltDialog";
import { IthDialog } from "./IthDialog";
import { SmartEditDialog } from "./SmartEditDialog";
import { StyleTemplatesDialog } from "./StyleTemplatesDialog";
import { BatchExportDialog } from "./BatchExportDialog";
import { MockupDialog } from "./MockupDialog";

const IS_MAC = typeof navigator !== "undefined" && navigator.platform.toLowerCase().includes("mac");
const fmtKeys = (s: string) =>
  IS_MAC
    ? s
        .replace(/Ctrl\+/g, "⌘")
        .replace(/Ctrl-/g, "⌘-")
        .replace(/\bCtrl\b/g, "⌘")
        .replace(/Alt\+/g, "⌥")
        .replace(/Alt-/g, "⌥-")
        .replace(/\bAlt\b/g, "⌥")
    : s;

// ---------------------------------------------------------------------------
// Machine settings

// ---------------------------------------------------------------------------

/** Keyboard shortcuts, grouped by what they act on. */
function buildShortcuts(nudge: number, nudgeBig: number, nodeNudge: number, nodeNudgeBig: number): { group: string; rows: [string, string][] }[] {
  const groups: { group: string; rows: [string, string][] }[] = [
    {
      group: "Everywhere",
      rows: [
        ["Ctrl+K", "Command palette — find any command by name"],
        ["Ctrl+Z / Ctrl+Shift+Z", "Undo / redo"],
        ["Ctrl+N / Ctrl+O / Ctrl+S", "New / open / save (Shift: save as)"],
        ["Ctrl+I / Ctrl+E / Ctrl+P", "Import / export stitch file / print"],
        ["Ctrl+,", "Preferences"],
        ["?", "Keyboard shortcuts"],
        ["F1", "The guide — what every tool does, in Help ▸ Docs"],
      ],
    },
    {
      group: "Tools",
      rows: [
        ["V / A / C / H / M", "Select · Edit nodes · Cutter · Pan · Ruler"],
        ["P / F / S", "Pen (running stitch) · Freehand · Satin column"],
        ["U", "Curvature: click points and the path curves smoothly through them · double-click a point for a corner"],
        ["R / E / T", "Shape · Ellipse · Lettering (click to place, type, Esc to finish)"],
        ["G", "Gradient: drag across a shape · click the line to add a stop · Alt-click a stop to remove it"],
        ["G · Density / Blend", "Drag across a fill: dense where you start, open where you end (Blend: a second colour fades in)"],
        ["D", "Stitch direction: draw guide lines for fill rows or satin angles to follow"],
        ["B", "Shape builder: drag across overlapping shapes to merge · Alt-drag removes · Shift-click adds shapes"],
        ["Esc", "Back to Select (or clear the selection)"],
      ],
    },
    {
      group: "View",
      rows: [
        ["1 / 2 / 3", "Vector · Stitch · Realistic view"],
        ["4", "Finished piece — hides the jump threads you snip off and the basting"],
        ["0 / Shift+0", "Fit hoop / fit design"],
        ["+ / − · wheel / pinch", "Zoom in or out — the wheel and pinch zoom at the pointer"],
        ["Space + drag · middle mouse", "Pan the canvas"],
        ["Shift+D", "Density map"],
      ],
    },
    {
      group: "Stitch-out player",
      rows: [
        ["Animate (bottom bar)", "Open the player — Play sews the design out stitch by stitch"],
        ["← / →", "One stitch back / forward"],
        ["Shift+← / Shift+→", "Previous / next colour block"],
        ["Home / End", "Jump to the start / the end"],
        ["Click or drag the timeline", "Go to that stitch"],
        ["Click an object in a colour bar", "Select it (Shift-click adds) · double-click jumps to where it starts"],
        ["Ctrl + wheel on the timeline", "Zoom the timeline"],
        ["Esc", "Close the player"],
      ],
    },
    {
      group: "Selection & objects",
      rows: [
        ["Ctrl+A", "Select all (Node tool: every point)"],
        ["Ctrl+X / Ctrl+C / Ctrl+V", "Cut / copy / paste objects (works between windows; a pasted picture becomes a tracing reference)"],
        ["Ctrl+] / Ctrl+[", "Sew later / earlier (Shift: last / first)"],
        ["Ctrl+3 / Ctrl+Alt+3", "Hide the selection / show all"],
        ["Ctrl+2 / Ctrl+Alt+2", "Lock the selection / unlock all"],
        ["Right-click", "Context menu for what is under the pointer (right-drag pans)"],
        ["Ctrl+D / Alt+D / Del", "Duplicate / linked clone / delete"],
        ["Arrows (Shift)", `Nudge ${nudge} mm (Shift: ${nudgeBig} mm)`],
        ["Ctrl+G / Ctrl+Shift+G", "Group / ungroup (groups can hold groups; ungroup opens one level)"],
        ["Ctrl+J", "Join: close an open path, or join open paths at their nearest ends"],
        ["Ctrl+Alt+J", "Average: move the selected points to their average position (Node tool)"],
        ["Ctrl+8 / Ctrl+Alt+Shift+8", "Make / release a compound path (several outlines sewn as one shape, inner ones as holes)"],
        ["Ctrl+Shift+C / Ctrl+Shift+V", "Copy / paste stitch properties"],
        ["[ / ] with a selection", "Rotate fill angle by 5° · adjust satin width (Shift: larger step)"],
        ["Double-click an object", "Edit its points (lettering: edit text)"],
        ["Ctrl-click", "Select a single object inside a group"],
        ["Drag a path segment (Node tool)", "Bend the curve · a click adds a point"],
      ],
    },
    {
      group: "Transform",
      rows: [
        ["Alt + drag an object", "Drag out a copy"],
        ["Shift while dragging", "Constrain straight · rotate in 15° steps"],
        ["Scale handles", "Free · Shift: keep proportions · Alt: scale from centre · drag past an edge to flip"],
        ["Rotate", "Drag just outside a corner (or the top handle) · Alt-drag the pivot to move it"],
        ["Ctrl + drag a side handle", "Skew (Shift: 15° steps)"],
        ["Ctrl while dragging", "Temporarily disable smart guides"],
      ],
    },
    {
      group: "Pen & satin",
      rows: [
        ["Click · drag", "Corner point · smooth curve point (Alt: break handles, Space: reposition point, Shift: snap angles)"],
        ["While drawing", "Drag points and handles · click a segment to add a point · Alt-click to delete · double-click: smooth ↔ corner"],
        ["Click an end of a selected path", "Continue drawing from that end"],
        ["Satin: scroll or [ ]", "Set width for the next point · scroll over a point to adjust its width"],
        ["Enter / Esc / Backspace", "Finish path (keep tool) / finish / remove last point"],
        ["Freehand", "Traces the pointer into a smooth curve · end near the start to close the shape"],
        ["Pen", "Points snap to existing points (Ctrl: off) · ending on another running path joins them"],
        ["Cutter", "Click a line to split it · drag across fills to cut them"],
      ],
    },
    {
      group: "Node tool",
      rows: [
        ["Click a segment / Alt-click a point", "Add a point / delete it (on one side of a two-sided satin; Ctrl: on both sides)"],
        ["Alt-click a satin's direction guide", "Delete it"],
        ["Click · Shift-click · drag a box", "Select points · drag to move (Shift: straight, Ctrl: disable snapping)"],
        ["Del / Shift+Del", "Delete points while keeping the curve's shape / plain delete"],
        ["Arrows (Shift)", `Nudge selected points ${nodeNudge} mm (Shift: ${nodeNudgeBig} mm)`],
        ["Shift+C / S / Y", "Corner / smooth / symmetric points"],
        ["Shift+L / U", "Straight / curved segments"],
        ["Shift+B / J", "Break path at selected points / join two end points"],
        ["Alt-drag a handle", "Move one curve handle independently"],
      ],
    },
    {
      group: "Pictures & lettering",
      rows: [
        ["Drop or paste a picture", "Choose: tracing reference (never stitched) or auto-digitize"],
        ["Double-click a reference", "Adjust position and opacity · Enter: done · Del: remove"],
        ["Lettering handles", "Drag the arch handle to curve text, side arrows to adjust letter spacing · double-click to reset"],
      ],
    },
  ];
  return groups.map((g) => ({
    group: g.group,
    rows: g.rows.map(([k, v]) => [fmtKeys(k), fmtKeys(v)]),
  }));
}

export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  const prefs = useStore((s) => s.prefs);
  const [q, setQ] = useState("");
  const shortcuts = useMemo(
    () => buildShortcuts(prefs.nudge, prefs.nudgeBig, prefs.nodeNudge, prefs.nodeNudgeBig),
    [prefs.nudge, prefs.nudgeBig, prefs.nodeNudge, prefs.nodeNudgeBig],
  );
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const match = (r: [string, string]) => words.every((w) => (r[0] + " " + r[1]).toLowerCase().includes(w));
  const groups = shortcuts.map((g) => ({ ...g, rows: g.rows.filter(match) })).filter((g) => g.rows.length);
  return (
    <Dialog wide title="Keyboard shortcuts" onClose={onClose}>
      <TextInput
        style={{ width: "100%", marginBottom: 10 }}
        placeholder="Filter shortcuts…"
        value={q}
        autoFocus
        onChange={(e) => setQ(e.target.value)}
        aria-label="Filter shortcuts"
      />
      <div className="shortcut-groups">
        {groups.map((g) => (
          <section key={g.group}>
            <h4>{g.group}</h4>
            <table className="shortcuts">
              <tbody>
                {g.rows.map(([k, v]) => (
                  <tr key={k + v}>
                    <td>
                      <kbd>{k}</kbd>
                    </td>
                    <td>{v}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ))}
        {!groups.length && (
          <div className="hint" style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span>No shortcut matches “{q.trim()}”.</span>
            <Btn variant="subtle" size="small" onClick={() => setQ("")}>
              Clear search
            </Btn>
          </div>
        )}
      </div>
    </Dialog>
  );
}

export function AboutDialog({ onClose }: { onClose: () => void }) {
  return (
    <Dialog title="Your Embroidery Software" onClose={onClose}>
      <p>
        A modern machine-embroidery editor with a fast built-in stitch engine. Built on embroidery algorithms from Ink/Stitch, extended with extra fill styles
        (sunburst, maze, stipple and more), image auto-digitizing, fabric-aware pull compensation, and smart stitch-order optimisation.
      </p>
      <p className="hint">
        GPL-3.0-or-later. Ink/Stitch © its authors (GPL-3.0). Machine file encoders adapted from Ink/Stitch's pystitch (MIT). Includes the Ink/Stitch
        embroidery-font collection and the Nunito, Bebas Neue and Pacifico fonts (each under its own licence, mostly SIL OFL 1.1).
      </p>
      <Btn
        size="small"
        onClick={() => useStore.getState().setDialog("licenses")}
        title="View Your Embroidery Software's licence and all third-party font and library licences"
      >
        Open-source licences…
      </Btn>
    </Dialog>
  );
}

export function Dialogs() {
  const dialog = useStore((s) => s.dialog);
  const close = () => useStore.getState().setDialog(null);
  switch (dialog) {
    case "route":
      return <RouteDialog onClose={close} />;
    case "knockdown":
      return <KnockdownDialog onClose={close} />;
    case "hoopsplit":
      return <HoopSplitDialog onClose={close} />;
    case "palette":
      return <CommandPalette onClose={close} />;
    case "export":
      return <ExportDialog onClose={close} />;
    case "digitize":
      return (
        <DigitizeDialog
          onClose={() => {
            // an image opened from the start screen: cancelling goes back to the
            // start screen, not to the blank tab it was going to fill
            const s = useStore.getState();
            const cancelled = pending.imageNew && !s.doc.objects.length;
            pending.imageNew = false;
            close();
            if (cancelled) s.set({ home: true });
          }}
        />
      );
    case "ai":
      return <AiOptimizeDialog onClose={close} />;
    case "fonts":
      return <FontPickerDialog onClose={close} />;
    case "hoops":
      return <HoopManagerDialog onClose={close} />;
    case "threads":
      return <ThreadManager onClose={close} />;
    case "settings":
      return <SettingsDialog onClose={close} />;
    case "production":
      return <PrintDialog onClose={close} />;
    case "threadlist":
      return <ThreadListDialog onClose={close} />;
    case "rebuild":
      return <RebuildShapesDialog onClose={close} />;
    case "files":
      return <FilesDialog />;
    case "cloud":
      return <CloudDialog onClose={close} />;
    case "history":
      return <HistoryDialog onClose={close} />;
    case "dstworkshop":
      return <DstWorkshopDialog onClose={close} />;
    case "docs":
      return <DocsDialog onClose={close} />;
    case "updates":
      return <UpdatesDialog onClose={close} />;
    case "groupexport":
      return <GroupExportDialog onClose={close} />;
    case "rename":
      return <RenameDialog onClose={close} />;
    case "shortcuts":
      return <ShortcutsDialog onClose={close} />;
    case "about":
      return <AboutDialog onClose={close} />;
    case "licenses":
      return <LicensesDialog onClose={close} />;
    case "repeat":
      return <RepeatDialog onClose={close} />;
    case "outline":
      return <OutlineDialog onClose={close} />;
    case "convert":
      return <ConvertDialog onClose={close} />;
    case "effects":
      return <ShapeEffectsDialog onClose={close} />;
    case "swatches":
      return <TestSwatchesDialog onClose={close} />;
    case "calibrate":
      return <CalibrateDialog onClose={close} />;
    case "screen":
      return <ScreenDialog onClose={close} />;
    case "crossstitch":
      return <CrossStitchDialog onClose={close} />;
    case "appliquecut":
      return <AppliqueCutDialog onClose={close} />;
    case "specialty":
      return <SpecialtyDialog onClose={close} />;
    case "photo":
      return <PhotoStitchDialog onClose={close} />;
    case "monogram":
      return <MonogramDialog onClose={close} />;
    case "border":
      return <BorderDialog onClose={close} />;
    case "quilt":
      return <QuiltDialog onClose={close} />;
    case "ith":
      return <IthDialog onClose={close} />;
    case "smartedit":
      return <SmartEditDialog onClose={close} />;
    case "styles":
      return <StyleTemplatesDialog onClose={close} />;
    case "batchexport":
      return <BatchExportDialog onClose={close} />;
    case "mockup":
      return <MockupDialog onClose={close} />;
    default:
      return null;
  }
}
