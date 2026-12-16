// The start screen: what opens first, like a word processor's start screen.
// A design can be started, opened from a file or picked from the recent list;
// the designs open in tabs are listed too, so the screen is also the way back
// to one of them. Recents are snapshots on this device (store.ts), one list per
// account, so a closed design is still here after a relaunch.

import { ArrowLeft, FileArrowDown as Import, FilePlus, FolderOpen, Sliders as Settings2, TrashBin as Trash2 } from "@gravity-ui/icons";
import { Alert, Button, Card, Chip, EmptyState, Separator, Spinner } from "@heroui/react";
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

const startAction =
  "flex h-auto min-h-0 w-full items-center justify-start gap-3 whitespace-normal rounded-2xl p-3.5 text-left max-[1000px]:h-full max-[1000px]:flex-col max-[1000px]:items-start max-[1000px]:gap-2.5 max-[560px]:flex-row max-[560px]:items-center max-[560px]:gap-3";
const startActionIcon =
  "grid size-10 shrink-0 place-items-center rounded-lg border border-border bg-default text-foreground max-[560px]:size-9";
const startTileButton =
  "group grid h-auto min-h-0 w-full flex-1 grid-cols-[3rem_minmax(0,1fr)_auto] items-center justify-start gap-2.5 whitespace-normal rounded-lg p-3 text-left font-normal max-[560px]:grid-cols-[2.75rem_minmax(0,1fr)_auto] max-[560px]:gap-2 max-[560px]:p-2.5";
const startThumbClass =
  "relative size-12 shrink-0 overflow-hidden rounded-md border border-border bg-surface-secondary max-[560px]:size-10";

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
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-background">
      <header
        className="flex min-h-14 flex-none items-center gap-1.5 border-b border-border bg-surface-secondary px-4 text-foreground select-none max-[560px]:px-3"
        data-tauri-drag-region
      >
        <BrandMark className="size-7 shrink-0 text-foreground max-[560px]:size-6" />
        <span className="pl-1.5 font-sans text-2xl font-bold tracking-wide text-foreground max-[560px]:text-xl" data-tauri-drag-region>
          Yes
        </span>
        <Separator orientation="vertical" className="mx-2 h-5 max-[720px]:hidden" />
        <span className="text-xs font-medium text-muted max-[720px]:hidden" data-tauri-drag-region>
          Embroidery studio
        </span>
        <span className="min-w-6 flex-1 self-stretch" data-tauri-drag-region />
        {canReturn && (
          <Button
            variant="secondary"
            size="sm"
            onPress={() => useStore.getState().set({ home: false })}
            data-tip="Back to the design that is open"
            aria-label="Back to design"
          >
            <ArrowLeft width={15} height={15} />
            <span className="max-[720px]:hidden">Back to design</span>
          </Button>
        )}
        <ThemeButton />
        <Button
          variant="ghost"
          size="sm"
          isIconOnly
          aria-label="Settings"
          data-tip="Settings"
          onPress={() => useStore.getState().openSettings()}
        >
          <Settings2 width={16} height={16} />
        </Button>
        <WindowControls />
      </header>

      <main className="mx-auto grid min-h-0 w-full max-w-[85rem] flex-1 grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)] items-stretch gap-8 overflow-auto p-8 [scrollbar-width:thin] max-[1120px]:gap-6 max-[1120px]:p-6 max-[1000px]:flex max-[1000px]:max-w-4xl max-[1000px]:flex-col max-[1000px]:items-stretch max-[1000px]:gap-5 max-[1000px]:p-5 max-[860px]:p-4 max-[560px]:gap-4 max-[560px]:p-3">
        <Card className="relative flex min-h-96 min-w-0 justify-center overflow-hidden p-10 pb-8 shadow-overlay isolate max-[1120px]:p-8 max-[1000px]:min-h-max max-[860px]:p-6 max-[560px]:p-5" aria-labelledby="start-title">
          <div
            className="pointer-events-none absolute top-1/2 right-4 z-0 hidden h-64 w-80 -translate-y-1/2 text-foreground opacity-65 max-[1000px]:block max-[560px]:right-2 max-[560px]:h-48 max-[560px]:w-60 max-[560px]:opacity-20 [&_svg]:block [&_svg]:size-full"
            aria-hidden="true"
          >
            <svg viewBox="0 0 520 420" fill="none">
              <defs>
                <linearGradient id="start-thread" x1="40" y1="344" x2="482" y2="86" gradientUnits="userSpaceOnUse">
                  <stop stopColor="var(--success)" />
                  <stop offset="0.52" stopColor="var(--warning)" />
                  <stop offset="1" stopColor="var(--accent)" />
                </linearGradient>
              </defs>
              <rect x="262" y="66" width="228" height="228" stroke="currentColor" strokeOpacity="0.2" strokeWidth="2" />
              <rect x="292" y="96" width="168" height="168" stroke="currentColor" strokeOpacity="0.3" strokeWidth="2" />
              <path d="M292 180h168M376 96v168" stroke="currentColor" strokeOpacity="0.16" strokeWidth="2" />
              <g stroke="var(--warning)" strokeWidth="3">
                <path d="m306 110 20 20m0-20-20 20M408 110l20 20m0-20-20 20M306 220l20 20m0-20-20 20" />
              </g>
              <g stroke="var(--success)" strokeWidth="3">
                <path d="M418 230l20 20m0-20-20 20M326 150h20M336 140v20" />
              </g>
              <path d="M40 344h76v-64h74v-72h82v-74h94v-62h90" stroke="url(#start-thread)" strokeWidth="6" />
              <path d="M40 344h76v-64h74v-72h82v-74h94v-62h90" stroke="currentColor" strokeOpacity="0.5" strokeWidth="2" strokeDasharray="8 8" />
              <rect x="36" y="340" width="8" height="8" fill="var(--success)" />
              <rect x="452" y="68" width="8" height="8" fill="var(--warning)" />
              <path d="m434 96 58-58" stroke="currentColor" strokeWidth="3" strokeOpacity="0.9" />
              <rect x="488" y="34" width="10" height="10" transform="rotate(45 493 39)" fill="var(--warning)" />
            </svg>
          </div>
          <div className="relative z-[3] w-[min(100%,400px)] max-[1000px]:w-[min(100%,440px)]">
            <h1
              className="m-0 font-sans text-4xl font-bold leading-tight tracking-tight text-foreground max-[860px]:text-3xl max-[560px]:text-2xl max-[380px]:text-xl"
              id="start-title"
            >
              Make something
              <br />
              you can hold.
            </h1>
            <p className="mt-4 mb-6 max-w-[36ch] text-base leading-relaxed text-muted max-[560px]:mt-3 max-[560px]:mb-4">
              Draw it, trace a picture, or open a project. Yes turns it into stitches for your machine.
            </p>

            <div className="flex flex-col gap-2.5 max-[1000px]:grid max-[1000px]:grid-cols-3 max-[560px]:grid-cols-1 max-[560px]:gap-2">
              <Button variant="primary" className={startAction} onPress={() => newDocument()}>
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent-foreground/15 text-accent-foreground max-[560px]:size-9">
                  <FilePlus width={20} height={20} />
                </span>
                <span className="flex min-w-0 flex-col gap-0.5">
                  <b className="text-lg font-semibold tracking-wide max-[560px]:text-base">New design</b>
                  <small className="text-xs opacity-90">A blank hoop, ready to draw</small>
                </span>
              </Button>
              <Button variant="secondary" className={startAction} onPress={() => void openDocument(true)}>
                <span className={startActionIcon}>
                  <FolderOpen width={20} height={20} />
                </span>
                <span className="flex min-w-0 flex-col gap-0.5">
                  <b className="text-lg font-semibold tracking-wide max-[560px]:text-base">Open design</b>
                  <small className="text-xs text-muted">A .yes project or an embroidery file</small>
                </span>
              </Button>
              <Button variant="secondary" className={startAction} onPress={() => void importFile(true)}>
                <span className={startActionIcon}>
                  <Import width={20} height={20} />
                </span>
                <span className="flex min-w-0 flex-col gap-0.5">
                  <b className="text-lg font-semibold tracking-wide max-[560px]:text-base">Import artwork</b>
                  <small className="text-xs text-muted">SVG, PNG, JPG and more</small>
                </span>
              </Button>
            </div>
          </div>
        </Card>

        <Card className="flex min-w-0 flex-col p-6 shadow-overlay max-[1000px]:flex-none max-[1000px]:p-5 max-[860px]:p-4 max-[560px]:p-3" aria-labelledby="start-recent-title">
          <div className="mb-4 flex items-baseline justify-between gap-3 max-[1000px]:items-center max-[560px]:flex-col max-[560px]:items-start max-[560px]:gap-1.5">
            <h2 className="m-0 font-sans text-2xl font-bold tracking-tight text-foreground" id="start-recent-title">
              {folder ? "Designs" : "Recent"}
            </h2>
            <Chip size="sm" variant="secondary" className="font-mono whitespace-nowrap">
              {folder ? (files ? plural(files.length, "design") : "Reading…") : rows.length ? `${plural(rows.length, "recent design")}` : "Nothing yet"}
            </Chip>
          </div>

          {folder ? (
            loadError ? (
              <Alert status="danger">
                <Alert.Indicator />
                <Alert.Content>
                  <Alert.Title>Could not read the designs</Alert.Title>
                  <Alert.Description>{loadError}</Alert.Description>
                </Alert.Content>
              </Alert>
            ) : !files ? (
              <EmptyState className="flex min-h-64 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-border p-8 text-center">
                <Spinner />
                <p className="mt-2 font-sans text-xl font-semibold text-foreground">Reading your designs…</p>
                <p className="text-xs text-muted">Listing the design files in your folder on this server.</p>
              </EmptyState>
            ) : files.length ? (
              <>
                <ul className="m-0 mb-4 grid list-none grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-2.5 p-0 max-[720px]:grid-cols-1 max-[560px]:mb-3">
                  {pageFiles.map((f) => (
                    <li
                      className="group flex min-w-0 items-stretch overflow-hidden rounded-lg border border-border bg-surface shadow-surface transition-colors hover:border-accent"
                      key={f.path}
                    >
                      <Button
                        variant="ghost"
                        className={startTileButton}
                        onPress={() => void openEntry(f)}
                        isDisabled={opening !== null}
                        data-tip={`${stem(f.name)}\n${f.path}\nIn your folder on this server`}
                        aria-label={`Open ${stem(f.name)}, ${f.path}, modified ${when(f.modified)}`}
                      >
                        <span
                          className="relative grid size-12 shrink-0 place-items-center overflow-hidden rounded-md border border-border bg-accent-soft font-mono text-xs font-semibold text-accent-soft-foreground max-[560px]:size-10"
                          aria-hidden="true"
                        >
                          {f.name.split(".").pop()?.toUpperCase() ?? ""}
                        </span>
                        <span className="flex min-w-0 flex-col gap-1">
                          <span className="truncate font-sans text-base font-semibold text-foreground">{stem(f.name)}</span>
                          <span className="text-xs text-muted">
                            {f.path.includes("/") ? `${f.path.split("/").slice(0, -1).join("/")} · ` : ""}
                            {entrySize(f.size)}
                          </span>
                          <span className="text-xs text-muted">{opening === f.path ? "Opening…" : when(f.modified)}</span>
                          <span className="text-xs text-muted">{f.name}</span>
                        </span>
                        <Chip size="sm" variant="soft" color="accent" className="self-center">
                          Open
                        </Chip>
                      </Button>
                    </li>
                  ))}
                </ul>
                {totalPages > 1 && (
                  <nav className="mt-2 flex items-center justify-center gap-3" aria-label="Design pages">
                    <Button variant="ghost" size="sm" isDisabled={currentPage <= 1} onPress={() => setPage(currentPage - 1)}>
                      Previous
                    </Button>
                    <span className="font-mono text-xs whitespace-nowrap text-muted">
                      Page {currentPage} of {totalPages}
                    </span>
                    <Button variant="ghost" size="sm" isDisabled={currentPage >= totalPages} onPress={() => setPage(currentPage + 1)}>
                      Next
                    </Button>
                  </nav>
                )}
              </>
            ) : (
              <EmptyState className="flex min-h-64 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-border p-8 text-center">
                <span className="mb-3 grid size-12 place-items-center rounded-lg bg-accent text-accent-foreground">
                  <FilePlus width={22} height={22} />
                </span>
                <p className="font-sans text-xl font-semibold text-foreground">No designs yet</p>
                <p className="max-w-[36ch] text-xs leading-relaxed text-muted">
                  Start one above and save it, or open a file. Designs saved in your folder on this server show up here.
                </p>
              </EmptyState>
            )
          ) : rows.length ? (
            <ul className="m-0 mb-4 grid list-none grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-2.5 p-0 max-[720px]:grid-cols-1 max-[560px]:mb-3">
              {rows.map((row) => (
                <li
                  className="group flex min-w-0 items-stretch overflow-hidden rounded-lg border border-border bg-surface shadow-surface transition-colors hover:border-accent"
                  key={row.key}
                >
                  <Button
                    variant="ghost"
                    className={startTileButton}
                    onPress={() => openRow(row)}
                    data-tip={[row.name || "Untitled", row.filePath ?? "Not saved to a file", `${row.fabric} · ${plural(row.doc.threads.length, "colour")}`].join(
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
                      <span className="truncate font-sans text-base font-semibold text-foreground">{row.name || "Untitled"}</span>
                      <span className="text-xs text-muted">
                        {row.box ? `${mm(row.box.w)} × ${mm(row.box.h)} mm` : "Empty design"} · {plural(row.doc.objects.length, "object")} ·{" "}
                        {plural(row.doc.threads.length, "colour")}
                      </span>
                      <span className="flex flex-wrap items-center gap-1 gap-y-0.5 text-xs text-muted">
                        {row.fabric} ·{" "}
                        {row.tabId ? (
                          <>
                            <span className="size-1.5 shrink-0 rounded-full bg-success" aria-hidden="true" /> Open now
                          </>
                        ) : (
                          recentWhen(row.savedAt)
                        )}
                        {row.dirty && <span className="text-warning"> · Unsaved changes</span>}
                      </span>
                      {row.filePath && <span className="text-xs text-muted">{fileName(row.filePath)}</span>}
                    </span>
                    <Chip size="sm" variant="soft" color="accent" className="self-center">
                      {row.tabId ? "Show" : "Open"}
                    </Chip>
                  </Button>
                  {!row.tabId && row.recentId && (
                    <Button
                      variant="ghost"
                      size="sm"
                      isIconOnly
                      className="mr-1 shrink-0 self-center text-muted hover:text-danger"
                      onPress={() => removeRow(row)}
                      data-tip={
                        !row.filePath
                          ? "Remove from recent designs — this is the only copy"
                          : row.dirty
                            ? "Remove from recent designs — it has unsaved changes"
                            : "Remove from recent designs — the file itself stays"
                      }
                      aria-label={`Remove ${row.name || "Untitled"} from recent designs`}
                    >
                      <Trash2 width={14} height={14} />
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState className="min-h-64 rounded-lg border border-dashed border-border p-8 text-center">
              <span className="mb-3 grid size-12 place-items-center rounded-lg bg-accent text-accent-foreground">
                <FilePlus width={22} height={22} />
              </span>
              <p className="font-sans text-xl font-semibold text-foreground">No designs yet</p>
              <p className="max-w-[36ch] text-xs leading-relaxed text-muted">
                Start one above, or open a saved project. Designs you work on show up here.
              </p>
            </EmptyState>
          )}

          <p className="mt-auto border-t border-dashed border-border pt-3.5 text-xs leading-relaxed text-muted max-[560px]:mt-3">
            {folder
              ? "Every design saved in your folder on this server is listed here, newest first. Open design opens a file from the folder or this computer."
              : "Recent designs are kept in memory for this session only. Save a design to open it again after the app is closed."}
          </p>
        </Card>
      </main>
    </div>
  );
}
