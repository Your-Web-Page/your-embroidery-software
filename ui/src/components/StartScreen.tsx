// The start screen: what opens first, like a word processor's start screen.
// A design can be started, opened from a file or picked from the recent list;
// the designs open in tabs are listed too, so the screen is also the way back
// to one of them. Recents are snapshots on this device (store.ts), one list per
// account, so a closed design is still here after a relaunch.

import { ArrowLeft, FileArrowDown as Import, FilePlus, FolderOpen, Sliders as Settings2, TrashBin as Trash2 } from "@gravity-ui/icons";
import { useEffect, useState } from "react";
import { IMAGE_EXT, MACHINE_EXT, importFile, newDocument, openDocument, openStoredDocument } from "../lib/actions";
import { objectBounds, unionBoxes } from "../lib/geometry";
import { fabricInfo } from "../lib/materials";
import { isRecentEmpty, recentWhen, sameDesign, type RecentDesign } from "../lib/recent";
import { readStored, serverAvailable, storedFiles, type StoredEntry } from "../lib/serverFiles";
import { dropPlaceholderTab, forgetRecent, openDesigns, useStore, type OpenDesign } from "../store";
import type { StitchDocument } from "../types";
import { useWindowTitle, WindowControls } from "./WindowControls";
import { BrandMark } from "./BrandMark";
import { Btn } from "./ui";
import { ThemeButton } from "./ThemeButton";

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
const when = (t: number) => new Date(t).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
const entrySize = (b: number) => (b >= 1024 * 1024 ? `${(b / 1048576).toFixed(1)} MB` : b >= 1024 ? `${Math.round(b / 1024)} kB` : `${b} B`);
const stem = (name: string) => name.replace(/\.[^.]+$/, "");

/** The files the Open design dialog can open, listed on the server's start screen. */
const PAGE_SIZE = 8;
const DESIGN_EXT = new Set(["yes", "svg", ...IMAGE_EXT, ...MACHINE_EXT]);
const isDesignFile = (name: string) => DESIGN_EXT.has(name.split(".").pop()?.toLowerCase() ?? "");

const startTopButton =
  "size-[calc(var(--sp-unit)*8.5)] min-w-[calc(var(--sp-unit)*8.5)] p-0 text-[var(--chrome-muted)] hover:bg-[var(--chrome-hover)] hover:text-[var(--chrome-fg)] max-[860px]:size-11 max-[860px]:min-w-11";
const startAction =
  "flex h-auto min-h-0 w-full items-center justify-start gap-3 whitespace-normal rounded-[var(--r-2xl)] border p-3 px-3.5 text-left text-[length:var(--fs-md)] max-[1000px]:h-full max-[1000px]:flex-col max-[1000px]:items-start max-[1000px]:gap-2.5 max-[560px]:flex-row max-[560px]:items-center max-[560px]:gap-3 max-[560px]:px-3 max-[560px]:py-2.5";
const startActionSecondary = `${startAction} border-[var(--chrome-border)] bg-[color-mix(in_srgb,var(--chrome-fg)_7%,var(--chrome))] text-[var(--chrome-fg)] hover:border-[var(--accent-2)] hover:bg-[var(--chrome-hover)]`;
const startActionPrimary = `${startAction} border-[var(--accent)] bg-[var(--accent-grad)] text-[var(--accent-fg)] hover:border-[var(--accent-hover)] hover:bg-[var(--accent-hover)] hover:text-[var(--accent-fg)]`;
const startActionIcon =
  "grid size-[calc(var(--sp-unit)*10.5)] shrink-0 place-items-center rounded-[var(--r-lg)] border border-[color-mix(in_srgb,var(--chrome-fg)_18%,transparent)] bg-[color-mix(in_srgb,var(--chrome-fg)_10%,var(--chrome))] text-[var(--chrome-fg)] max-[560px]:size-[calc(var(--sp-unit)*9.5)]";
const startTileButton =
  "group grid h-auto min-h-0 w-full flex-1 grid-cols-[50px_minmax(0,1fr)_auto] items-center justify-start gap-2.5 whitespace-normal rounded-[var(--r-lg)] border-0 bg-transparent p-3 text-left text-[var(--text)] text-[length:var(--fs-md)] font-normal hover:bg-transparent max-[560px]:grid-cols-[44px_minmax(0,1fr)_auto] max-[560px]:gap-2 max-[560px]:p-2.5";
const startThumbClass =
  "relative size-12 shrink-0 overflow-hidden rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-2)] max-[560px]:size-[calc(var(--sp-unit)*10.5)]";

function Palette({ colours }: { colours: string[] }) {
  const stops = colours.slice(0, 4).map((c, i, all) => `${c} ${Math.round((i / all.length) * 360)}deg ${Math.round(((i + 1) / all.length) * 360)}deg`);
  return <span className={startThumbClass} aria-hidden="true" style={stops.length ? { backgroundImage: `conic-gradient(${stops.join(", ")})` } : undefined} />;
}

export function StartScreen() {
  // The screen follows the tab list, the shown design and its file state, not
  // planning, toasts or canvas changes: object bounds are not recomputed on them.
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
  // A page served from Yes's folder lists every design saved there, in pages.
  // Other builds (desktop, a plain static page) have no folder to list and
  // keep the recent list.
  const [folder, setFolder] = useState<boolean | null>(null);
  const [files, setFiles] = useState<StoredEntry[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [opening, setOpening] = useState<string | null>(null);
  const totalPages = Math.max(1, Math.ceil((files?.length ?? 0) / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageFiles = (files ?? []).slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const [, tick] = useState(0);
  useWindowTitle("Your Embroidery Software");

  // "5 min ago" stays true while the screen is left open.
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 60_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let live = true;
    void (async () => {
      if (!(await serverAvailable())) {
        if (live) setFolder(false);
        return;
      }
      if (!live) return;
      setFolder(true);
      try {
        const all = await storedFiles();
        if (!live) return;
        setFiles(all.filter((f) => isDesignFile(f.name)).sort((a, b) => b.modified - a.modified || a.name.localeCompare(b.name)));
      } catch (e) {
        if (live) setLoadError((e as Error).message);
      }
    })();
    return () => {
      live = false;
    };
  }, []);

  const openEntry = async (entry: StoredEntry) => {
    if (opening) return;
    setOpening(entry.path);
    try {
      await openStoredDocument(entry.path, await readStored(entry.path));
    } catch (e) {
      useStore.getState().toast(`Could not open ${entry.name}: ${(e as Error).message}`, "error");
    } finally {
      setOpening(null);
    }
  };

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
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[var(--bg)]">
      <header
        className="flex min-h-14 flex-none items-center gap-1 border-b border-[var(--border)] bg-[var(--chrome)] px-3 pl-6 text-[var(--chrome-fg)] select-none max-[860px]:pl-4 max-[560px]:min-h-[calc(var(--sp-unit)*13.5)] max-[560px]:pr-1.5 max-[560px]:pl-3"
        data-tauri-drag-region
      >
        <BrandMark className="size-7 shrink-0 text-[var(--chrome-fg)] max-[560px]:size-6" />
        <span
          className="pl-1.5 text-[length:var(--fs-2xl)] font-bold tracking-[var(--track-wide)] text-[var(--chrome-fg)] [font-family:var(--display)] max-[560px]:text-[length:var(--fs-xl)]"
          data-tauri-drag-region
        >
          Yes
        </span>
        <span
          className="ml-1 border-l border-[var(--chrome-border)] pl-3 text-[length:var(--fs-xs)] font-medium text-[var(--chrome-muted)] max-[720px]:hidden"
          data-tauri-drag-region
        >
          Embroidery studio
        </span>
        <span className="min-w-6 flex-1 self-stretch" data-tauri-drag-region />
        {canReturn && (
          <Btn
            variant="subtle"
            size="small"
            className="gap-1 border border-[var(--chrome-border)] bg-[var(--chrome-soft)] text-[var(--chrome-fg)] hover:border-[var(--chrome-fg)] hover:bg-[var(--chrome-hover)] hover:text-[var(--chrome-fg)] max-[860px]:h-11"
            onClick={() => useStore.getState().set({ home: false })}
            title="Back to the design that is open"
            aria-label="Back to design"
          >
            <ArrowLeft width={15} height={15} />
            <span className="max-[720px]:hidden">Back to design</span>
          </Btn>
        )}
        <ThemeButton className={startTopButton} />
        <Btn
          variant="subtle"
          size="small"
          iconOnly
          className={startTopButton}
          aria-label="Settings"
          title="Settings"
          onClick={() => useStore.getState().openSettings()}
        >
          <Settings2 width={16} height={16} />
        </Btn>
        <WindowControls />
      </header>

      <main className="mx-auto grid min-h-0 w-full max-w-[calc(var(--sp-unit)*340)] flex-1 grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)] items-stretch gap-8 overflow-auto p-8 [scrollbar-width:thin] max-[1120px]:gap-6 max-[1120px]:p-6 max-[1000px]:flex max-[1000px]:max-w-[calc(var(--sp-unit)*205)] max-[1000px]:flex-col max-[1000px]:items-stretch max-[1000px]:gap-5 max-[1000px]:p-5 max-[860px]:p-4 max-[560px]:gap-4 max-[560px]:p-3">
        <section
          className="relative flex min-h-[calc(var(--sp-unit)*145)] min-w-0 items-center overflow-hidden rounded-[var(--r-2xl)] border border-[var(--border)] bg-[var(--bg-3)] p-10 pb-8 text-[var(--text)] shadow-[var(--shadow-lg)] isolate max-[1120px]:p-8 max-[1000px]:min-h-max max-[860px]:p-6 max-[560px]:p-5"
          aria-labelledby="start-title"
        >
          <div
            className="pointer-events-none absolute top-1/2 right-4 z-0 hidden h-[calc(var(--sp-unit)*67.5)] w-[calc(var(--sp-unit)*82.5)] -translate-y-1/2 text-[var(--chrome-fg)] opacity-65 max-[1000px]:block max-[560px]:right-2 max-[560px]:h-[calc(var(--sp-unit)*50)] max-[560px]:w-[calc(var(--sp-unit)*60)] max-[560px]:opacity-22 [&_svg]:block [&_svg]:size-full"
            aria-hidden="true"
          >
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
          <div className="relative z-[3] w-[min(100%,400px)] max-[1000px]:w-[min(100%,440px)]">
            <h1
              className="m-0 text-[length:var(--fs-4xl)] leading-[var(--lh-tightest)] font-bold tracking-[var(--track-tight)] text-[var(--chrome-fg)] [font-family:var(--display)] max-[860px]:text-[length:var(--fs-3xl)] max-[720px]:text-[length:var(--fs-3xl)] max-[560px]:text-[length:var(--fs-2xl)] max-[380px]:text-[length:var(--fs-xl)]"
              id="start-title"
            >
              Make something
              <br />
              you can hold.
            </h1>
            <p className="mt-[var(--sp-4-5)] mb-6 max-w-[36ch] text-[length:var(--fs-md)] leading-[var(--lh-loose-plus)] text-[var(--chrome-muted)] max-[560px]:mt-3 max-[560px]:mb-4 max-[560px]:leading-[var(--lh-loose)]">
              Draw it, trace a picture, or open a project. Yes turns it into stitches for your machine.
            </p>

            <div className="flex flex-col gap-2.5 max-[1000px]:grid max-[1000px]:grid-cols-3 max-[560px]:grid-cols-1 max-[560px]:gap-2">
              <Btn variant="primary" className={startActionPrimary} onClick={() => newDocument()}>
                <span
                  className={`${startActionIcon} border-transparent bg-[color-mix(in_srgb,var(--accent-fg)_18%,transparent)] text-[var(--accent-fg)]`}
                >
                  <FilePlus width={20} height={20} />
                </span>
                <span className="flex min-w-0 flex-col gap-0.5">
                  <b className="text-[length:var(--fs-lg)] font-semibold tracking-[var(--track-wide)] [font-family:var(--display)] max-[560px]:text-[length:var(--fs-md)]">New design</b>
                  <small className="text-xs text-[var(--accent-fg)] opacity-88">A blank hoop, ready to draw</small>
                </span>
              </Btn>
              <Btn variant="secondary" className={startActionSecondary} onClick={() => void openDocument(true)}>
                <span className={startActionIcon}>
                  <FolderOpen width={20} height={20} />
                </span>
                <span className="flex min-w-0 flex-col gap-0.5">
                  <b className="text-[length:var(--fs-lg)] font-semibold tracking-[var(--track-wide)] [font-family:var(--display)] max-[560px]:text-[length:var(--fs-md)]">Open design</b>
                  <small className="text-xs text-[var(--chrome-muted)]">A .yes project or an embroidery file</small>
                </span>
              </Btn>
              <Btn variant="secondary" className={startActionSecondary} onClick={() => void importFile(true)}>
                <span className={startActionIcon}>
                  <Import width={20} height={20} />
                </span>
                <span className="flex min-w-0 flex-col gap-0.5">
                  <b className="text-[length:var(--fs-lg)] font-semibold tracking-[var(--track-wide)] [font-family:var(--display)] max-[560px]:text-[length:var(--fs-md)]">Import artwork</b>
                  <small className="text-xs text-[var(--chrome-muted)]">SVG, PNG, JPG and more</small>
                </span>
              </Btn>
            </div>
          </div>
        </section>

        <section
          className="flex min-w-0 flex-col rounded-[var(--r-2xl)] border border-[var(--border)] bg-[var(--bg-3)] p-6 shadow-[var(--shadow-lg)] max-[1000px]:flex-none max-[1000px]:p-5 max-[860px]:p-4 max-[560px]:p-3"
          aria-labelledby="start-recent-title"
        >
          <div className="mb-4 flex items-baseline justify-between gap-3 max-[1000px]:items-center max-[560px]:flex-col max-[560px]:items-start max-[560px]:gap-1.5">
            <h2
              className="m-0 text-[length:var(--fs-2xl)] font-bold tracking-[var(--track-snug)] text-[var(--text)] [font-family:var(--display)]"
              id="start-recent-title"
            >
              {folder ? "Designs" : "Recent"}
            </h2>
            <span className="rounded-[var(--r-full)] border border-[var(--border)] bg-[var(--panel)] px-2.5 py-1 font-mono text-[length:var(--fs-2xs)] font-medium whitespace-nowrap text-[var(--muted)]">
              {folder ? (files ? plural(files.length, "design") : "Reading…") : rows.length ? `${plural(rows.length, "recent design")}` : "Nothing yet"}
            </span>
          </div>

          {folder ? (
            loadError ? (
              <div className="flex min-h-[calc(var(--sp-unit)*70)] flex-col items-center justify-center rounded-[var(--r-lg)] border border-dashed border-[var(--border)] bg-[var(--bg-3)] px-5 py-8 text-center text-[var(--muted)]">
                <b className="text-[length:var(--fs-xl)] font-semibold text-[var(--text)] [font-family:var(--display)]">Could not read the designs</b>
                <p className="m-0 mt-1 max-w-[36ch] text-xs leading-[var(--lh-relaxed)] text-[var(--muted)]">{loadError}</p>
              </div>
            ) : !files ? (
              <div className="flex min-h-[calc(var(--sp-unit)*70)] flex-col items-center justify-center rounded-[var(--r-lg)] border border-dashed border-[var(--border)] bg-[var(--bg-3)] px-5 py-8 text-center text-[var(--muted)]">
                <b className="text-[length:var(--fs-xl)] font-semibold text-[var(--text)] [font-family:var(--display)]">Reading your designs…</b>
                <p className="m-0 mt-1 max-w-[36ch] text-xs leading-[var(--lh-relaxed)] text-[var(--muted)]">Listing the design files in your folder on this server.</p>
              </div>
            ) : files.length ? (
              <>
                <ul className="m-0 mb-4 grid list-none grid-cols-[repeat(auto-fill,minmax(340px,1fr))] gap-2.5 p-0 max-[720px]:grid-cols-1 max-[560px]:mb-3">
                  {pageFiles.map((f) => (
                    <li
                      className="group flex min-w-0 items-stretch overflow-hidden rounded-[var(--r-lg)] border border-[var(--border)] bg-[var(--bg-3)] shadow-[var(--shadow-sm)] transition-[border-color] hover:border-[var(--accent)]"
                      key={f.path}
                    >
                      <Btn
                        variant="subtle"
                        className={startTileButton}
                        onClick={() => void openEntry(f)}
                        disabled={opening !== null}
                        title={`${stem(f.name)}\n${f.path}\nIn your folder on this server`}
                        aria-label={`Open ${stem(f.name)}, ${f.path}, modified ${when(f.modified)}`}
                      >
                        <span
                          className="relative grid size-12 shrink-0 place-items-center overflow-hidden rounded-[var(--r-md)] border border-[var(--border)] bg-[var(--accent-soft)] font-mono text-[length:var(--fs-2xs)] font-semibold tracking-[var(--track-label)] text-[var(--accent-text)] max-[560px]:size-[calc(var(--sp-unit)*10.5)]"
                          aria-hidden="true"
                        >
                          {f.name.split(".").pop()?.toUpperCase() ?? ""}
                        </span>
                        <span className="flex min-w-0 flex-col gap-1">
                          <span className="overflow-hidden text-[length:var(--fs-lg)] font-semibold tracking-normal text-ellipsis whitespace-nowrap text-[var(--text)] [font-family:var(--display)]">
                            {stem(f.name)}
                          </span>
                          <span className="text-[length:var(--fs-xs)] leading-[var(--lh-normal)] text-[var(--faint)]">
                            {f.path.includes("/") ? `${f.path.split("/").slice(0, -1).join("/")} · ` : ""}
                            {entrySize(f.size)}
                          </span>
                          <span className="flex flex-wrap items-center gap-1 gap-y-0.5 text-[length:var(--fs-xs)] leading-[var(--lh-normal)] text-[var(--faint)]">
                            {opening === f.path ? "Opening…" : when(f.modified)}
                          </span>
                          <span className="text-[length:var(--fs-xs)] leading-[var(--lh-normal)] text-[var(--faint)]">{f.name}</span>
                        </span>
                        <span className="flex-none self-center rounded-[var(--r-full)] border border-[var(--border)] bg-[var(--panel)] px-2.5 py-1 text-[length:var(--fs-xs)] font-semibold text-[var(--accent-text)] group-hover:border-[var(--accent)] group-hover:bg-[var(--accent)] group-hover:text-[var(--accent-fg)]">
                          Open
                        </span>
                      </Btn>
                    </li>
                  ))}
                </ul>
                {totalPages > 1 && (
                  <nav className="mt-2 flex items-center justify-center gap-3" aria-label="Design pages">
                    <Btn variant="subtle" size="small" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>
                      Previous
                    </Btn>
                    <span className="font-mono text-[length:var(--fs-xs)] whitespace-nowrap text-[var(--muted)]">
                      Page {currentPage} of {totalPages}
                    </span>
                    <Btn variant="subtle" size="small" disabled={currentPage >= totalPages} onClick={() => setPage(currentPage + 1)}>
                      Next
                    </Btn>
                  </nav>
                )}
              </>
            ) : (
              <div className="flex min-h-[calc(var(--sp-unit)*70)] flex-col items-center justify-center rounded-[var(--r-lg)] border border-dashed border-[var(--border)] bg-[var(--bg-3)] px-5 py-8 text-center text-[var(--muted)]">
                <span className="mb-3 grid size-12 place-items-center rounded-[var(--r-lg)] border border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]">
                  <FilePlus width={22} height={22} />
                </span>
                <b className="text-[length:var(--fs-xl)] font-semibold text-[var(--text)] [font-family:var(--display)]">No designs yet</b>
                <p className="m-0 mt-1 max-w-[36ch] text-xs leading-[var(--lh-relaxed)] text-[var(--muted)]">
                  Start one above and save it, or open a file. Designs saved in your folder on this server show up here.
                </p>
              </div>
            )
          ) : rows.length ? (
            <ul className="m-0 mb-4 grid list-none grid-cols-[repeat(auto-fill,minmax(340px,1fr))] gap-2.5 p-0 max-[720px]:grid-cols-1 max-[560px]:mb-3">
              {rows.map((row) => (
                <li
                  className="group flex min-w-0 items-stretch overflow-hidden rounded-[var(--r-lg)] border border-[var(--border)] bg-[var(--bg-3)] shadow-[var(--shadow-sm)] transition-[border-color] hover:border-[var(--accent)]"
                  key={row.key}
                >
                  <Btn
                    variant="subtle"
                    className={startTileButton}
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
                    <span className="flex min-w-0 flex-col gap-1">
                      <span className="overflow-hidden text-[length:var(--fs-lg)] font-semibold tracking-normal text-ellipsis whitespace-nowrap text-[var(--text)] [font-family:var(--display)]">
                        {row.name || "Untitled"}
                      </span>
                      <span className="text-[length:var(--fs-xs)] leading-[var(--lh-normal)] text-[var(--faint)]">
                        {row.box ? `${mm(row.box.w)} × ${mm(row.box.h)} mm` : "Empty design"} · {plural(row.doc.objects.length, "object")} ·{" "}
                        {plural(row.doc.threads.length, "colour")}
                      </span>
                      <span className="flex flex-wrap items-center gap-1 gap-y-0.5 text-[length:var(--fs-xs)] leading-[var(--lh-normal)] text-[var(--faint)]">
                        {row.fabric} ·{" "}
                        {row.tabId ? (
                          <>
                            <span className="size-1.5 shrink-0 rounded-[var(--r-full)] bg-[var(--success)]" aria-hidden="true" /> Open now
                          </>
                        ) : (
                          recentWhen(row.savedAt)
                        )}
                        {row.dirty && <span className="text-[var(--warning-text)]"> · Unsaved changes</span>}
                      </span>
                      {row.filePath && <span className="text-[length:var(--fs-xs)] leading-[var(--lh-normal)] text-[var(--faint)]">{fileName(row.filePath)}</span>}
                    </span>
                    <span className="flex-none self-center rounded-[var(--r-full)] border border-[var(--border)] bg-[var(--panel)] px-2.5 py-1 text-[length:var(--fs-xs)] font-semibold text-[var(--accent-text)] group-hover:border-[var(--accent)] group-hover:bg-[var(--accent)] group-hover:text-[var(--accent-fg)]">
                      {row.tabId ? "Show" : "Open"}
                    </span>
                  </Btn>
                  {!row.tabId && row.recentId && (
                    <Btn
                      variant="subtle"
                      size="small"
                      iconOnly
                      className="mr-1 size-8 shrink-0 self-center text-[var(--faint)] hover:bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] hover:text-[var(--danger-text)] max-[860px]:size-11"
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
                      <Trash2 width={14} height={14} />
                    </Btn>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex min-h-[calc(var(--sp-unit)*70)] flex-col items-center justify-center rounded-[var(--r-lg)] border border-dashed border-[var(--border)] bg-[var(--bg-3)] px-5 py-8 text-center text-[var(--muted)]">
              <span className="mb-3 grid size-12 place-items-center rounded-[var(--r-lg)] border border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]">
                <FilePlus width={22} height={22} />
              </span>
              <b className="text-[length:var(--fs-xl)] font-semibold text-[var(--text)] [font-family:var(--display)]">No designs yet</b>
              <p className="m-0 mt-1 max-w-[36ch] text-xs leading-[var(--lh-relaxed)] text-[var(--muted)]">
                Start one above, or open a saved project. Designs you work on show up here.
              </p>
            </div>
          )}

          <p className="mt-auto border-t border-dashed border-[var(--border)] pt-3.5 text-[length:var(--fs-xs)] leading-[var(--lh-relaxed)] text-[var(--faint)] max-[560px]:mt-3">
            {folder
              ? "Every design saved in your folder on this server is listed here, newest first. Open design opens a file from the folder or this computer."
              : "Recent designs are kept in memory for this session only. Save a design to open it again after the app is closed."}
          </p>
        </section>
      </main>
    </div>
  );
}
