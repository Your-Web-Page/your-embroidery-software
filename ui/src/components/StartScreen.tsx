// The start screen: what opens first, like a word processor's start screen.
// A design can be started, opened from a file or picked from the recent list;
// the designs open in tabs are listed too, so the screen is also the way back
// to one of them. Recents are snapshots on this device (store.ts), one list per
// account, so a closed design is still here after a relaunch.

import { useEffect, useState } from "react";
import { ArrowLeft, FilePlus, FolderOpen, Import, Moon, Settings2, Sun, Trash2 } from "lucide-react";
import { importFile, newDocument, openDocument } from "../lib/actions";
import { objectBounds, unionBoxes } from "../lib/geometry";
import { fabricInfo } from "../lib/materials";
import { isRecentEmpty, recentWhen, sameDesign, type RecentDesign } from "../lib/recent";
import { isTauri } from "../lib/platform";
import { dropPlaceholderTab, forgetRecent, openDesigns, useStore, type OpenDesign } from "../store";
import type { StitchDocument } from "../types";
import { useWindowTitle, WindowControls } from "./WindowControls";
import { BrandMark } from "./BrandMark";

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
  fabric: string;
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
      fabric: fabricInfo(tab.doc.fabric).label,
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
      fabric: fabricInfo(entry.doc.fabric).label,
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

  return (
    <div className="start-screen">
      <header className={`start-top ${isTauri ? "titlebar" : ""}`} data-tauri-drag-region>
        <BrandMark className="start-mark" />
        <span className="start-brand" data-tauri-drag-region>
          Yes
        </span>
        <span className="start-crumb" data-tauri-drag-region>
          Embroidery studio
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
          {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
        </button>
        <button className="icon-btn" aria-label="Settings" title="Settings" onClick={() => useStore.getState().openSettings()}>
          <Settings2 size={16} />
        </button>
        <WindowControls />
      </header>

      <main className="start-main">
        <section className="start-hero" aria-labelledby="start-title">
          <div className="start-hero-art" aria-hidden="true">
            <svg viewBox="0 0 520 420" fill="none">
              <defs>
                <linearGradient id="start-thread" x1="40" y1="344" x2="482" y2="86" gradientUnits="userSpaceOnUse">
                  <stop stopColor="var(--accent-3)" />
                  <stop offset="0.52" stopColor="var(--accent-2)" />
                  <stop offset="1" stopColor="var(--accent)" />
                </linearGradient>
              </defs>
              {/* a patchwork sampler: nested squares, cross stitches and a stepped thread */}
              <rect x="262" y="66" width="228" height="228" stroke="currentColor" strokeOpacity="0.2" strokeWidth="2" />
              <rect x="292" y="96" width="168" height="168" stroke="currentColor" strokeOpacity="0.3" strokeWidth="2" />
              <path d="M292 180h168M376 96v168" stroke="currentColor" strokeOpacity="0.16" strokeWidth="2" />
              <g stroke="var(--accent-2)" strokeWidth="3">
                <path d="m306 110 20 20m0-20-20 20M408 110l20 20m0-20-20 20M306 220l20 20m0-20-20 20" />
              </g>
              <g stroke="var(--accent-3)" strokeWidth="3">
                <path d="M418 230l20 20m0-20-20 20M326 150h20M336 140v20" />
              </g>
              <path d="M40 344h76v-64h74v-72h82v-74h94v-62h90" stroke="url(#start-thread)" strokeWidth="6" />
              <path d="M40 344h76v-64h74v-72h82v-74h94v-62h90" stroke="currentColor" strokeOpacity="0.5" strokeWidth="2" strokeDasharray="8 8" />
              <rect x="36" y="340" width="8" height="8" fill="var(--accent-3)" />
              <rect x="452" y="68" width="8" height="8" fill="var(--accent-2)" />
              <path d="m434 96 58-58" stroke="currentColor" strokeWidth="3" strokeOpacity="0.9" />
              <rect x="488" y="34" width="10" height="10" transform="rotate(45 493 39)" fill="var(--accent-2)" />
            </svg>
          </div>
          <div className="start-hero-content">
            <h1 className="start-title" id="start-title">
              Make something
              <br />
              you can hold.
            </h1>
            <p className="start-lede">Draw it, trace a picture, or open a project. Yes turns it into stitches for your machine.</p>

            <div className="start-actions">
              <button className="start-action primary" onClick={() => newDocument()}>
                <span className="start-action-icon">
                  <FilePlus size={20} />
                </span>
                <span className="start-action-text">
                  <b>New design</b>
                  <small>A blank hoop, ready to draw</small>
                </span>
              </button>
              <button className="start-action" onClick={() => void openDocument(true)}>
                <span className="start-action-icon">
                  <FolderOpen size={20} />
                </span>
                <span className="start-action-text">
                  <b>Open design</b>
                  <small>A .yes project or an embroidery file</small>
                </span>
              </button>
              <button className="start-action" onClick={() => void importFile(true)}>
                <span className="start-action-icon">
                  <Import size={20} />
                </span>
                <span className="start-action-text">
                  <b>Import artwork</b>
                  <small>SVG, PNG, JPG and more</small>
                </span>
              </button>
            </div>
          </div>
        </section>

        <section className="start-recent" aria-labelledby="start-recent-title">
          <div className="start-recent-head">
            <h2 id="start-recent-title">Recent</h2>
            <span className="start-count">{rows.length ? `${plural(rows.length, "design")} on this device` : "Nothing yet"}</span>
          </div>

          {rows.length ? (
            <ul className="start-grid">
              {rows.map((row) => (
                <li className="start-tile" key={row.key}>
                  <button
                    className="start-tile-main"
                    onClick={() => openRow(row)}
                    title={[row.name || "Untitled", row.filePath ?? "Not saved to a file", `${row.fabric} · ${plural(row.doc.threads.length, "colour")}`].join(
                      "\n",
                    )}
                    aria-label={[
                      `${row.tabId ? "Show" : "Open"} ${row.name || "Untitled"}`,
                      row.box ? `${mm(row.box.w)} × ${mm(row.box.h)} mm` : "Empty design",
                      plural(row.doc.objects.length, "object"),
                      plural(row.doc.threads.length, "colour"),
                      row.fabric,
                      row.tabId ? "Open now" : `${fileName(row.filePath)}, ${recentWhen(row.savedAt)}`,
                      row.dirty ? "Unsaved changes" : "",
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  >
                    <Palette colours={row.colours} />
                    <span className="start-tile-body">
                      <span className="start-tile-name">{row.name || "Untitled"}</span>
                      <span className="start-tile-meta">
                        {row.box ? `${mm(row.box.w)} × ${mm(row.box.h)} mm` : "Empty design"} · {plural(row.doc.objects.length, "object")} ·{" "}
                        {plural(row.doc.threads.length, "colour")}
                      </span>
                      <span className="start-tile-when">
                        {row.fabric} ·{" "}
                        {row.tabId ? (
                          <>
                            <span className="start-dot" aria-hidden="true" /> Open now
                          </>
                        ) : (
                          recentWhen(row.savedAt)
                        )}
                        {row.dirty && <span className="start-unsaved"> · Unsaved changes</span>}
                      </span>
                      {row.filePath && <span className="start-tile-file">{fileName(row.filePath)}</span>}
                    </span>
                    <span className="start-tile-cta">{row.tabId ? "Show" : "Open"}</span>
                  </button>
                  {!row.tabId && row.recentId && (
                    <button
                      className="icon-btn start-tile-remove"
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
                </li>
              ))}
            </ul>
          ) : (
            <div className="start-empty">
              <span className="start-empty-icon">
                <FilePlus size={22} />
              </span>
              <b>No designs yet</b>
              <p>Start one above, or open a saved project. Designs you work on show up here.</p>
            </div>
          )}

          <p className="start-note">Recent designs stay on this device, so they open even after their tab closes. Open design reads the latest file.</p>
        </section>
      </main>
    </div>
  );
}
