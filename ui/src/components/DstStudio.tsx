// DST studio: a Wilcom-inspired toolbox over the exact machine records. Every
// tool edits the file's records or the colour-block sequence, never a hidden
// object model, so what the preview shows is what the DST will contain.

import { ArrowDown, ArrowRightArrowLeft as ArrowLeftRight, ArrowUp, ArrowsExpand as Move, ArrowsExpandHorizontal as FlipHorizontal2, Bookmark, ChartColumn as BarChart3, Copy, Eye, Filmstrip as Film, Hand, Layers, LayoutCells as Grid2x2, Magnet, Magnifier as Search, MagnifierPlus as ZoomIn, ScalesBalanced as Ruler, Sliders as SlidersHorizontal, Sparkles, SquareDashed, TrashBin as Trash2 } from "@gravity-ui/icons";
import type { IconType } from "../icons/iconTypes";
import { useEffect, useMemo, useRef, useState } from "react";
import type { DstPattern, DstStitch } from "../types";
import { fitPoints } from "../lib/view";
import { cssToken } from "../lib/cssToken";
import {
  DST_MAX_MOVE,
  addBastingBox,
  alignRange,
  arrayRange,
  blockRanges,
  blocksOf,
  bounds,
  clampRange,
  cleanJumps,
  deleteBlock,
  duplicateBlock,
  editEnd,
  flagName,
  isEnd,
  mergeBlock,
  moveBlock,
  recordKind,
  respaceRange,
  reverseRange,
  searchRecords,
  snapRange,
  stitchHistogram,
  transformRange,
  type DstRangeAnchor,
  type DstRecordKind,
} from "../lib/dstTools";
import { Btn, Num, Seg, SelectBox, TextInput, Toggle } from "./ui";

export interface DstBookmark {
  index: number;
  name: string;
}

interface StudioProps {
  pattern: DstPattern;
  selected: number;
  range: [number, number];
  block: number;
  bookmarks: DstBookmark[];
  active: string;
  onActive: (id: string) => void;
  onSelect: (index: number) => void;
  onRange: (range: [number, number]) => void;
  onBlock: (index: number) => void;
  onBookmarks: (next: DstBookmark[]) => void;
  onEdit: (next: DstPattern, label: string, select?: number, nextRange?: [number, number]) => void;
}

interface StudioTool {
  id: string;
  label: string;
  group: string;
  blurb: string;
  detail: string;
  icon: IconType;
}

const TOOL_GROUPS: { title: string; tools: StudioTool[] }[] = [
  {
    title: "Navigate",
    tools: [
      {
        id: "find",
        label: "Find a record",
        group: "Navigate",
        blurb: "Number, kind or position",
        detail: "Jump straight to a record by its number, its command kind, or an X/Y position in millimetres.",
        icon: Search,
      },
      {
        id: "filter",
        label: "Kind filter",
        group: "Navigate",
        blurb: "Only jumps, trims, stops…",
        detail: "Filter the record list by command and step through every match without losing your place.",
        icon: SlidersHorizontal,
      },
      {
        id: "bookmarks",
        label: "Bookmarks",
        group: "Navigate",
        blurb: "Pin the places to check",
        detail: "Pin named records while you work, then jump back to them without remembering the record number.",
        icon: Bookmark,
      },
      {
        id: "blocks",
        label: "Colour filmstrip",
        group: "Navigate",
        blurb: "Browse the sewing sequence",
        detail: "Every colour block as a card: click one to select its records and see its colour, size and stitch count.",
        icon: Film,
      },
    ],
  },
  {
    title: "View",
    tools: [
      {
        id: "zoom",
        label: "Zoom and pan",
        group: "View",
        blurb: "Inspect a single stitch",
        detail: "Zoom with the wheel or the buttons and drag to pan. Fit returns to the whole design; 1:1 shows true millimetres.",
        icon: ZoomIn,
      },
      {
        id: "display",
        label: "Display modes",
        group: "View",
        blurb: "TrueView, wireframe, points",
        detail: "Change how the stitch map is drawn and choose whether jumps, commands and the grid stay visible.",
        icon: Eye,
      },
      {
        id: "measure",
        label: "Measure",
        group: "View",
        blurb: "Distance and angle",
        detail: "Click two points on the stitch map to read the horizontal and vertical distance, the length and the angle.",
        icon: Ruler,
      },
      {
        id: "lengths",
        label: "Stitch lengths",
        group: "View",
        blurb: "Histogram and outliers",
        detail: "A histogram of penetration lengths finds long stitches and thread nests; click a bar to select the first record in it.",
        icon: BarChart3,
      },
    ],
  },
  {
    title: "Edit records",
    tools: [
      {
        id: "transform",
        label: "Transform range",
        group: "Edit records",
        blurb: "Move, turn, scale, mirror",
        detail: "Move or transform only the selected range or colour block, leaving every other record exactly where it was.",
        icon: Move,
      },
      {
        id: "repeat",
        label: "Repeat and array",
        group: "Edit records",
        blurb: "Rows and columns of a range",
        detail: "Repeat the selected range in a grid with a gap between copies, each starting with its own trim and jump.",
        icon: Grid2x2,
      },
      {
        id: "reverse",
        label: "Reverse range",
        group: "Edit records",
        blurb: "Sew the other way",
        detail: "Reverse each run of penetrations in the range, changing the sewing direction without moving the path.",
        icon: ArrowLeftRight,
      },
      {
        id: "respace",
        label: "Re-space stitches",
        group: "Edit records",
        blurb: "Even density along a run",
        detail: "Re-sample each run of penetrations in the range at one stitch length, evening out dense and open sections.",
        icon: Sparkles,
      },
      {
        id: "align",
        label: "Align range",
        group: "Edit records",
        blurb: "Snap to the design's box",
        detail: "Align the range's box to the design's left, centre, right, top, middle or bottom, or to a corner.",
        icon: Layers,
      },
      {
        id: "snap",
        label: "Snap to grid",
        group: "Edit records",
        blurb: "Round to 0.1, 0.5 or 1 mm",
        detail: "Round every moving record in the range to a millimetre grid, useful after hand-placed points.",
        icon: Magnet,
      },
    ],
  },
  {
    title: "Sequence",
    tools: [
      {
        id: "move-block",
        label: "Reorder blocks",
        group: "Sequence",
        blurb: "Move a colour earlier or later",
        detail: "Change the sewing order of a colour block. The block keeps its colour and the colour changes are rebuilt around it.",
        icon: Film,
      },
      {
        id: "merge-block",
        label: "Merge blocks",
        group: "Sequence",
        blurb: "Sew two colours as one",
        detail: "Merge a colour block into the one before it. The merged stitches take the previous block's colour.",
        icon: Layers,
      },
      {
        id: "duplicate-block",
        label: "Duplicate block",
        group: "Sequence",
        blurb: "Sew the block twice",
        detail: "Copy a whole colour block directly after itself, with the same colour and a fresh colour change.",
        icon: Copy,
      },
      {
        id: "delete-block",
        label: "Delete block",
        group: "Sequence",
        blurb: "Remove a colour and its stitches",
        detail: "Remove every record in one colour block and its colour. The last remaining block is protected.",
        icon: Trash2,
      },
    ],
  },
  {
    title: "Finish",
    tools: [
      {
        id: "baste",
        label: "Basting box",
        group: "Finish",
        blurb: "Hold the fabric and backing",
        detail: "Sew a basting rectangle around the design at a chosen margin and stitch length, before the end record.",
        icon: SquareDashed,
      },
      {
        id: "jumps",
        label: "Jump cleanup",
        group: "Finish",
        blurb: "Split long, drop duplicates",
        detail: "Split jumps longer than the machine's limit into legal steps and remove zero-length or very short redundant jumps.",
        icon: Sparkles,
      },
    ],
  },
];

const ALL_TOOLS = TOOL_GROUPS.flatMap((g) => g.tools);

const KINDS: { id: DstRecordKind | "all"; label: string }[] = [
  { id: "all", label: "All" },
  { id: "stitch", label: "Stitches" },
  { id: "jump", label: "Jumps" },
  { id: "trim", label: "Trims" },
  { id: "colour", label: "Colours" },
  { id: "stop", label: "Stops" },
  { id: "end", label: "End" },
];

const fmt = (n: number, d = 1) => (Number.isFinite(n) ? n.toFixed(d) : "—");
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

/** The range a range/block tool edits. */
function scopeRange(pattern: DstPattern, scope: "range" | "block", range: [number, number], block: number): { from: number; to: number } {
  if (scope === "block") {
    const r = blockRanges(pattern)[block];
    if (r) return { from: r.from, to: r.to };
  }
  return clampRange(pattern, range[0], range[1]);
}

function BlockPicker({ pattern, block, onBlock }: { pattern: DstPattern; block: number; onBlock: (i: number) => void }) {
  const blocks = blocksOf(pattern);
  return (
    <SelectBox value={String(Math.min(block, Math.max(0, blocks.length - 1)))} onChange={(e) => onBlock(Number(e.target.value))} aria-label="Colour block">
      {blocks.map((b) => (
        <option key={b.index} value={b.index}>
          {b.index + 1}. {b.thread.name || `Colour ${b.index + 1}`} · {b.stitches.toLocaleString()} stitches
        </option>
      ))}
    </SelectBox>
  );
}

function Statline({ items }: { items: [string, string][] }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(104px,1fr))] gap-2 rounded-[var(--r-sm)] border border-[var(--border)] bg-[var(--bg)] p-2">
      {items.map(([label, value]) => (
        <div key={label}>
          <b className="block text-[length:var(--fs-lg)] tabular-nums">{value}</b>
          <span className="text-[length:var(--fs-xs)] text-[var(--muted)]">{label}</span>
        </div>
      ))}
    </div>
  );
}

function ScopeRow({ scope, setScope, span }: { scope: "range" | "block"; setScope: (v: "range" | "block") => void; span: { from: number; to: number } }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Seg
        value={scope}
        onChange={(v) => setScope(v as "range" | "block")}
        label="Apply to the selected range or colour block"
        options={[
          ["range", "Selected range"],
          ["block", "Colour block"],
        ]}
      />
      <span className="px-0.5 py-2.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">
        Records {span.from}–{Math.max(span.from, span.to - 1)} · {Math.max(0, span.to - span.from)} records
      </span>
    </div>
  );
}

export function DstStudio(props: StudioProps) {
  const tool = ALL_TOOLS.find((t) => t.id === props.active) ?? ALL_TOOLS[0];
  const Icon = tool.icon;
  const index = ALL_TOOLS.indexOf(tool) + 1;
  const [railGroup, setRailGroup] = useState(tool.group);
  useEffect(() => setRailGroup(tool.group), [tool.group]);
  const railTools = (TOOL_GROUPS.find((g) => g.title === railGroup) ?? TOOL_GROUPS[0]).tools;
  return (
    <div className="grid grid-cols-[236px_minmax(0,1fr)] items-start gap-3 max-[980px]:grid-cols-1">
      <nav className="sticky top-0 max-h-[68vh] overflow-auto rounded-[var(--r-md)] border border-[var(--border)] bg-[var(--bg)] p-2 max-[980px]:hidden" aria-label="Studio tools">
        <div className="mb-2 flex flex-wrap gap-1 border-b border-[var(--border)] pb-2" role="group" aria-label="Studio tool groups">
          {TOOL_GROUPS.map((group) => (
            <Btn
              key={group.title}
              variant={railGroup === group.title ? "primary" : "secondary"}
              size="small"
              className="justify-between gap-1 rounded-[var(--r-sm)] px-1.5 py-1 text-[length:var(--fs-2xs)]"
              aria-pressed={railGroup === group.title}
              onClick={() => {
                setRailGroup(group.title);
                if (!group.tools.some((t) => t.id === tool.id)) props.onActive(group.tools[0].id);
              }}
            >
              {group.title}
              <span className="tabular-nums">{group.tools.length}</span>
            </Btn>
          ))}
        </div>
        <p className="mx-2 mt-1 text-[length:var(--fs-2xs)] text-[var(--muted)]">
          {ALL_TOOLS.length} tools in {TOOL_GROUPS.length} groups
        </p>
        <div className="flex flex-col gap-0.5">
          {railTools.map((t) => {
            const ItemIcon = t.icon;
            return (
              <Btn
                key={t.id}
                variant={t.id === tool.id ? "primary" : "transparent"}
                className="h-auto w-full items-start gap-1.5 rounded-[var(--r-sm)] border border-transparent px-1.5 py-1 text-left text-[length:var(--fs-sm)] font-normal text-[var(--text)] hover:bg-[var(--bg-2)]"
                onClick={() => props.onActive(t.id)}
                aria-current={t.id === tool.id ? "true" : undefined}
                title={t.detail}
              >
                <span className="flex w-full items-start gap-2">
                  <ItemIcon width={15} height={15} className="mt-0.5 shrink-0 text-[var(--muted)]" />
                  <span className="flex min-w-0 flex-col items-start gap-0.5">
                    <b className="block text-[length:var(--fs-sm)] leading-[var(--lh-snug)] font-medium">{t.label}</b>
                    <small className="mt-0.5 block text-left text-[length:var(--fs-2xs)] leading-[var(--lh-snug)] font-normal text-[var(--muted)]">{t.blurb}</small>
                  </span>
                </span>
              </Btn>
            );
          })}
        </div>
      </nav>
      <section className="min-w-0 rounded-[var(--r-md)] border border-[var(--border)] bg-[var(--bg-3)] p-3 max-[760px]:p-2.5">
        <div className="mb-2.5 hidden flex-wrap items-center gap-2 border-b border-[var(--border)] pb-2 max-[980px]:flex">
          <span className="text-[length:var(--fs-xs)] font-semibold tracking-[var(--track-caps-wide)] text-[var(--muted)] uppercase">Tool</span>
          <SelectBox value={tool.id} onChange={(e) => props.onActive(e.target.value)} aria-label="Studio tool">
            {TOOL_GROUPS.map((group) => (
              <optgroup key={group.title} label={group.title}>
                {group.tools.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </SelectBox>
          <span className="px-0.5 py-2.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">
            {tool.group} · {tool.blurb}
          </span>
        </div>
        <header className="mb-3 flex items-start justify-between gap-3 border-b border-[var(--border)] pb-2.5">
          <div>
            <span className="text-[length:var(--fs-xs)] font-semibold tracking-[var(--track-caps-wide)] text-[var(--accent-text)] uppercase">
              Wilcom-inspired · tool {index} of {ALL_TOOLS.length}
            </span>
            <h2 className="mx-0 mt-0.5 mb-1 text-[length:var(--fs-xl)] font-semibold">{tool.label}</h2>
            <p className="m-0 max-w-[70ch] text-[length:var(--fs-sm)] leading-[var(--lh-loose)] text-[var(--muted)]">{tool.detail}</p>
          </div>
          <Icon width={30} height={30} strokeWidth={1.4} className="shrink-0 text-[var(--accent)] opacity-70" />
        </header>
        <ToolBody id={tool.id} {...props} />
      </section>
    </div>
  );
}

function ToolBody({ id, ...p }: StudioProps & { id: string }) {
  switch (id) {
    case "find":
      return <FindTool {...p} />;
    case "filter":
      return <FilterTool {...p} />;
    case "bookmarks":
      return <BookmarksTool {...p} />;
    case "blocks":
      return <BlocksTool {...p} />;
    case "zoom":
      return <ZoomTool {...p} />;
    case "display":
      return <DisplayTool {...p} />;
    case "measure":
      return <MeasureTool {...p} />;
    case "lengths":
      return <LengthsTool {...p} />;
    case "transform":
      return <TransformTool {...p} />;
    case "repeat":
      return <RepeatTool {...p} />;
    case "reverse":
      return <ReverseTool {...p} />;
    case "respace":
      return <RespaceTool {...p} />;
    case "align":
      return <AlignTool {...p} />;
    case "snap":
      return <SnapTool {...p} />;
    case "move-block":
      return <MoveBlockTool {...p} />;
    case "merge-block":
      return <MergeBlockTool {...p} />;
    case "duplicate-block":
      return <DuplicateBlockTool {...p} />;
    case "delete-block":
      return <DeleteBlockTool {...p} />;
    case "baste":
      return <BasteTool {...p} />;
    case "jumps":
      return <JumpsTool {...p} />;
    default:
      return null;
  }
}

// ---------------------------------------------------------------------------
// Navigate

function FindTool({ pattern, selected, onSelect }: StudioProps) {
  const [query, setQuery] = useState("");
  const matches = useMemo(() => searchRecords(pattern, query, selected, Math.max(60, pattern.stitches.length)), [pattern, query, selected]);
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <TextInput
          value={query}
          placeholder="Record 120, trim, x:12.5 y:3, #40"
          onChange={(_, d) => setQuery(d.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && matches.length) onSelect(matches[0]);
          }}
          aria-label="Record search"
        />
        <Btn variant="primary" disabled={!matches.length} onClick={() => matches.length && onSelect(matches[0])}>
          Jump to first
        </Btn>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {["trim", "jump", "x:0 y:0", "#100"].map((q) => (
          <Btn key={q} variant="transparent" size="small" onClick={() => setQuery(q)}>
            {q}
          </Btn>
        ))}
      </div>
      {query.trim() ? (
        matches.length ? (
          <>
            <p className="px-0.5 py-2.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">
              {matches.length.toLocaleString()} match{matches.length === 1 ? "" : "es"} from record {selected}
              {matches.length > 14 ? " · first 14 shown" : ""}.
            </p>
            <div className="flex max-h-[calc(var(--sp-unit)*72)] flex-col overflow-auto rounded-[var(--r-sm)] border border-[var(--border)]">
              {matches.slice(0, 14).map((i) => {
                const s = pattern.stitches[i];
                return (
                  <Btn key={i} variant="transparent" size="small" className="grid w-full grid-cols-[64px_1fr_auto] items-center justify-start gap-2 rounded-[var(--r-md)] border-0 border-b border-[var(--border)] bg-[var(--bg-3)] px-2 py-1.5 text-left text-[length:var(--fs-sm)] font-normal text-[var(--text)] hover:bg-[var(--accent-soft)]" onClick={() => onSelect(i)}>
                    <b>#{i}</b>
                    <span className="rounded-[var(--r-md)] bg-default px-1.5 py-0.5 text-xs">{flagName(s.flags)}</span>
                    <span>
                      {fmt(s.x)} / {fmt(s.y)} mm
                    </span>
                  </Btn>
                );
              })}
            </div>
          </>
        ) : (
          <p className="px-0.5 py-2.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">No record matches that search. Try a kind, a record number, or x: and y: values.</p>
        )
      ) : (
        <p className="px-0.5 py-2.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">Search by record number, command kind, or coordinates within 0.5 mm. Add tol:2 for a wider position match.</p>
      )}
    </div>
  );
}

function FilterTool({ pattern, selected, onSelect }: StudioProps) {
  const [kind, setKind] = useState<DstRecordKind | "all">("all");
  const counts = useMemo(() => {
    const c: Record<string, number> = { all: pattern.stitches.length };
    for (const k of KINDS) if (k.id !== "all") c[k.id] = 0;
    for (const s of pattern.stitches) c[recordKind(s)] = (c[recordKind(s)] ?? 0) + 1;
    return c;
  }, [pattern]);
  const filtered = useMemo(
    () =>
      pattern.stitches
        .map((s, i) => ({ s, i }))
        .filter(({ s }) => kind === "all" || recordKind(s) === kind)
        .map(({ i }) => i),
    [pattern, kind],
  );
  const next = filtered.find((i) => i > selected) ?? filtered[0];
  const previous = [...filtered].reverse().find((i) => i < selected) ?? filtered[filtered.length - 1];
  const at = filtered.findIndex((i) => i >= selected);
  const start = Math.max(0, Math.min(Math.max(0, filtered.length - 18), at < 0 ? 0 : at - 4));
  const list = filtered.slice(start, start + 18);
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by record kind">
        {KINDS.map((k) => (
          <Btn
            key={k.id}
            variant={kind === k.id ? "primary" : "secondary"}
            size="small"
            className="rounded-[var(--r-full)]"
            aria-pressed={kind === k.id}
            onClick={() => setKind(k.id)}
          >
            {k.label}
            <span className="text-[length:var(--fs-xs)] tabular-nums text-[var(--faint)]">{counts[k.id]?.toLocaleString() ?? 0}</span>
          </Btn>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Btn size="small" disabled={!filtered.length} onClick={() => previous != null && onSelect(previous)}>
          <ArrowUp width={13} height={13} /> Previous
        </Btn>
        <Btn size="small" disabled={!filtered.length} onClick={() => next != null && onSelect(next)}>
          <ArrowDown width={13} height={13} /> Next
        </Btn>
        <span className="px-0.5 py-2.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">
          {filtered.length.toLocaleString()} match{filtered.length === 1 ? "" : "es"}
          {filtered.length ? ` · showing ${start + 1}–${start + list.length}` : ""}
        </span>
      </div>
      {list.length ? (
        <div className="flex max-h-[calc(var(--sp-unit)*72)] flex-col overflow-auto rounded-[var(--r-sm)] border border-[var(--border)]">
          {list.map((i) => {
            const s = pattern.stitches[i];
            return (
              <Btn
                key={i}
                variant={i === selected ? "primary" : "transparent"}
                size="small"
                className="grid w-full grid-cols-[64px_1fr_auto] items-center justify-start gap-2 rounded-[var(--r-md)] border-0 border-b border-[var(--border)] bg-[var(--bg-3)] px-2 py-1.5 text-left text-[length:var(--fs-sm)] font-normal text-[var(--text)] hover:bg-[var(--accent-soft)]"
                onClick={() => onSelect(i)}
              >
                <b>#{i}</b>
                <span className="rounded-[var(--r-md)] bg-default px-1.5 py-0.5 text-xs">{flagName(s.flags)}</span>
                <span>
                  {fmt(s.x)} / {fmt(s.y)} mm
                </span>
              </Btn>
            );
          })}
        </div>
      ) : (
        <p className="px-0.5 py-2.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">No records of this kind.</p>
      )}
    </div>
  );
}

function BookmarksTool({ pattern, selected, bookmarks, onBookmarks, onSelect }: StudioProps) {
  const [name, setName] = useState("");
  const add = () => {
    const next = bookmarks.filter((b) => b.index !== selected);
    next.push({ index: selected, name: name.trim() || `Record ${selected}` });
    next.sort((a, b) => a.index - b.index);
    onBookmarks(next);
    setName("");
  };
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <TextInput value={name} placeholder={`Name for record ${selected}`} onChange={(_, d) => setName(d.value)} aria-label="Bookmark name" />
        <Btn variant="primary" onClick={add}>
          <Bookmark width={14} height={14} /> Pin record {selected}
        </Btn>
      </div>
      <p className="px-0.5 py-2.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">Bookmarks last for this workshop session. They point at record numbers, so a block edit can move what they point to.</p>
      {bookmarks.length ? (
        <div className="flex max-h-[calc(var(--sp-unit)*72)] flex-col overflow-auto rounded-[var(--r-sm)] border border-[var(--border)]">
          {bookmarks.map((b) => {
            const s = pattern.stitches[b.index];
            return (
              <div key={`${b.index}-${b.name}`} className={`flex items-center gap-1 border-b border-[var(--border)] last:border-b-0 ${b.index === selected ? "bg-[var(--accent-soft)]" : ""}`}>
                <Btn
                  variant="transparent"
                  className="h-auto min-w-0 flex-1 flex-col items-start gap-0.5 rounded-[var(--r-md)] border-0 bg-transparent px-2 py-1.5 text-left text-[length:var(--fs-sm)] font-normal text-[var(--text)]"
                  onClick={() => onSelect(b.index)}
                >
                  <b>{b.name}</b>
                  <span className="text-[length:var(--fs-xs)] text-[var(--muted)]">
                    #{b.index}
                    {s ? ` · ${flagName(s.flags)} · ${fmt(s.x)} / ${fmt(s.y)} mm` : " · record no longer exists"}
                  </span>
                </Btn>
                <Btn size="small" variant="subtle" title="Remove this bookmark" onClick={() => onBookmarks(bookmarks.filter((x) => x !== b))}>
                  <Trash2 width={13} height={13} />
                </Btn>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="px-0.5 py-2.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">No bookmarks yet. Pin the record you are checking so you can return to it later.</p>
      )}
    </div>
  );
}

function BlocksTool({ pattern, block, onBlock, onRange, onSelect }: StudioProps) {
  const blocks = blocksOf(pattern);
  const ranges = blockRanges(pattern);
  const current = blocks[block];
  const span = ranges[block];
  const box = span ? bounds({ stitches: pattern.stitches.slice(span.from, span.to) }) : null;
  const choose = (i: number) => {
    const r = ranges[i];
    if (!r) return;
    onBlock(i);
    onRange([r.from, r.to]);
    onSelect(r.from);
  };
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex gap-2 overflow-x-auto pb-1">
        {blocks.map((b) => {
          const r = ranges[b.index];
          return (
            <Btn
              key={b.index}
              variant={b.index === block ? "primary" : "secondary"}
              className="h-auto flex-[0_0_140px] flex-col items-start gap-0.5 rounded-[var(--r-sm)] border border-[var(--border)] bg-[var(--bg)] p-2 text-left font-normal text-[var(--text)] hover:bg-[var(--bg-2)]"
              onClick={() => choose(b.index)}
            >
              <span className="mr-1 inline-block size-3.5 rounded-[var(--r-xs)] border border-[var(--border)] align-[-2px]" style={{ background: b.thread.color || "var(--preview-neutral)"}} />
              <b>{b.index + 1}</b>
              <span className="max-w-full truncate text-[length:var(--fs-xs)] text-[var(--muted)]">{b.thread.name || `Colour ${b.index + 1}`}</span>
              <small className="text-[length:var(--fs-2xs)] text-[var(--faint)]">
                {b.stitches.toLocaleString()} st · {r ? r.to - r.from : 0} rec
              </small>
            </Btn>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Btn size="small" disabled={block <= 0} onClick={() => choose(block - 1)}>
          <ArrowUp width={13} height={13} /> Previous block
        </Btn>
        <Btn size="small" disabled={block >= blocks.length - 1} onClick={() => choose(block + 1)}>
          <ArrowDown width={13} height={13} /> Next block
        </Btn>
        <span className="px-0.5 py-2.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">Clicking a block selects its records and sets the range.</span>
      </div>
      {current && span ? (
        <>
          <Statline
            items={[
              ["Block", `${block + 1} of ${blocks.length}`],
              ["Stitches", current.stitches.toLocaleString()],
              ["Records", String(span.to - span.from)],
              ["Trims", String(current.trims)],
              ["Size", box ? `${fmt(box.w)} × ${fmt(box.h)} mm` : "—"],
              ["Colour", current.thread.name || current.thread.color || "—"],
            ]}
          />
          <p className="px-0.5 py-2.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">
            The block runs from record {span.from} to {Math.max(span.from, span.to - 1)}. Editing it in the Records tab keeps the colour change at its start.
          </p>
        </>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// View

function ZoomTool({ pattern, selected, onSelect }: StudioProps) {
  return (
    <div className="flex flex-col gap-2.5">
      <StudioCanvas pattern={pattern} selected={selected} onSelect={onSelect} height={340} />
      <p className="px-0.5 py-2.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">Wheel zooms around the pointer. Turn on Pan and drag the map; Fit returns to the whole design and 1:1 shows true millimetres.</p>
    </div>
  );
}

function DisplayTool({ pattern, selected, onSelect }: StudioProps) {
  const [mode, setMode] = useState<DstViewMode>("realistic");
  const [jumps, setJumps] = useState(true);
  const [grid, setGrid] = useState(false);
  const [commands, setCommands] = useState(true);
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <Seg
          value={mode}
          onChange={(v) => setMode(v as DstViewMode)}
          label="Stitch map display mode"
          options={[
            ["realistic", "TrueView"],
            ["wireframe", "Wireframe"],
            ["points", "Points"],
          ]}
        />
        <span className="inline-flex items-center gap-1 text-[length:var(--fs-sm)] whitespace-nowrap text-[var(--muted)]">
          Grid <Toggle on={grid} onChange={setGrid} />
        </span>
        <span className="inline-flex items-center gap-1 text-[length:var(--fs-sm)] whitespace-nowrap text-[var(--muted)]">
          Jumps <Toggle on={jumps} onChange={setJumps} />
        </span>
        <span className="inline-flex items-center gap-1 text-[length:var(--fs-sm)] whitespace-nowrap text-[var(--muted)]">
          Commands <Toggle on={commands} onChange={setCommands} />
        </span>
      </div>
      <StudioCanvas
        pattern={pattern}
        selected={selected}
        onSelect={onSelect}
        mode={mode}
        showJumps={jumps}
        showGrid={grid}
        showCommands={commands}
        height={320}
      />
      <div className="flex flex-wrap gap-2 text-[length:var(--fs-xs)] text-[var(--muted)]">
        <span className="inline-flex items-center gap-1">
          <i className="inline-block size-2.5 rounded-[var(--r-full)]" style={{ background: "var(--dst-pen)"}} /> Penetration
        </span>
        <span className="inline-flex items-center gap-1">
          <i className="inline-block size-2.5 rounded-[var(--r-full)]" style={{ background: "var(--dst-jump)"}} /> Jump
        </span>
        <span className="inline-flex items-center gap-1">
          <i className="inline-block size-2.5 rounded-[var(--r-full)]" style={{ background: "var(--dst-trim)"}} /> Trim
        </span>
        <span className="inline-flex items-center gap-1">
          <i className="inline-block size-2.5 rounded-[var(--r-full)]" style={{ background: "var(--dst-change)"}} /> Colour change
        </span>
        <span className="inline-flex items-center gap-1">
          <i className="inline-block size-2.5 rounded-[var(--r-full)]" style={{ background: "var(--dst-stop)"}} /> Stop
        </span>
      </div>
    </div>
  );
}

function MeasureTool({ pattern, selected }: StudioProps) {
  const [a, setA] = useState<DstPoint | null>(null);
  const [b, setB] = useState<DstPoint | null>(null);
  const dx = a && b ? b.x - a.x : 0;
  const dy = a && b ? b.y - a.y : 0;
  const dist = Math.hypot(dx, dy);
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <Btn
          size="small"
          onClick={() => {
            setA(null);
            setB(null);
          }}
          disabled={!a && !b}
        >
          Clear
        </Btn>
        <span className="px-0.5 py-2.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">
          {!a ? "Click the first point on the stitch map." : !b ? "Click the second point." : "Click again to start a new measurement."}
        </span>
      </div>
      <StudioCanvas
        pattern={pattern}
        selected={selected}
        measure={{ a, b }}
        onMeasure={(p) => {
          if (!a || b) {
            setA(p);
            setB(null);
          } else {
            setB(p);
          }
        }}
        height={320}
      />
      <Statline
        items={[
          ["Δ X", `${fmt(dx)} mm`],
          ["Δ Y", `${fmt(dy)} mm`],
          ["Distance", `${fmt(dist)} mm`],
          ["Angle", `${fmt(angle, 1)}°`],
        ]}
      />
    </div>
  );
}

function LengthsTool({ pattern, selected, onSelect }: StudioProps) {
  const h = useMemo(() => stitchHistogram(pattern, 1), [pattern]);
  const max = Math.max(1, ...h.bins.map((b) => b.count));
  const binMax = h.bins.length - 1;
  return (
    <div className="flex flex-col gap-2.5">
      <Statline
        items={[
          ["Stitches", h.count.toLocaleString()],
          ["Mean", `${fmt(h.mean)} mm`],
          ["Median", `${fmt(h.median)} mm`],
          ["Longest", `${fmt(h.longest)} mm`],
        ]}
      />
      {h.count ? (
        <>
          <div className="flex h-[calc(var(--sp-unit)*37.5)] items-end gap-0.5 rounded-[var(--r-sm)] border border-[var(--border)] bg-[var(--bg)] p-2" role="group" aria-label="Stitch length histogram">
            {h.bins.map((b, i) => (
              <Btn
                key={i}
                variant="transparent"
                className="group h-full min-h-0 flex-1 items-end rounded-[var(--r-md)] border-0 bg-transparent p-0 disabled:cursor-default"
                disabled={!b.count}
                onClick={() => b.first >= 0 && onSelect(b.first)}
                title={`${i === binMax ? `${binMax}+` : `${b.from.toFixed(0)}–${b.to.toFixed(0)}`} mm: ${b.count} stitches${b.count ? `; first at record ${b.first}` : ""}`}
                aria-label={`${i === binMax ? `${binMax} millimetres and longer` : `${b.from} to ${b.to} millimetres`}: ${b.count} stitches`}
              >
                <span className="block w-full rounded-t-[var(--r-xs)] bg-[var(--accent)] group-hover:bg-[var(--accent-hover)]" style={{ height: `${Math.max(b.count ? 4 : 0, (b.count / max) * 100)}%`}} />
              </Btn>
            ))}
          </div>
          <div className="flex gap-0.5 px-2" aria-hidden="true">
            {h.bins.map((_, i) => (
              <span key={i} className="flex-1 text-center text-[length:var(--fs-2xs)] text-[var(--faint)]">{i === binMax ? `${binMax}+` : i % 2 === 0 ? i : ""}</span>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Btn size="small" disabled={h.longestAt < 0} onClick={() => onSelect(h.longestAt)}>
              Select the longest stitch
            </Btn>
            <span className="px-0.5 py-2.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">Bars count penetration-to-penetration lengths; a trim, jump or colour change starts a new run.</span>
          </div>
        </>
      ) : (
        <p className="px-0.5 py-2.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">No penetration-to-penetration lengths yet.</p>
      )}
      <p className="px-0.5 py-2.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">Click a bar to select the first record at that length. Record {selected} stays selected until you pick one.</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Edit records

function TransformTool(props: StudioProps) {
  const { pattern, range, block } = props;
  const [scope, setScope] = useState<"range" | "block">("range");
  const [dx, setDx] = useState(0);
  const [dy, setDy] = useState(0);
  const [angle, setAngle] = useState(0);
  const [scale, setScale] = useState(100);
  const span = scopeRange(pattern, scope, range, block);
  const empty = span.to <= span.from;
  const apply = (mirror?: "horizontal" | "vertical") => {
    if (empty) return;
    const next = transformRange(pattern, span.from, span.to, {
      dx: mirror ? 0 : dx,
      dy: mirror ? 0 : dy,
      rotate: mirror ? 0 : angle,
      scale: mirror ? 1 : scale / 100,
      mirror,
    });
    props.onEdit(next, `${mirror ? "Mirrored" : "Transformed"} records ${span.from}–${Math.max(span.from, span.to - 1)}`, span.from);
    if (!mirror) {
      setDx(0);
      setDy(0);
      setAngle(0);
      setScale(100);
    }
  };
  return (
    <div className="flex flex-col gap-2.5">
      <ScopeRow scope={scope} setScope={setScope} span={span} />
      <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-2">
        <label className="flex flex-col gap-0.5 text-[length:var(--fs-sm)] text-[var(--muted)]">
          <span>Move X</span>
          <Num value={dx} unit="mm" step={0.5} live onChange={setDx} />
        </label>
        <label className="flex flex-col gap-0.5 text-[length:var(--fs-sm)] text-[var(--muted)]">
          <span>Move Y</span>
          <Num value={dy} unit="mm" step={0.5} live onChange={setDy} />
        </label>
        <label className="flex flex-col gap-0.5 text-[length:var(--fs-sm)] text-[var(--muted)]">
          <span>Rotate</span>
          <Num value={angle} unit="°" step={5} live onChange={setAngle} />
        </label>
        <label className="flex flex-col gap-0.5 text-[length:var(--fs-sm)] text-[var(--muted)]">
          <span>Scale</span>
          <Num value={scale} unit="%" step={5} min={1} max={1000} digits={0} live onChange={setScale} />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Btn variant="primary" onClick={() => apply()} disabled={empty}>
          <Move width={14} height={14} /> Apply transform
        </Btn>
        <Btn onClick={() => apply("horizontal")} disabled={empty}>
          <FlipHorizontal2 width={14} height={14} /> Mirror horizontal
        </Btn>
        <Btn onClick={() => apply("vertical")} disabled={empty}>
          <FlipHorizontal2 width={14} height={14} style={{ transform: "rotate(90deg)"}} /> Mirror vertical
        </Btn>
      </div>
      <p className="px-0.5 py-2.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">
        The transform turns around the box of records {span.from}–{Math.max(span.from, span.to - 1)} only. Long stitches are reported in QC and split by the DST
        writer where needed.
      </p>
    </div>
  );
}

function RepeatTool(props: StudioProps) {
  const { pattern, range, block } = props;
  const [scope, setScope] = useState<"range" | "block">("range");
  const [cols, setCols] = useState(2);
  const [rows, setRows] = useState(1);
  const [gapX, setGapX] = useState(5);
  const [gapY, setGapY] = useState(5);
  const span = scopeRange(pattern, scope, range, block);
  const total = Math.max(1, Math.trunc(cols)) * Math.max(1, Math.trunc(rows));
  const expected = Math.max(0, total - 1);
  const added = expected * Math.max(0, span.to - span.from);
  const tooMany = added > 120000;
  return (
    <div className="flex flex-col gap-2.5">
      <ScopeRow scope={scope} setScope={setScope} span={span} />
      <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-2">
        <label className="flex flex-col gap-0.5 text-[length:var(--fs-sm)] text-[var(--muted)]">
          <span>Columns</span>
          <Num value={cols} step={1} min={1} max={20} digits={0} live onChange={setCols} />
        </label>
        <label className="flex flex-col gap-0.5 text-[length:var(--fs-sm)] text-[var(--muted)]">
          <span>Rows</span>
          <Num value={rows} step={1} min={1} max={20} digits={0} live onChange={setRows} />
        </label>
        <label className="flex flex-col gap-0.5 text-[length:var(--fs-sm)] text-[var(--muted)]">
          <span>Gap X</span>
          <Num value={gapX} unit="mm" step={1} live onChange={setGapX} />
        </label>
        <label className="flex flex-col gap-0.5 text-[length:var(--fs-sm)] text-[var(--muted)]">
          <span>Gap Y</span>
          <Num value={gapY} unit="mm" step={1} live onChange={setGapY} />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Btn
          variant="primary"
          disabled={span.to <= span.from || expected === 0 || tooMany}
          onClick={() => {
            const r = arrayRange(pattern, span.from, span.to, { cols, rows, gapX, gapY });
            if (!r.copies) return;
            const copyStart = editEnd(pattern);
            props.onEdit(r.pattern, `Repeated the range ${r.copies} time${r.copies === 1 ? "" : "s"}`, copyStart, [copyStart, r.pattern.stitches.length - 1]);
          }}
        >
          <Grid2x2 width={14} height={14} /> Repeat range
        </Btn>
        <span className="px-0.5 py-2.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">
          {expected} cop{expected === 1 ? "y" : "ies"} · {Math.max(1, Math.trunc(cols))} × {Math.max(1, Math.trunc(rows))} grid
        </span>
      </div>
      {tooMany ? <p className="m-0 rounded-[var(--r-md)] bg-[color-mix(in_srgb,var(--warning)_12%,var(--bg-3))] px-2 py-1.5 text-[length:var(--fs-sm)] text-[var(--warning-text)]">That would add {added.toLocaleString()} records. Reduce the range or the grid before repeating.</p> : null}
      <p className="px-0.5 py-2.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">
        Copies are appended after the design's last record, each with a trim and a jump to its start, so the original sewing order stays intact.
      </p>
    </div>
  );
}

function ReverseTool(props: StudioProps) {
  const { pattern, range, block, selected } = props;
  const [scope, setScope] = useState<"range" | "block">("range");
  const [note, setNote] = useState("");
  const span = scopeRange(pattern, scope, range, block);
  return (
    <div className="flex flex-col gap-2.5">
      <ScopeRow scope={scope} setScope={setScope} span={span} />
      <div className="flex flex-wrap items-center gap-2">
        <Btn
          variant="primary"
          disabled={span.to <= span.from}
          onClick={() => {
            const r = reverseRange(pattern, span.from, span.to);
            if (!r.reversed) {
              setNote("No run of two or more stitches to reverse in this range.");
              return;
            }
            setNote(`Reversed ${r.reversed} stitch positions across the runs in the range.`);
            props.onEdit(r.pattern, `Reversed records ${span.from}–${Math.max(span.from, span.to - 1)}`, selected);
          }}
        >
          <ArrowLeftRight width={14} height={14} /> Reverse the range
        </Btn>
        <span className="px-0.5 py-2.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">Each run between commands is sewn the other way.</span>
      </div>
      {note ? <p className="m-0 rounded-[var(--r-xs)] border border-[var(--border)] bg-[var(--accent-soft)] px-2 py-1.5 text-[length:var(--fs-sm)] text-[var(--text)]">{note}</p> : null}
      <p className="px-0.5 py-2.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">
        Commands stay where they are. A run that contains a trim, jump or colour change is split at that command, so the range's commands and thread sequence
        are unchanged.
      </p>
      <p className="px-0.5 py-2.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">Selected record {selected} is kept.</p>
    </div>
  );
}

function RespaceTool(props: StudioProps) {
  const { pattern, range, block, onRange } = props;
  const [scope, setScope] = useState<"range" | "block">("range");
  const [spacing, setSpacing] = useState(2.5);
  const [note, setNote] = useState("");
  const span = scopeRange(pattern, scope, range, block);
  return (
    <div className="flex flex-col gap-2.5">
      <ScopeRow scope={scope} setScope={setScope} span={span} />
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex flex-col gap-0.5 text-[length:var(--fs-sm)] text-[var(--muted)]">
          <span>Stitch length</span>
          <Num value={spacing} unit="mm" step={0.1} min={0.2} max={20} live onChange={setSpacing} />
        </label>
        <Btn
          variant="primary"
          disabled={span.to <= span.from}
          onClick={() => {
            const r = respaceRange(pattern, span.from, span.to, spacing);
            if (!r.changed) {
              setNote("No run of two or more stitches to re-space in this range.");
              return;
            }
            setNote(
              `Re-spaced ${r.changed} run${r.changed === 1 ? "" : "s"}: ${r.before} → ${r.after} stitches. The actual length is the run's length divided evenly.`,
            );
            onRange([span.from, span.to + (r.after - r.before)]);
            props.onEdit(r.pattern, `Re-spaced records ${span.from}–${Math.max(span.from, span.to - 1)} at ${fmt(spacing)} mm`, span.from);
          }}
        >
          <Sparkles width={14} height={14} /> Re-space
        </Btn>
      </div>
      {note ? <p className="m-0 rounded-[var(--r-xs)] border border-[var(--border)] bg-[var(--accent-soft)] px-2 py-1.5 text-[length:var(--fs-sm)] text-[var(--text)]">{note}</p> : null}
      <p className="px-0.5 py-2.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">
        Each penetration run is re-sampled along its existing path at the requested length; the first and last points stay exactly where they were. Commands
        reset a run.
      </p>
    </div>
  );
}

const ALIGN_BUTTONS: { label: string; title: string; x?: DstRangeAnchor; y?: DstRangeAnchor }[] = [
  { label: "↖", title: "Top left", x: "left", y: "top" },
  { label: "↑", title: "Top", y: "top" },
  { label: "↗", title: "Top right", x: "right", y: "top" },
  { label: "←", title: "Left", x: "left" },
  { label: "•", title: "Centre", x: "centre", y: "middle" },
  { label: "→", title: "Right", x: "right" },
  { label: "↙", title: "Bottom left", x: "left", y: "bottom" },
  { label: "↓", title: "Bottom", y: "bottom" },
  { label: "↘", title: "Bottom right", x: "right", y: "bottom" },
];

function AlignTool(props: StudioProps) {
  const { pattern, range, block } = props;
  const [scope, setScope] = useState<"range" | "block">("range");
  const [note, setNote] = useState("");
  const span = scopeRange(pattern, scope, range, block);
  const apply = (b: (typeof ALIGN_BUTTONS)[number]) => {
    if (span.to <= span.from) return;
    let next = pattern;
    if (b.x) next = alignRange(next, span.from, span.to, b.x);
    if (b.y) next = alignRange(next, span.from, span.to, b.y);
    setNote(`Aligned the range ${b.title.toLowerCase()} in the design box.`);
    props.onEdit(next, `Aligned records ${span.from}–${Math.max(span.from, span.to - 1)} ${b.title.toLowerCase()}`, span.from);
  };
  return (
    <div className="flex flex-col gap-2.5">
      <ScopeRow scope={scope} setScope={setScope} span={span} />
      <div className="flex items-start gap-3 max-[760px]:flex-col max-[760px]:items-stretch">
        <div className="grid grid-cols-[repeat(3,44px)] grid-rows-[repeat(3,44px)] gap-1" role="group" aria-label="Align the range to the design box">
          {ALIGN_BUTTONS.map((b) => (
            <Btn
              key={b.title}
              variant="secondary"
              size="small"
              className="h-auto px-2 py-1 text-xs font-normal"
              title={b.title}
              aria-label={b.title}
              disabled={span.to <= span.from}
              onClick={() => apply(b)}
            >
              {b.label}
            </Btn>
          ))}
        </div>
        <div>
          <p className="px-0.5 py-2.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">Align the range's own box to the design's box. Corners and the centre move both axes; an edge moves one axis.</p>
          {note ? <p className="m-0 rounded-[var(--r-xs)] border border-[var(--border)] bg-[var(--accent-soft)] px-2 py-1.5 text-[length:var(--fs-sm)] text-[var(--text)]">{note}</p> : null}
        </div>
      </div>
    </div>
  );
}

function SnapTool(props: StudioProps) {
  const { pattern, range, block } = props;
  const [scope, setScope] = useState<"range" | "block">("range");
  const [grid, setGrid] = useState(0.5);
  const [note, setNote] = useState("");
  const span = scopeRange(pattern, scope, range, block);
  return (
    <div className="flex flex-col gap-2.5">
      <ScopeRow scope={scope} setScope={setScope} span={span} />
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex flex-col gap-0.5 text-[length:var(--fs-sm)] text-[var(--muted)]">
          <span>Grid</span>
          <Num value={grid} unit="mm" step={0.1} min={0.01} max={10} live onChange={setGrid} />
        </label>
        <Btn
          variant="primary"
          disabled={span.to <= span.from}
          onClick={() => {
            const r = snapRange(pattern, span.from, span.to, grid);
            setNote(
              r.snapped
                ? `${r.snapped} record${r.snapped === 1 ? "" : "s"} moved onto the ${fmt(grid, 2)} mm grid.`
                : "Every moving record is already on that grid.",
            );
            if (r.snapped) props.onEdit(r.pattern, `Snapped records ${span.from}–${Math.max(span.from, span.to - 1)} to ${fmt(grid, 2)} mm`, span.from);
          }}
        >
          <Magnet width={14} height={14} /> Snap range
        </Btn>
      </div>
      {note ? <p className="m-0 rounded-[var(--r-xs)] border border-[var(--border)] bg-[var(--accent-soft)] px-2 py-1.5 text-[length:var(--fs-sm)] text-[var(--text)]">{note}</p> : null}
      <p className="px-0.5 py-2.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">Only penetrations and jumps are rounded. Command records stay at the needle position the writer gives them.</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sequence

function MoveBlockTool({ pattern, block, onBlock, onRange, onSelect, onEdit }: StudioProps) {
  const blocks = blocksOf(pattern);
  const ranges = blockRanges(pattern);
  const move = (i: number, delta: number) => {
    const target = i + delta;
    if (target < 0 || target >= blocks.length) return;
    const next = moveBlock(pattern, i, delta);
    const r = blockRanges(next)[target];
    onBlock(target);
    if (r) onRange([r.from, r.to]);
    onEdit(next, `Moved block ${i + 1} to position ${target + 1}`, r?.from);
  };
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-col overflow-hidden rounded-[var(--r-sm)] border border-[var(--border)]">
        {blocks.map((b) => (
          <div key={b.index} className={`flex items-center border-b border-[var(--border)] bg-[var(--bg-3)] last:border-b-0 ${b.index === block ? "bg-[var(--accent-soft)]" : ""}`}>
            <Btn
              variant="transparent"
              className="h-auto min-w-0 flex-1 justify-start gap-2 rounded-[var(--r-md)] border-0 bg-transparent px-2 py-1.5 text-left font-normal text-[var(--text)]"
              onClick={() => {
                const r = ranges[b.index];
                onBlock(b.index);
                if (r) {
                  onRange([r.from, r.to]);
                  onSelect(r.from);
                }
              }}
            >
              <span className="w-5 tabular-nums text-[var(--faint)]">{b.index + 1}</span>
              <span className="mr-1 inline-block size-3.5 rounded-[var(--r-xs)] border border-[var(--border)] align-[-2px]" style={{ background: b.thread.color || "var(--preview-neutral)"}} />
              <span>
                <b className="block text-[length:var(--fs-sm)]">{b.thread.name || `Colour ${b.index + 1}`}</b>
                <small className="block text-[length:var(--fs-xs)] text-[var(--muted)]">
                  {b.stitches.toLocaleString()} stitches · records {ranges[b.index]?.from ?? 0}–
                  {Math.max(ranges[b.index]?.from ?? 0, (ranges[b.index]?.to ?? 1) - 1)}
                </small>
              </span>
            </Btn>
            <div className="flex gap-0.5 pr-1">
              <Btn size="small" variant="subtle" disabled={b.index === 0} title="Sew this block earlier" onClick={() => move(b.index, -1)}>
                <ArrowUp width={14} height={14} />
              </Btn>
              <Btn size="small" variant="subtle" disabled={b.index === blocks.length - 1} title="Sew this block later" onClick={() => move(b.index, 1)}>
                <ArrowDown width={14} height={14} />
              </Btn>
            </div>
          </div>
        ))}
      </div>
      <p className="px-0.5 py-2.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">
        Moving a block carries its colour change and colour name with it. A colour change is inserted when a block moves away from the start, so the machine
        still selects the right needle.
      </p>
    </div>
  );
}

function MergeBlockTool(props: StudioProps) {
  const { pattern, block, onBlock, onRange, onEdit } = props;
  const blocks = blocksOf(pattern);
  const current = blocks[block];
  const previous = blocks[block - 1];
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <BlockPicker pattern={pattern} block={block} onBlock={onBlock} />
        <span className="px-0.5 py-2.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">Merge into the block before it.</span>
      </div>
      {previous && current ? (
        <div className="flex items-center gap-2 max-[760px]:flex-col max-[760px]:items-stretch">
          <div className="flex flex-1 items-center gap-1.5 rounded-[var(--r-sm)] border border-[var(--border)] bg-[var(--bg)] p-2">
            <span className="mr-1 inline-block size-3.5 rounded-[var(--r-xs)] border border-[var(--border)] align-[-2px]" style={{ background: previous.thread.color || "var(--preview-neutral)"}} />
            <b className="text-[length:var(--fs-sm)]">{previous.thread.name || `Colour ${block}`}</b>
            <small className="block text-[length:var(--fs-xs)] text-[var(--muted)]">
              Block {block} · {previous.stitches.toLocaleString()} stitches
            </small>
          </div>
          <span className="text-[length:var(--fs-lg)] text-[var(--muted)] max-[760px]:self-center">←</span>
          <div className="flex flex-1 items-center gap-1.5 rounded-[var(--r-sm)] border border-[var(--border)] bg-[var(--bg)] p-2">
            <span className="mr-1 inline-block size-3.5 rounded-[var(--r-xs)] border border-[var(--border)] align-[-2px]" style={{ background: current.thread.color || "var(--preview-neutral)"}} />
            <b className="text-[length:var(--fs-sm)]">{current.thread.name || `Colour ${block + 1}`}</b>
            <small className="block text-[length:var(--fs-xs)] text-[var(--muted)]">
              Block {block + 1} · {current.stitches.toLocaleString()} stitches
            </small>
          </div>
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <Btn
          variant="primary"
          disabled={block <= 0 || !current}
          onClick={() => {
            const next = mergeBlock(pattern, block);
            const target = block - 1;
            const span = blockRanges(next)[target];
            onBlock(target);
            if (span) onRange([span.from, span.to]);
            onEdit(next, `Merged block ${block + 1} into block ${block}`, span?.from);
          }}
        >
          <Layers width={14} height={14} /> Merge into previous
        </Btn>
        <span className="px-0.5 py-2.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">The second block's stitches take the first block's colour.</span>
      </div>
      <p className="px-0.5 py-2.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">The colour change between the blocks is removed and the colour list loses the empty entry.</p>
    </div>
  );
}

function DuplicateBlockTool(props: StudioProps) {
  const { pattern, block, onBlock, onRange, onEdit } = props;
  const blocks = blocksOf(pattern);
  const current = blocks[block];
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <BlockPicker pattern={pattern} block={block} onBlock={onBlock} />
        {current ? <span className="px-0.5 py-2.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">{current.stitches.toLocaleString()} stitches will be copied.</span> : null}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Btn
          variant="primary"
          disabled={!current}
          onClick={() => {
            const next = duplicateBlock(pattern, block);
            const target = block + 1;
            const span = blockRanges(next)[target];
            onBlock(target);
            if (span) onRange([span.from, span.to]);
            onEdit(next, `Duplicated block ${block + 1} after itself`, span?.from);
          }}
        >
          <Copy width={14} height={14} /> Duplicate block {block + 1}
        </Btn>
        <span className="px-0.5 py-2.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">A fresh colour change selects the same colour for the copy.</span>
      </div>
      <p className="px-0.5 py-2.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">The copy is sewn directly after the original and before the next colour block.</p>
    </div>
  );
}

function DeleteBlockTool({ pattern, block, onBlock, onRange, onEdit }: StudioProps) {
  const blocks = blocksOf(pattern);
  const [confirm, setConfirm] = useState(false);
  const current = blocks[block];
  const guarded = blocks.length <= 1;
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <BlockPicker
          pattern={pattern}
          block={block}
          onBlock={(i) => {
            setConfirm(false);
            onBlock(i);
          }}
        />
        {current ? (
          <span className="px-0.5 py-2.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">
            {current.stitches.toLocaleString()} stitches, {current.trims} trims
          </span>
        ) : null}
      </div>
      {guarded ? (
        <p className="m-0 rounded-[var(--r-md)] bg-[color-mix(in_srgb,var(--warning)_12%,var(--bg-3))] px-2 py-1.5 text-[length:var(--fs-sm)] text-[var(--warning-text)]">The last colour block cannot be deleted: a DST needs something to sew.</p>
      ) : confirm ? (
        <div className="rounded-[var(--r-sm)] border border-[color-mix(in_srgb,var(--danger)_45%,var(--border))] bg-[color-mix(in_srgb,var(--danger)_8%,var(--bg-3))] p-2">
          <p className="mb-2">
            Delete block {block + 1} and all {current?.stitches.toLocaleString() ?? 0} of its stitches?
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Btn variant="primary" onClick={() => setConfirm(false)}>
              Keep the block
            </Btn>
            <Btn
              onClick={() => {
                const next = deleteBlock(pattern, block);
                const target = Math.min(block, blockRanges(next).length - 1);
                const span = blockRanges(next)[Math.max(0, target)];
                setConfirm(false);
                onBlock(Math.max(0, target));
                if (span) onRange([span.from, span.to]);
                onEdit(next, `Deleted block ${block + 1}`, span?.from);
              }}
            >
              <Trash2 width={14} height={14} /> Delete block
            </Btn>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <Btn disabled={!current} onClick={() => setConfirm(true)}>
            <Trash2 width={14} height={14} /> Delete block {block + 1}…
          </Btn>
          <span className="px-0.5 py-2.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">Delete asks before removing the records. Undo still restores them.</span>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Finish

function BasteTool(props: StudioProps) {
  const { pattern } = props;
  const [margin, setMargin] = useState(5);
  const [stitchLength, setStitchLength] = useState(3);
  const b = bounds(pattern);
  const w = b ? b.w + margin * 2 : 0;
  const h = b ? b.h + margin * 2 : 0;
  const perimeter = 2 * (w + h);
  const step = Math.max(0.5, stitchLength);
  // addBastingBox walks each edge from corner to corner, then closes on the
  // starting corner: one starting point plus a point for every step.
  const stitchCount = b ? 1 + 2 * Math.max(1, Math.ceil(w / step)) + 2 * Math.max(1, Math.ceil(h / step)) : 0;
  return (
    <div className="flex flex-col gap-2.5">
      <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-2">
        <label className="flex flex-col gap-0.5 text-[length:var(--fs-sm)] text-[var(--muted)]">
          <span>Margin</span>
          <Num value={margin} unit="mm" step={1} min={0} max={100} live onChange={setMargin} />
        </label>
        <label className="flex flex-col gap-0.5 text-[length:var(--fs-sm)] text-[var(--muted)]">
          <span>Stitch length</span>
          <Num value={stitchLength} unit="mm" step={0.5} min={0.5} max={12} live onChange={setStitchLength} />
        </label>
      </div>
      <Statline
        items={[
          ["Box", b ? `${fmt(w)} × ${fmt(h)} mm` : "—"],
          ["Perimeter", `${fmt(perimeter)} mm`],
          ["Stitches", stitchCount.toLocaleString()],
        ]}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Btn
          variant="primary"
          disabled={!b}
          onClick={() => {
            const r = addBastingBox(pattern, { margin, stitchLength });
            const boxStart = editEnd(pattern);
            props.onEdit(r.pattern, `Added a basting box with ${r.added} stitches`, boxStart + 2, [boxStart, r.pattern.stitches.length - 1]);
          }}
        >
          <SquareDashed width={14} height={14} /> Add basting box
        </Btn>
        <span className="px-0.5 py-2.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">Trim, jump to the corner, sew the rectangle and trim again.</span>
      </div>
      <p className="px-0.5 py-2.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">
        Basting is sewn after the design and before the end record. Its margin counts as part of the design's size, so check the hoop and fabric again.
      </p>
    </div>
  );
}

function JumpsTool(props: StudioProps) {
  const { pattern, selected, range } = props;
  const [splitAbove, setSplitAbove] = useState(DST_MAX_MOVE);
  const [removeBelow, setRemoveBelow] = useState(0.2);
  const [note, setNote] = useState("");
  return (
    <div className="flex flex-col gap-2.5">
      <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-2">
        <label className="flex flex-col gap-0.5 text-[length:var(--fs-sm)] text-[var(--muted)]">
          <span>Split jumps over</span>
          <Num value={splitAbove} unit="mm" step={0.5} min={1} max={40} live onChange={setSplitAbove} />
        </label>
        <label className="flex flex-col gap-0.5 text-[length:var(--fs-sm)] text-[var(--muted)]">
          <span>Remove jumps under</span>
          <Num value={removeBelow} unit="mm" step={0.1} min={0} max={5} live onChange={setRemoveBelow} />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Btn
          variant="primary"
          onClick={() => {
            const r = cleanJumps(pattern, { splitAbove, removeBelow }, { selected, range });
            setNote(
              r.split || r.removed
                ? `Split ${r.split} long jump${r.split === 1 ? "" : "s"} and removed ${r.removed} redundant jump${r.removed === 1 ? "" : "s"}.`
                : "No long or redundant jumps found at these limits.",
            );
            if (r.split || r.removed) {
              props.onRange(r.range);
              props.onEdit(r.pattern, `Cleaned ${r.split + r.removed} jump record${r.split + r.removed === 1 ? "" : "s"}`, r.selected);
            }
          }}
        >
          <Sparkles width={14} height={14} /> Clean up jumps
        </Btn>
      </div>
      {note ? <p className="m-0 rounded-[var(--r-xs)] border border-[var(--border)] bg-[var(--accent-soft)] px-2 py-1.5 text-[length:var(--fs-sm)] text-[var(--text)]">{note}</p> : null}
      <p className="px-0.5 py-2.5 text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">
        Long jumps are split into equal waypoints below the machine limit. Removing a very short jump drops its waypoint; the needle still travels from the
        previous record to the next.
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Zoomable stitch map

type DstViewMode = "realistic" | "wireframe" | "points";
interface DstPoint {
  x: number;
  y: number;
}
interface DstView {
  zoom: number;
  panX: number;
  panY: number;
}

function niceStep(v: number) {
  const p = Math.pow(10, Math.floor(Math.log10(Math.max(1e-6, v))));
  const n = v / p;
  return (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * p;
}

function drawStudio(
  ctx: CanvasRenderingContext2D,
  pattern: DstPattern,
  w: number,
  h: number,
  view: DstView,
  mode: DstViewMode,
  opts: { jumps: boolean; grid: boolean; commands: boolean },
  selected: number,
  measure: { a: DstPoint | null; b: DstPoint | null },
): number {
  ctx.fillStyle = cssToken("--dst-canvas", "#fbfaf7");
  ctx.fillRect(0, 0, w, h);
  const pts = pattern.stitches.filter((s) => !isEnd(s));
  const f = fitPoints(pts, w, h, 24);
  const X = (x: number) => f.ox + x * f.sx;
  const Y = (y: number) => f.oy + y * f.sy;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const s of pts) {
    x0 = Math.min(x0, s.x);
    y0 = Math.min(y0, s.y);
    x1 = Math.max(x1, s.x);
    y1 = Math.max(y1, s.y);
  }
  ctx.save();
  ctx.translate(view.panX, view.panY);
  ctx.scale(view.zoom, view.zoom);

  if (opts.grid && x0 !== Infinity) {
    const step = niceStep(26 / Math.max(1e-6, f.sx * view.zoom));
    ctx.lineWidth = 1 / view.zoom;
    for (let x = Math.floor(x0 / step) * step; x <= x1 + step; x += step) {
      ctx.strokeStyle = Math.abs(x) < 1e-6 ? cssToken("--dst-axis", "rgba(0,0,0,.24)") : cssToken("--dst-grid", "rgba(0,0,0,.06)");
      ctx.beginPath();
      ctx.moveTo(X(x), Y(y0 - step));
      ctx.lineTo(X(x), Y(y1 + step));
      ctx.stroke();
    }
    for (let y = Math.floor(y0 / step) * step; y <= y1 + step; y += step) {
      ctx.strokeStyle = Math.abs(y) < 1e-6 ? cssToken("--dst-axis", "rgba(0,0,0,.24)") : cssToken("--dst-grid", "rgba(0,0,0,.06)");
      ctx.beginPath();
      ctx.moveTo(X(x0 - step), Y(y));
      ctx.lineTo(X(x1 + step), Y(y));
      ctx.stroke();
    }
  }

  let prev: DstStitch | null = null;
  let thread = 0;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (let i = 0; i < pattern.stitches.length; i++) {
    const s = pattern.stitches[i];
    if (isEnd(s)) break;
    if (prev) {
      if ((s.flags & 31) === 0 && mode !== "points") {
        ctx.strokeStyle = pattern.threads[thread]?.color || cssToken("--dst-pen", "#1f2a56");
        ctx.lineWidth = (mode === "wireframe" ? 0.9 : 2.1) / view.zoom;
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(X(prev.x), Y(prev.y));
        ctx.lineTo(X(s.x), Y(s.y));
        ctx.stroke();
      } else if (s.flags & 1 && opts.jumps) {
        ctx.strokeStyle = cssToken("--dst-jump", "#e58b16");
        ctx.lineWidth = 0.9 / view.zoom;
        ctx.setLineDash([3 / view.zoom, 3 / view.zoom]);
        ctx.beginPath();
        ctx.moveTo(X(prev.x), Y(prev.y));
        ctx.lineTo(X(s.x), Y(s.y));
        ctx.stroke();
        ctx.setLineDash([]);
      }
      if (s.flags & 4) thread++;
      if (opts.commands) {
        if (s.flags & 2) {
          ctx.fillStyle = cssToken("--dst-trim", "#d73737");
          ctx.beginPath();
          ctx.arc(X(s.x), Y(s.y), 2.5 / view.zoom, 0, Math.PI * 2);
          ctx.fill();
        }
        if (s.flags & 4) {
          ctx.fillStyle = cssToken("--dst-change", "#2e6dcc");
          ctx.beginPath();
          ctx.arc(X(s.x), Y(s.y), 2.8 / view.zoom, 0, Math.PI * 2);
          ctx.fill();
        }
        if (s.flags & 8) {
          ctx.fillStyle = cssToken("--dst-stop", "#7b4bb7");
          ctx.beginPath();
          ctx.arc(X(s.x), Y(s.y), 2.5 / view.zoom, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    if ((s.flags & 31) === 0 && mode === "points") {
      ctx.fillStyle = pattern.threads[thread]?.color || cssToken("--dst-pen", "#1f2a56");
      ctx.beginPath();
      ctx.arc(X(s.x), Y(s.y), 2.2 / view.zoom, 0, Math.PI * 2);
      ctx.fill();
    }
    prev = s;
  }

  if (x0 !== Infinity) {
    ctx.strokeStyle = cssToken("--dst-select-soft", "rgba(0,103,192,.35)");
    ctx.lineWidth = 1 / view.zoom;
    ctx.setLineDash([4 / view.zoom, 4 / view.zoom]);
    ctx.strokeRect(X(x0), Y(y0), Math.max(0.5, (x1 - x0) * f.sx), Math.max(0.5, (y1 - y0) * f.sy));
    ctx.setLineDash([]);
    const label = `${(x1 - x0).toFixed(1)} × ${(y1 - y0).toFixed(1)} mm`;
    ctx.font = `${10 / view.zoom}px "Segoe UI", sans-serif`;
    ctx.fillStyle = cssToken("--dst-label-bg", "rgba(255,255,255,.86)");
    const tw = ctx.measureText(label).width;
    ctx.fillRect(X(x0), Y(y0) - 16 / view.zoom, tw + 8 / view.zoom, 13 / view.zoom);
    ctx.fillStyle = cssToken("--dst-label", "#5c5c5c");
    ctx.fillText(label, X(x0) + 4 / view.zoom, Y(y0) - 6 / view.zoom);
  }

  if (measure.a) {
    ctx.fillStyle = cssToken("--dst-select", "#0067c0");
    ctx.beginPath();
    ctx.arc(X(measure.a.x), Y(measure.a.y), 4.5 / view.zoom, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = cssToken("--on-solid", "#ffffff");
    ctx.beginPath();
    ctx.arc(X(measure.a.x), Y(measure.a.y), 1.6 / view.zoom, 0, Math.PI * 2);
    ctx.fill();
  }
  if (measure.a && measure.b) {
    ctx.strokeStyle = cssToken("--dst-select", "#0067c0");
    ctx.lineWidth = 1.6 / view.zoom;
    ctx.setLineDash([5 / view.zoom, 4 / view.zoom]);
    ctx.beginPath();
    ctx.moveTo(X(measure.a.x), Y(measure.a.y));
    ctx.lineTo(X(measure.b.x), Y(measure.b.y));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = cssToken("--dst-select", "#0067c0");
    ctx.beginPath();
    ctx.arc(X(measure.b.x), Y(measure.b.y), 4.5 / view.zoom, 0, Math.PI * 2);
    ctx.fill();
    const d = Math.hypot(measure.b.x - measure.a.x, measure.b.y - measure.a.y);
    const label = `${d.toFixed(1)} mm`;
    ctx.font = `${11 / view.zoom}px "Segoe UI", sans-serif`;
    const tw = ctx.measureText(label).width;
    const mx = (X(measure.a.x) + X(measure.b.x)) / 2;
    const my = (Y(measure.a.y) + Y(measure.b.y)) / 2 - 20 / view.zoom;
    ctx.fillStyle = cssToken("--dst-label-bg-strong", "rgba(255,255,255,.9)");
    ctx.fillRect(mx - tw / 2 - 4 / view.zoom, my - 10 / view.zoom, tw + 8 / view.zoom, 14 / view.zoom);
    ctx.fillStyle = cssToken("--dst-playhead", "#005a9e");
    ctx.fillText(label, mx - tw / 2, my);
  }

  if (selected >= 0 && selected < pattern.stitches.length) {
    const q = pattern.stitches[selected];
    ctx.strokeStyle = cssToken("--dst-guide", "#0b7a75");
    ctx.lineWidth = 2 / view.zoom;
    ctx.beginPath();
    ctx.arc(X(q.x), Y(q.y), 5.5 / view.zoom, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = cssToken("--on-solid", "#ffffff");
    ctx.beginPath();
    ctx.arc(X(q.x), Y(q.y), 2.2 / view.zoom, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  return f.sx;
}

function StudioCanvas({
  pattern,
  selected,
  onSelect,
  mode = "realistic",
  showJumps = true,
  showGrid = false,
  showCommands = true,
  measure,
  onMeasure,
  height = 300,
  controls = true,
}: {
  pattern: DstPattern;
  selected: number;
  onSelect?: (index: number) => void;
  mode?: DstViewMode;
  showJumps?: boolean;
  showGrid?: boolean;
  showCommands?: boolean;
  measure?: { a: DstPoint | null; b: DstPoint | null };
  onMeasure?: (p: DstPoint) => void;
  height?: number;
  controls?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [view, setView] = useState<DstView>({ zoom: 1, panX: 0, panY: 0 });
  const [panMode, setPanMode] = useState(false);
  const [resizeTick, setResizeTick] = useState(0);
  const drag = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const fitRef = useRef(1);
  const sizeRef = useRef({ w: 0, h: 0 });
  const ma = measure?.a ?? null;
  const mb = measure?.b ?? null;
  const h = Math.max(180, height);

  // The map is drawn in CSS pixels, so a wider panel needs a fresh bitmap,
  // not a stretched one. The observer also covers tab and window resizes.
  useEffect(() => {
    const parent = ref.current?.parentElement;
    if (!parent || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => setResizeTick((n) => n + 1));
    observer.observe(parent);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const parent = canvas.parentElement;
    const cssW = Math.max(280, parent?.clientWidth ?? 520);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = "100%";
    canvas.style.height = `${h}px`;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fitRef.current = drawStudio(ctx, pattern, cssW, h, view, mode, { jumps: showJumps, grid: showGrid, commands: showCommands }, selected, { a: ma, b: mb });
    sizeRef.current = { w: cssW, h };
  }, [pattern, selected, view, mode, showJumps, showGrid, showCommands, ma, mb, h, resizeTick]);

  useEffect(() => {
    const el = ref.current;
    if (!el || !controls) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      const factor = Math.exp(-e.deltaY * 0.0015);
      setView((v) => {
        const zoom = clamp(v.zoom * factor, 0.1, 40);
        return { zoom, panX: px - (px - v.panX) * (zoom / v.zoom), panY: py - (py - v.panY) * (zoom / v.zoom) };
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [controls]);

  const fitView = () => setView({ zoom: 1, panX: 0, panY: 0 });
  const zoomBy = (factor: number) => {
    setView((v) => {
      const { w, h: hh } = sizeRef.current;
      const zoom = clamp(v.zoom * factor, 0.1, 40);
      return { zoom, panX: w / 2 - (w / 2 - v.panX) * (zoom / v.zoom), panY: hh / 2 - (hh / 2 - v.panY) * (zoom / v.zoom) };
    });
  };
  const actualSize = () => {
    const sx = fitRef.current;
    if (!sx) return;
    setView({ zoom: clamp(1 / sx, 0.05, 60), panX: 0, panY: 0 });
  };

  const toMm = (clientX: number, clientY: number): DstPoint => {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    const px = (clientX - rect.left - view.panX) / view.zoom;
    const py = (clientY - rect.top - view.panY) / view.zoom;
    const f = fitPoints(
      pattern.stitches.filter((s) => !isEnd(s)),
      rect.width,
      rect.height,
      24,
    );
    return { x: (px - f.ox) / f.sx, y: (py - f.oy) / f.sy };
  };

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      {controls ? (
        <div className="flex flex-wrap items-center gap-1">
          <Btn size="small" onClick={fitView} title="Fit the whole design">
            Fit
          </Btn>
          <Btn size="small" onClick={actualSize} title="Show one millimetre as one screen millimetre">
            1:1
          </Btn>
          <Btn size="small" variant="subtle" onClick={() => zoomBy(1 / 1.3)} title="Zoom out">
            −
          </Btn>
          <span className="min-w-[var(--sp-12)] text-center text-[length:var(--fs-xs)] tabular-nums text-[var(--muted)]">{Math.round(view.zoom * 100)}%</span>
          <Btn size="small" variant="subtle" onClick={() => zoomBy(1.3)} title="Zoom in">
            +
          </Btn>
          <span className="min-w-0 flex-1" />
          <Btn size="small" variant={panMode ? "primary" : "subtle"} onClick={() => setPanMode((v) => !v)} aria-pressed={panMode} title="Drag the stitch map">
            <Hand width={13} height={13} /> {panMode ? "Panning" : "Pan"}
          </Btn>
        </div>
      ) : null}
      <canvas
        ref={ref}
        className={`block w-full touch-none rounded-[var(--r-md)] border border-[var(--border)] bg-[var(--bg)] ${panMode ? "cursor-grab" : "cursor-crosshair"}`}
        title={onMeasure ? "Click to measure from point to point" : onSelect ? "Click a record to select it" : undefined}
        aria-label={onMeasure ? "Stitch map for measuring" : "Stitch map"}
        onPointerDown={(e) => {
          if (!panMode || e.button !== 0) return;
          drag.current = { x: e.clientX, y: e.clientY, panX: view.panX, panY: view.panY };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          setView((v) => ({ ...v, panX: d.panX + e.clientX - d.x, panY: d.panY + e.clientY - d.y }));
        }}
        onPointerUp={() => {
          drag.current = null;
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
        onDoubleClick={fitView}
        onClick={(e) => {
          if (panMode) return;
          if (onMeasure) {
            onMeasure(toMm(e.clientX, e.clientY));
            return;
          }
          if (!onSelect) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const px = e.clientX - rect.left;
          const py = e.clientY - rect.top;
          const f = fitPoints(
            pattern.stitches.filter((s) => !isEnd(s)),
            rect.width,
            rect.height,
            24,
          );
          let best = -1;
          let closest = 16;
          pattern.stitches.forEach((s, i) => {
            if (isEnd(s)) return;
            const sx = (f.ox + s.x * f.sx) * view.zoom + view.panX;
            const sy = (f.oy + s.y * f.sy) * view.zoom + view.panY;
            const d = Math.hypot(px - sx, py - sy);
            if (d < closest) {
              closest = d;
              best = i;
            }
          });
          if (best >= 0) onSelect(best);
        }}
      />
    </div>
  );
}
