// The start screen: what opens first, like a word processor's start screen.
// A design can be started, opened from a file or picked from the recent table;
// the designs open in tabs are listed too, so the screen is also the way back
// to one of them. Recents are snapshots on this device (store.ts), one list per
// account, so a closed design is still here after a relaunch.

import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, FilePlus2, FolderOpen, ImagePlus, Mountain, Moon, Settings2, Sun, Trash2 } from "lucide-react";
import { importFile, newDocument, openDocument } from "../lib/actions";
import { objectBounds, unionBoxes } from "../lib/geometry";
import { fabricInfo } from "../lib/materials";
import { isRecentEmpty, recentWhen, sameDesign, type RecentDesign } from "../lib/recent";
import { isTauri } from "../lib/platform";
import { loadSample } from "../sample";
import { dropPlaceholderTab, forgetRecent, openDesigns, useStore, type OpenDesign } from "../store";
import type { StitchDocument } from "../types";
import { useWindowTitle, WindowControls } from "./WindowControls";

interface Row {
  key: string;
  name: string;
  doc: StitchDocument;
  filePath: string | null;
  dirty: boolean;
  savedAt: number;
  tabId: string | null;
  recentId: string | null;
  box: ReturnType<typeof unionBoxes>;
  colours: string[];
}

/** Open tabs first (in tab order), then the recents that aren't open. */
function buildRows(recent: RecentDesign[], open: OpenDesign[]): Row[] {
  const used = new Set<string>();
  const rows: Row[] = [];
  const push = (row: Row) => rows.push(row);
  for (const tab of open) {
    // a blank new tab is a placeholder, not a design; an empty saved design is one
    if (isRecentEmpty(tab.doc, tab.filePath, tab.dirty)) continue;
    // the tab's own row id wins; only a restored tab without one falls back to matching
    const match =
      tab.recentId === undefined
        ? recent.find((e) => !used.has(e.id) && sameDesign({ name: tab.doc.name, filePath: tab.filePath }, { name: e.doc.name, filePath: e.filePath }))
        : tab.recentId
          ? recent.find((e) => !used.has(e.id) && e.id === tab.recentId)
          : undefined;
    if (match) used.add(match.id);
    push({
      key: `tab:${tab.tabId}`,
      name: tab.doc.name,
      doc: tab.doc,
      filePath: tab.filePath,
      dirty: tab.dirty,
      savedAt: match?.savedAt ?? 0,
      tabId: tab.tabId,
      recentId: match?.id ?? null,
      box: unionBoxes(tab.doc.objects.map(objectBounds)),
      colours: tab.doc.threads.map((t) => t.color),
    });
  }
  for (const entry of recent) {
    if (used.has(entry.id) || isRecentEmpty(entry.doc, entry.filePath, entry.dirty)) continue;
    push({
      key: `recent:${entry.id}`,
      name: entry.doc.name || "Untitled",
      doc: entry.doc,
      filePath: entry.filePath,
      dirty: entry.dirty,
      savedAt: entry.savedAt,
      tabId: null,
      recentId: entry.id,
      box: unionBoxes(entry.doc.objects.map(objectBounds)),
      colours: entry.doc.threads.map((t) => t.color),
    });
  }
  return rows;
}

const mm = (n: number) => (Math.round(n * 10) / 10).toLocaleString(undefined, { maximumFractionDigits: 1 });
const fileName = (path: string | null) => {
  if (!path) return "Not saved to a file";
  const name = path.split(/[\\/]/).pop() || path;
  return name;
};
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function Palette({ colours }: { colours: string[] }) {
  const stops = colours.slice(0, 4).map((c, i, all) => `${c} ${Math.round((i / all.length) * 360)}deg ${Math.round(((i + 1) / all.length) * 360)}deg`);
  return <span className="start-thumb" aria-hidden="true" style={stops.length ? { backgroundImage: `conic-gradient(${stops.join(", ")})` } : undefined} />;
}

export function StartScreen() {
  // The screen follows the tab list, the shown design and its file state, not
  // planning, toasts or canvas changes: object bounds are not recomputed on them.
  const theme = useStore((s) => s.theme);
  const setTheme = useStore((s) => s.setTheme);
  const recent = useStore((s) => s.recent);
  const tabs = useStore((s) => s.tabs);
  const activeTab = useStore((s) => s.activeTab);
  const shownDoc = useStore((s) => s.doc);
  const filePath = useStore((s) => s.filePath);
  const saved = useStore((s) => s.saved);
  const recentId = useStore((s) => s.recentId);
  const rows = buildRows(recent, openDesigns({ ...useStore.getState(), tabs, activeTab, doc: shownDoc, filePath, saved, recentId }));
  // the blank tab left after closing the last design is not something to go back to
  const canReturn = shownDoc.objects.length > 0 || !!filePath || !saved;
  const [, tick] = useState(0);
  useWindowTitle("Your Embroidery Software");

  // "5 min ago" stays true while the screen is left open.
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 60_000);
    return () => clearInterval(timer);
  }, []);

  const openRow = (row: Row) => {
    const s = useStore.getState();
    if (row.tabId) {
      if (row.tabId === s.activeTab) s.set({ home: false });
      else s.switchTab(row.tabId);
    } else if (row.recentId) {
      const entry = s.recent.find((e) => e.id === row.recentId);
      if (entry) {
        s.newTab(entry.doc, entry.filePath, entry.dirty, entry.id);
        dropPlaceholderTab(s);
      }
    }
  };

  const removeRow = (row: Row) => {
    if (!row.recentId) return;
    const why = row.filePath ? "It has changes that aren't in its file." : "It isn't saved to a file, so this copy is the only one.";
    if ((!row.filePath || row.dirty) && !confirm(`Remove “${row.name || "Untitled"}” from recent designs? ${why}`)) return;
    forgetRecent(row.recentId);
  };

  const openSample = () => {
    const s = useStore.getState();
    // the mark, not the name: a user's own design can also be called "Mountain badge"
    const sample = openDesigns(s).find((d) => d.doc.sample === true);
    if (sample) {
      if (sample.tabId === s.activeTab) s.set({ home: false });
      else s.switchTab(sample.tabId);
    } else loadSample();
  };

  return (
    <div className="start-screen">
      <header className={`start-top ${isTauri ? "titlebar" : ""}`} data-tauri-drag-region>
        <img className="start-mark" src="/icon.svg" alt="" draggable={false} data-tauri-drag-region />
        <span className="start-brand" data-tauri-drag-region>
          Your Embroidery Software
        </span>
        <span className="start-crumb" data-tauri-drag-region>
          Start
        </span>
        <span className="start-top-drag" data-tauri-drag-region />
        {canReturn && (
          <button
            className="btn ghost start-back"
            onClick={() => useStore.getState().set({ home: false })}
            title="Back to the design that is open"
            aria-label="Back to design"
          >
            <ArrowLeft size={15} />
            <span className="start-back-text">Back to design</span>
          </button>
        )}
        <button
          className="icon-btn"
          aria-label={theme === "dark" ? "Light theme" : "Dark theme"}
          title={theme === "dark" ? "Light theme" : "Dark theme"}
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
        >
          {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
        </button>
        <button className="icon-btn" aria-label="Settings" title="Settings" onClick={() => useStore.getState().openSettings()}>
          <Settings2 size={15} />
        </button>
        <WindowControls />
      </header>

      <main className="start-main">
        <section className="start-left" aria-labelledby="start-title">
          <p className="start-eyebrow">Start</p>
          <h1 className="start-title" id="start-title">
            Start a new design.
          </h1>
          <p className="start-lede">Draw it, digitize a picture or open a project — then send it to your machine.</p>

          <div className="start-actions">
            <button className="start-action primary" onClick={() => newDocument()}>
              <span className="start-action-icon">
                <FilePlus2 size={18} />
              </span>
              <span className="start-action-text">
                <b>New design</b>
                <small>Set the machine, hoop and needles</small>
              </span>
            </button>
            <button className="start-action" onClick={() => void openDocument(true)}>
              <span className="start-action-icon">
                <FolderOpen size={18} />
              </span>
              <span className="start-action-text">
                <b>Open design…</b>
                <small>A .yes project or embroidery file</small>
              </span>
            </button>
            <button className="start-action" onClick={() => void importFile(true)}>
              <span className="start-action-icon">
                <ImagePlus size={18} />
              </span>
              <span className="start-action-text">
                <b>Import artwork…</b>
                <small>SVG, PNG, JPG and more</small>
              </span>
            </button>
          </div>

          <div className="start-alt">
            <button className="start-sample" onClick={openSample}>
              <Mountain size={15} />
              Open the sample design
              <ArrowRight size={13} />
            </button>
            <p className="start-tip">New here? The sample shows fills, satins and running-stitch details in one design.</p>
          </div>
        </section>

        <section className="start-recent" aria-labelledby="start-recent-title">
          <div className="start-recent-head">
            <h2 id="start-recent-title">Recent designs</h2>
            <span className="start-count">{rows.length ? `${plural(rows.length, "design")} on this device` : "Nothing yet"}</span>
          </div>

          <div className="start-card">
            {rows.length ? (
              <div className="start-table-wrap">
                <table className="start-table" aria-labelledby="start-recent-title">
                  <thead>
                    <tr>
                      <th scope="col">Design</th>
                      <th scope="col" className="start-col-size">
                        Size
                      </th>
                      <th scope="col" className="start-col-contents">
                        Contents
                      </th>
                      <th scope="col" className="start-col-fabric">
                        Fabric
                      </th>
                      <th scope="col" className="start-col-time">
                        Last used
                      </th>
                      <th scope="col" className="start-col-act">
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr key={row.key}>
                        <td className="start-col-design">
                          <span className="start-design-cell">
                            <Palette colours={row.colours} />
                            <span className="start-design-text">
                              <button
                                className="start-design-name"
                                onClick={() => openRow(row)}
                                title={[row.name || "Untitled", row.filePath ?? "Not saved to a file"].join("\n")}
                              >
                                {row.name || "Untitled"}
                              </button>
                              <span className="start-file" title={row.filePath ?? undefined}>
                                {fileName(row.filePath)}
                              </span>
                              <span
                                className="start-file start-mobile-when"
                                title={`${row.tabId ? "Open now" : recentWhen(row.savedAt)}${row.dirty ? " · Unsaved changes" : ""}`}
                              >
                                {row.tabId ? "Open now" : recentWhen(row.savedAt)}
                                {row.dirty ? " · Unsaved changes" : ""}
                              </span>
                            </span>
                          </span>
                        </td>
                        <td className="start-col-size" title={row.box ? `${row.doc.hoop.width} × ${row.doc.hoop.height} mm hoop` : undefined}>
                          {row.box ? `${mm(row.box.w)} × ${mm(row.box.h)} mm` : "—"}
                        </td>
                        <td className="start-col-contents">
                          {plural(row.doc.objects.length, "object")} · {plural(row.doc.threads.length, "colour")}
                        </td>
                        <td className="start-col-fabric">{fabricInfo(row.doc.fabric).label}</td>
                        <td className="start-col-time">
                          {row.tabId ? (
                            <span className="start-now">
                              <span className="start-dot" aria-hidden="true" /> Open now
                            </span>
                          ) : (
                            <span className="start-time" title={new Date(row.savedAt).toLocaleString()}>
                              {recentWhen(row.savedAt)}
                            </span>
                          )}
                          {row.dirty && <span className="start-unsaved">Unsaved changes</span>}
                        </td>
                        <td className="start-col-act">
                          <button
                            className="btn sm start-open"
                            onClick={() => openRow(row)}
                            title={`${row.tabId ? "Show" : "Open"} ${row.name || "Untitled"}`}
                            aria-label={`${row.tabId ? "Show" : "Open"} ${row.name || "Untitled"}`}
                          >
                            {row.tabId ? "Show" : "Open"}
                          </button>
                          {!row.tabId && row.recentId && (
                            <button
                              className="icon-btn start-remove"
                              onClick={() => removeRow(row)}
                              title={
                                !row.filePath
                                  ? "Remove from recent designs — this is the only copy"
                                  : row.dirty
                                    ? "Remove from recent designs — it has unsaved changes"
                                    : "Remove from recent designs — the file itself stays"
                              }
                              aria-label={`Remove ${row.name || "Untitled"} from recent designs`}
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="start-empty">
                <span className="start-empty-icon">
                  <FilePlus2 size={20} />
                </span>
                <b>No recent designs yet</b>
                <p>Designs you open, save or close show up here, so you can pick up where you left off.</p>
              </div>
            )}
          </div>
          <p className="start-note">
            Recent designs are kept on this device, so they open even after their tab closes. Use Open design… to read the latest file.
          </p>
        </section>
      </main>
    </div>
  );
}
