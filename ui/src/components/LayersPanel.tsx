// The Layers panel: the objects in sew order with their groups, thumbnails,
// links and the reference pictures (split out of Dock.tsx). Sewing details
// (a second line per object: stitches, locks, what follows it, stop) after the
// NOVAstitch Designer fork's sequence list.

import { ArrowsExpand as Move, ChevronDown, ChevronRight, ChevronUp, ChevronsCollapseVertical as ChevronsDownUp, ChevronsExpandVertical as ChevronsUpDown, CirclePause, Ellipsis as MoreHorizontal, Eye, EyeSlash as EyeOff, FolderTree, Grip as GripVertical, Link as Link2, ListOl as ListOrdered, Lock, LockOpen as Unlock, Magnifier as Search, Scissors, SquarePlus as ImagePlus, Text as Type, TrashBin as Trash2, TriangleExclamation as TriangleAlert, Xmark as X } from "@gravity-ui/icons";
import { ColorChange, Jump, LockStitch } from "../icons/stitch";
import { addReference, moveReference, removeReference, updateReference } from "../lib/references";
import { openFile } from "../lib/platform";
import { Checkbox as HeroCheckbox } from "@heroui/react";
import { memo, useEffect, useMemo, useRef, useState, type ComponentProps, type CSSProperties } from "react";
import { useShallow } from "zustand/react/shallow";
import {
  buildLayerRows,
  dropOnRow,
  groupInfo,
  moveBlock,
  pruneGroups,
  type GroupLayerRow as GroupRow,
  type LayerListRow,
  type ObjectLayerRow as ObjectRow,
} from "../lib/layerRows";
import { liveGroups, within } from "../lib/groups";
import {
  filterRows,
  groupByKind,
  groupByThread,
  groupTargets,
  KIND_FILTERS,
  moveToGroup,
  rangeIds,
  solo,
  ungroupAll,
  type KindFilter,
} from "../lib/layerTools";
import { groupSelection, selectSimilar, showAll, ungroupSelection, unlockAll } from "../lib/arrange";
import { breakApartSelection } from "../lib/breakApartActions";
import { Menu } from "./MenuBar";
import { lastInOrder, linkMenu } from "./linkMenu";
import { describeConnection, hasTie, linkChoiceOf, tiesOf, tiesPatch, withTie, type LinkChoice } from "../lib/links";
import { computeIssues, linkIssueId, type Issue } from "../lib/issues";
import { focus } from "../lib/focus";
import { sewingById, type ObjectSewing } from "../lib/planPerObject";
import { mod, type MenuItem } from "./menuModel";
import { objectBounds, pathsToPath2D, satinOutline } from "../lib/geometry";
import { planOf, useStore } from "../store";
import type { Connection, DesignObject } from "../types";
import { shallow } from "zustand/shallow";
import { useDismiss, SelectBox, Btn, CheckBox, TextInput } from "./ui";
import { cssToken } from "../lib/cssToken";

function Mini({ className = "", variant = "transparent", ...props }: ComponentProps<typeof Btn>) {
  return <Btn variant={variant} size="small" iconOnly className={`size-5 min-w-5 shrink-0 p-0 ${className}`} {...props} />;
}

function Thumb({ o, color }: { o: DesignObject; color: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const dpr = window.devicePixelRatio || 1;
    c.width = 26 * dpr;
    c.height = 26 * dpr;
    const ctx = c.getContext("2d")!;
    ctx.clearRect(0, 0, c.width, c.height);
    const b = objectBounds(o);
    if (!b) return;
    const s = (20 * dpr) / Math.max(b.w, b.h, 0.1);
    ctx.setTransform(s, 0, 0, s, (c.width - b.w * s) / 2 - b.x * s, (c.height - b.h * s) / 2 - b.y * s);
    if (o.stitch.type === "fill" || o.stitch.type === "none" || o.stitch.type === "applique") {
      ctx.fillStyle = color;
      ctx.fill(pathsToPath2D(o.paths), "evenodd");
    } else if (o.stitch.type === "satin") {
      const p = satinOutline(o);
      ctx.fillStyle = color;
      if (p) ctx.fill(p, "evenodd");
    } else {
      ctx.strokeStyle = color;
      ctx.lineWidth = (1.6 / s) * dpr;
      ctx.stroke(pathsToPath2D(o.paths));
    }
  }, [o, color]);
  return <canvas ref={ref} className="size-[calc(var(--sp-unit)*7)] rounded-[var(--r-sm)] border border-[var(--border-strong)] bg-[var(--bg-3)]" style={{ width: "calc(var(--sp-unit) * 6.5)", height: "calc(var(--sp-unit) * 6.5)"}} />;
}

/** What the layer rows do, by row key; one stable object, so rows only re-render when their own data changes. */
interface LayerCtl {
  select: (key: string, e: React.MouseEvent | React.KeyboardEvent) => void;
  check: (key: string, on: boolean) => void;
  dragStart: (key: string) => void;
  dragOver: (key: string) => void;
  drop: (key: string) => void;
  dragEnd: () => void;
  rename: (key: string | null) => void;
  /** Alt: show only this row (again: everything). */
  toggle: (o: DesignObject, only?: boolean) => void;
  fold: (group: string, folded: boolean) => void;
  showGroup: (key: string, only?: boolean) => void;
  /** Right-click a row: its menu. */
  /** Open a row's action menu at a point: a right-click, a long press, or its ••• button. */
  menu: (key: string, at: { x: number; y: number; preventDefault?: () => void }) => void;
  /** The row's connection mark: the Trim / Jump / Sew menu of what follows it. */
  linkMenu: (id: string, e: React.MouseEvent) => void;
  /** Sewing details: lock stitches at one end of the objects on or off, stop after one, an issue shown in Issues. */
  tie: (ids: string[], end: "start" | "end", on: boolean) => void;
  stop: (id: string, on: boolean) => void;
  issue: (i: Issue) => void;
  lockGroup: (key: string) => void;
  renameGroup: (group: string, name: string) => void;
  stepGroup: (key: string, dir: 1 | -1) => void;
}

/** Fold or unfold groups in the Layers tab (remembered with the view settings, never undone). */
export function setGroupsFolded(groups: string[], folded: boolean) {
  const s = useStore.getState();
  const rest = s.foldedGroups.filter((g) => !groups.includes(g));
  s.set({ foldedGroups: folded ? [...rest, ...groups].slice(-500) : rest });
}

/** Panel header button: fold every group, or unfold them all when all are folded. */
export function FoldAllGroups() {
  // every group, the ones inside other groups too
  const groups = useStore(useShallow((s) => [...liveGroups(s.doc)]));
  const folded = useStore((s) => s.foldedGroups);
  if (!groups.length) return null;
  const allFolded = groups.every((g) => folded.includes(g));
  const label = allFolded ? "Unfold all groups" : "Fold all groups";
  return (
    <Mini title={label} aria-label={label} onClick={() => setGroupsFolded(groups, !allFolded)}>
      {allFolded ? <ChevronsUpDown width={14} height={14} /> : <ChevronsDownUp width={14} height={14} />}
    </Mini>
  );
}

/** Panel header button: the sewing details line under every object, on or off (remembered with the view settings). */
export function SewingDetailsToggle() {
  const on = useStore((s) => s.layerDetails);
  const any = useStore((s) => s.doc.objects.length > 0);
  if (!any) return null;
  return (
    <Mini
      variant={on ? "primary" : "transparent"}
      aria-pressed={on}
      aria-label="Sewing details"
      title={
        on
          ? "Hide the sewing details — back to one line per object"
          : "Show sewing details — a second line per object with its stitches, lock stitches, what follows it (trim, jump or sew) and a stop, each one click to change"
      }
      onClick={() => useStore.getState().set({ layerDetails: !on })}
    >
      <ListOrdered width={14} height={14} />
    </Mini>
  );
}

/** What a row sews and what follows it: its link mark and its line of sewing details. */
interface RowSewing {
  /** The last of its objects in sewing order: what "after it" is about. */
  last: string;
  name: string;
  choice: LinkChoice;
  stopAfter: boolean;
  /** Lock stitches at the start and end: on, off, or mixed (null) over a lettering's letters. */
  tieIn: boolean | null;
  tieOut: boolean | null;
  /** The "Sewn-through connection shows" issue after it. */
  issue?: Issue;
  /** Sewing details only: the stitches (undefined until planned) and what the plan does after it. */
  stitches?: number;
  /** No stitches because objects sewn on top cover it all (hidden stitching). */
  covered?: boolean;
  conn?: Connection;
}

const CONN_ICON = { trim: Scissors, jump: Jump, sew: Link2, colorChange: ColorChange } as const;
const CHOICE_WORDS: Record<LinkChoice, string> = { auto: "", trim: "A trim", jump: "A jump without a trim", sew: "Sewn through" };

/** The mark of what follows a row: in the compact list only a choice made by hand (or a stop); in the sewing details always what the plan does. */
function LinkMark({ sew, detailed, ctl }: { sew: RowSewing; detailed: boolean; ctl: LayerCtl }) {
  const { choice, conn, name, issue } = sew;
  const open = (e: React.MouseEvent) => {
    e.stopPropagation();
    ctl.linkMenu(sew.last, e);
  };
  if (detailed) {
    // the plan's connection, else (not planned yet) the choice made by hand
    const kind = conn?.kind ?? (choice === "auto" ? undefined : choice);
    // the last object sewn: nothing follows (the slot keeps the stop buttons in line)
    if (!kind) return <span className="size-5" />;
    const Icon = CONN_ICON[kind];
    const now = conn ? describeConnection(conn) : CHOICE_WORDS[choice].toLowerCase();
    return (
      <Mini
        aria-haspopup="menu"
        title={`After ${name}: ${now} · ${choice === "auto" ? "Yes decides" : "chosen by hand"}\nClick to choose automatic, trim, jump or sew, or a stop after it`}
        onClick={open}
      >
        <Icon width={13} height={13} />
      </Mini>
    );
  }
  if (choice === "auto" && !sew.stopAfter) return <span />;
  const [Icon, what] = sew.stopAfter ? [CirclePause, "A stop"] : [CONN_ICON[choice as Exclude<LinkChoice, "auto">], CHOICE_WORDS[choice]];
  return (
    <Mini
      variant={issue ? "primary" : "transparent"}
      aria-haspopup="menu"
      title={`${what} after ${name} (chosen by hand) · click to change${issue ? `\n${issue.title}: nothing sewn later covers it — see Issues` : ""}`}
      onClick={open}
    >
      <Icon width={13} height={13} />
    </Mini>
  );
}

/** What a row's stitch count says, and why when it sews none. */
function stitchCount({ name, stitches, covered }: RowSewing, hidden: boolean): { label: string; title: string } {
  if (hidden) return { label: "Hidden", title: `${name} is hidden, so it isn't stitched` };
  if (stitches === undefined) return { label: "…", title: "Counting stitches…" };
  if (stitches === 0 && covered)
    return {
      label: "Hidden under others",
      title: `${name} is completely covered by objects sewn on top of it, so Design ▸ Hidden stitching leaves out all its stitches. To sew it anyway, turn on Keep its stitches in Selection ▸ Hidden stitching`,
    };
  if (stitches === 0)
    return { label: "No stitches", title: `${name} sews no stitches — the shape may be too small or invalid for its stitch type (see Issues)` };
  return { label: `${stitches.toLocaleString()} stitches`, title: `${name} sews ${stitches.toLocaleString()} stitches` };
}

/** The second line of a row in the sewing details: stitches, locks at both ends, what follows it, stop after. */
function SewLine({ sew, ids, hidden, tiesOn, ctl }: { sew: RowSewing; ids: string[]; hidden: boolean; tiesOn: boolean; ctl: LayerCtl }) {
  const { name, issue } = sew;
  const count = stitchCount(sew, hidden);
  const tie = (end: "start" | "end", on: boolean | null) => {
    const where = end === "start" ? "start" : "end";
    const label = end === "start" ? "Tie-in" : "Tie-off";
    const title = !tiesOn
      ? "Lock stitches are off for the whole design — turn on Tie-in / tie-off in Design ▸ Stitch-out"
      : on === null
        ? `${label}: some letters of ${name} have one at the ${where} · click to give every letter one`
        : on
          ? `${label} at the ${where} of ${name}: tiny anchor stitches so the thread won't unravel · click to leave it out (only where other stitches cover that end)`
          : `No ${label.toLowerCase()} at the ${where} of ${name} · click to add anchor stitches so the thread won't unravel`;
    return (
      <Mini
        variant={on === true ? "primary" : "transparent"}
        aria-pressed={on === null ? "mixed" : on}
        aria-label={`${label} at the ${where} of ${name}`}
        title={title}
        disabled={!tiesOn}
        onClick={(e) => {
          e.stopPropagation();
          ctl.tie(ids, end, on !== true);
        }}
      >
        <LockStitch width={13} height={13} />
      </Mini>
    );
  };
  return (
    <div className={`col-start-3 col-end-[-1] flex h-[var(--sp-4-5)] items-center gap-0.5 text-[length:var(--fs-xs)] text-[var(--muted)] ${hidden ? "opacity-60" : ""}`}>
      <span className="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap tabular-nums" title={count.title}>
        {count.label}
      </span>
      {issue && (
        <Mini
          variant="primary"
          aria-label={issue.title}
          title={`${issue.title}: ${issue.detail}\nClick to see it in Issues`}
          onClick={(e) => {
            e.stopPropagation();
            ctl.issue(issue);
          }}
        >
          <TriangleAlert width={13} height={13} />
        </Mini>
      )}
      {tie("start", sew.tieIn)}
      {tie("end", sew.tieOut)}
      <LinkMark sew={sew} detailed ctl={ctl} />
      <Mini
        variant={sew.stopAfter ? "primary" : "transparent"}
        aria-pressed={sew.stopAfter}
        aria-label={`Stop after ${name}`}
        title={
          sew.stopAfter
            ? `The machine stops after ${name} · click to sew straight on`
            : `Stop the machine after ${name}, e.g. to place appliqué fabric or puff foam — the thread is trimmed too`
        }
        onClick={(e) => {
          e.stopPropagation();
          ctl.stop(sew.last, !sew.stopAfter);
        }}
      >
        <CirclePause width={13} height={13} />
      </Mini>
    </div>
  );
}

const LayerRow = memo(function LayerRow({
  o,
  rowKey,
  ids,
  i,
  n,
  sel,
  color,
  drop,
  renaming,
  depth,
  sew,
  detailed,
  tiesOn,
  ctl,
}: {
  o: DesignObject;
  rowKey: string;
  /** Every object of the row (a lettering's letters). */
  ids: string[];
  i: number;
  n: number;
  sel: boolean;
  color: string;
  drop: "above" | "below" | null;
  renaming: boolean;
  /** How many groups it is in (its indent). */
  depth: number;
  sew: RowSewing;
  /** Show the sewing details line. */
  detailed: boolean;
  /** Lock stitches are on for the design (Design ▸ Stitch-out). */
  tiesOn: boolean;
  ctl: LayerCtl;
}) {
  const s = useStore.getState;
  return (
    <div
      className={`group relative mx-1 my-px grid min-h-[calc(var(--sp-unit)*9.5)] grid-cols-[12px_14px_18px_26px_minmax(0,1fr)_auto_20px_20px] items-center gap-1 px-1 text-[length:var(--fs-sm)] transition-colors hover:bg-[var(--bg-2)] ${detailed ? "h-auto min-h-[calc(var(--sp-unit)*8.25)] gap-y-0 py-1" : "h-[calc(var(--sp-unit)*9.5)]"} ${depth ? "pl-[calc(6px+var(--depth,1)*10px)] before:absolute before:inset-y-0 before:left-[calc(var(--depth,1)*10px)] before:border-l before:border-[var(--border)]" : ""} ${sel ? "bg-[var(--accent-soft)]" : ""} ${drop === "above" ? "shadow-[inset_0_2px_0_var(--select)]" : drop === "below" ? "shadow-[inset_0_-2px_0_var(--select)]" : ""}`}
      style={depth ? ({ "--depth": depth } as CSSProperties) : undefined}
      onContextMenu={(e) => ctl.menu(rowKey, { x: e.clientX, y: e.clientY, preventDefault: () => e.preventDefault() })}
      onClick={(e) => ctl.select(rowKey, e)}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        ctl.dragStart(rowKey);
      }}
      onDragOver={(e) => {
        e.preventDefault();
        ctl.dragOver(rowKey);
      }}
      onDrop={(e) => {
        e.preventDefault();
        ctl.drop(rowKey);
      }}
      onDragEnd={() => ctl.dragEnd()}
    >
      <GripVertical width={12} height={12} className={`cursor-grab text-[var(--faint)] opacity-45 group-hover:opacity-90 ${detailed ? "row-span-2" : ""}`} />
      <span className={detailed ? "row-span-2" : undefined} onClick={(e) => e.stopPropagation()}>
        <CheckBox
          checked={sel}
          onChange={(_, d) => ctl.check(rowKey, d.checked === true)}
          aria-label={`Select ${o.name}`}
          title={sel ? `Remove ${o.name} from the selection` : `Add ${o.name} to the selection`}
        />
      </span>
      <span className="text-right font-mono text-[length:var(--fs-2xs)] tabular-nums text-[var(--faint)]" title={`Stitch order ${i + 1} of ${n} — 1 sews first, the top of the list sews last. Drag to reorder`}>
        {i + 1}
      </span>
      <Thumb o={o} color={color} />
      <span
        className={`min-w-0 truncate text-[length:var(--fs-sm)] ${sel ? "font-semibold text-[var(--accent-text)]" : "font-medium"} ${o.visible ? "" : "opacity-45"}`}
        onDoubleClick={() => (o.text ? s().set({ editingText: o.text.group }) : ctl.rename(rowKey))}
        title={
          o.text
            ? `Lettering${o.note ? ` — ${o.note}` : ""} · double-click to edit the text`
            : `${o.name}${o.note ? ` — ${o.note}` : ""} · double-click to rename`
        }
      >
        {o.text ? (
          <>
            <Type width={11} height={11} style={{ verticalAlign: -1, marginRight: "var(--sp-1)", opacity: 0.7}} />
            {o.text.content.split("\n")[0]}
          </>
        ) : renaming ? (
          <TextInput
            autoFocus
            defaultValue={o.name}
            className="h-6 min-w-0 px-1 text-sm"
            onClick={(e) => e.stopPropagation()}
            onBlur={(e) => {
              s().updateObject(o.id, { name: e.target.value || o.name });
              ctl.rename(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") (e.target as HTMLInputElement).blur();
              if (e.key === "Escape") ctl.rename(null);
            }}
          />
        ) : (
          o.name
        )}
      </span>
      {detailed ? <span /> : <LinkMark sew={sew} detailed={false} ctl={ctl} />}
      <Mini
        title={`${o.visible ? `Hide ${o.name} (hidden objects aren't stitched)` : `Show ${o.name} on the canvas and in the stitch-out`} · Alt-click: show only this`}
        onClick={(e) => {
          e.stopPropagation();
          ctl.toggle(o, e.altKey);
        }}
      >
        {o.visible ? <Eye width={14} height={14} /> : <EyeOff width={14} height={14} />}
      </Mini>
      <Mini
        title={`Actions for ${o.name} — group, select same, show only this, lock or delete`}
        aria-label={`Actions for ${o.name}`}
        onClick={(e) => {
          e.stopPropagation();
          const b = e.currentTarget.getBoundingClientRect();
          ctl.menu(rowKey, { x: b.left, y: b.bottom + 2 });
        }}
      >
        <MoreHorizontal width={14} height={14} />
      </Mini>
      {detailed && <SewLine sew={sew} ids={ids} hidden={!o.visible} tiesOn={tiesOn} ctl={ctl} />}
    </div>
  );
});

const ROLE_LABEL: Record<GroupRow["role"], string> = { group: "Group", gradient: "Gradient", tartan: "Tartan" };

/** A group's header row: fold, select, show / hide and lock its members together, rename it. */
const GroupHeader = memo(function GroupHeader({
  r,
  sel,
  colors,
  drop,
  renaming,
  first,
  last,
  ctl,
}: {
  r: GroupRow;
  sel: "all" | "some" | "none";
  colors: string[];
  drop: "above" | "below" | null;
  renaming: boolean;
  first: boolean;
  last: boolean;
  ctl: LayerCtl;
}) {
  const shown = colors.slice(0, 5);
  const what = `${ROLE_LABEL[r.role].toLowerCase()} ${r.name}`;
  return (
    <div
      className={`group relative mx-1 my-px grid h-[calc(var(--sp-unit)*9.5)] grid-cols-[12px_14px_20px_minmax(0,1fr)_auto_18px_20px_18px_18px_18px] items-center gap-0.5 bg-[var(--bg-2)] px-1 text-[length:var(--fs-sm)] font-semibold transition-colors hover:bg-[var(--bg-2)] ${r.depth ? "pl-[calc(6px+var(--depth,1)*10px)] before:absolute before:inset-y-0 before:left-[calc(var(--depth,1)*10px)] before:border-l before:border-[var(--border)]" : ""} ${sel === "all" ? "bg-[var(--accent-soft)]" : sel === "some" ? "bg-[var(--accent-soft)]" : ""} ${drop === "above" ? "shadow-[inset_0_2px_0_var(--select)]" : drop === "below" ? "shadow-[inset_0_-2px_0_var(--select)]" : ""}`}
      style={r.depth ? ({ "--depth": r.depth } as CSSProperties) : undefined}
      onContextMenu={(e) => ctl.menu(r.key, { x: e.clientX, y: e.clientY, preventDefault: () => e.preventDefault() })}
      tabIndex={0}
      aria-label={`${ROLE_LABEL[r.role]} ${r.name}, ${r.count} ${r.count === 1 ? "object" : "objects"}, ${r.folded ? "folded" : "unfolded"}`}
      onClick={(e) => ctl.select(r.key, e)}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget && (e.target as HTMLElement).tagName === "INPUT") return;
        const k = e.key;
        if ((k === "ArrowLeft" && !r.folded) || (k === "ArrowRight" && r.folded)) ctl.fold(r.group, k === "ArrowLeft");
        else if (k === "Enter" && e.target === e.currentTarget) ctl.select(r.key, e);
        else if (k === "F2") ctl.rename(r.key);
        else if (k !== "ArrowLeft" && k !== "ArrowRight") return;
        e.preventDefault();
        e.stopPropagation();
      }}
      draggable={!renaming}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        ctl.dragStart(r.key);
      }}
      onDragOver={(e) => {
        e.preventDefault();
        ctl.dragOver(r.key);
      }}
      onDrop={(e) => {
        e.preventDefault();
        ctl.drop(r.key);
      }}
      onDragEnd={() => ctl.dragEnd()}
    >
      <GripVertical width={12} height={12} className="cursor-grab text-[var(--faint)] opacity-45 group-hover:opacity-90" />
      <span onClick={(e) => e.stopPropagation()}>
        <HeroCheckbox
          isSelected={sel === "all"}
          isIndeterminate={sel === "some"}
          onChange={(v) => ctl.check(r.key, v)}
          aria-label={`Select the ${what}`}
        >
          <HeroCheckbox.Content>
            <HeroCheckbox.Control>
              <HeroCheckbox.Indicator />
            </HeroCheckbox.Control>
            <span className="sr-only">Select the {what}</span>
          </HeroCheckbox.Content>
        </HeroCheckbox>
      </span>
      <Mini
        aria-expanded={!r.folded}
        aria-label={`${r.folded ? "Unfold" : "Fold"} the ${what}`}
        title={r.folded ? `Unfold to list its ${r.count} ${r.count === 1 ? "object" : "objects"} (→)` : "Fold to tuck its objects away in the list (←)"}
        onClick={(e) => {
          e.stopPropagation();
          ctl.fold(r.group, !r.folded);
        }}
      >
        <ChevronRight width={14} height={14} className={r.folded ? "" : "rotate-90"} />
      </Mini>
      <span
        className={`min-w-0 truncate text-[length:var(--fs-sm)] ${sel === "all" || sel === "some" ? "font-semibold text-[var(--accent-text)]" : "font-medium"} ${r.visible === "none" ? "opacity-45" : ""}`}
        onDoubleClick={() => ctl.rename(r.key)}
        title={`${r.name} · ${ROLE_LABEL[r.role].toLowerCase()} of ${r.count} · double-click to rename`}
      >
        {renaming ? (
          <TextInput
            autoFocus
            defaultValue={r.name}
            aria-label={`Name of the ${what}`}
            className="h-6 min-w-0 px-1 text-sm"
            onClick={(e) => e.stopPropagation()}
            onBlur={(e) => {
              ctl.renameGroup(r.group, e.target.value.trim());
              ctl.rename(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") (e.target as HTMLInputElement).blur();
              if (e.key === "Escape") ctl.rename(null);
            }}
          />
        ) : (
          <>
            {r.name}
            <span className="ml-1.5 text-[length:var(--fs-xs)] font-normal tabular-nums text-[var(--faint)]">{r.count}</span>
          </>
        )}
      </span>
      <span className="flex items-center pl-1" role="img" aria-label={`${colors.length} ${colors.length === 1 ? "colour" : "colours"}`}>
        {shown.map((c, k) => (
          <i key={k} className="-ml-[calc(var(--sp-unit)*0.75)] size-2.5 rounded-[var(--r-full)] shadow-[0_0_0_1.5px_var(--panel),0_0_0_2px_var(--border)]" style={{ background: c}} />
        ))}
        {colors.length > shown.length && <em className="ml-1 text-[length:var(--fs-2xs)] font-normal not-italic text-[var(--faint)]">+{colors.length - shown.length}</em>}
      </span>
      <Mini
        variant={r.locked === "all" ? "primary" : "transparent"}
        title={
          r.locked === "all"
            ? `Unlock everything in ${r.name} so it can be picked and moved on the canvas`
            : `Lock everything in ${r.name} so it can't be picked or moved on the canvas by accident`
        }
        aria-label={r.locked === "all" ? `Unlock the ${what}` : `Lock the ${what}`}
        aria-pressed={r.locked === "all" ? true : r.locked === "some" ? "mixed" : false}
        onClick={(e) => {
          e.stopPropagation();
          ctl.lockGroup(r.key);
        }}
      >
        {r.locked === "none" ? <Unlock width={13} height={13} /> : <Lock width={13} height={13} />}
      </Mini>
      <Mini
        title={`${r.visible === "all" ? `Hide everything in ${r.name}` : `Show everything in ${r.name}`} · Alt-click: show only this`}
        aria-label={r.visible === "all" ? `Hide the ${what}` : `Show the ${what}`}
        onClick={(e) => {
          e.stopPropagation();
          ctl.showGroup(r.key, e.altKey);
        }}
      >
        {r.visible === "none" ? <EyeOff width={14} height={14} /> : <Eye width={14} height={14} />}
      </Mini>
      <Mini
        title={first ? `${r.name} is already at the top (stitches last)` : `Move ${r.name} later in the stitch order (stitches on top)`}
        onClick={(e) => (e.stopPropagation(), ctl.stepGroup(r.key, 1))}
        disabled={first}
      >
        <ChevronUp width={14} height={14} />
      </Mini>
      <Mini
        title={last ? `${r.name} is already at the bottom (stitches first)` : `Move ${r.name} earlier in the stitch order (stitches underneath)`}
        onClick={(e) => (e.stopPropagation(), ctl.stepGroup(r.key, -1))}
        disabled={last}
      >
        <ChevronDown width={14} height={14} />
      </Mini>
      <Mini
        title={`Actions for ${what} — rename, fold, group, select same, show only this, lock or delete`}
        aria-label={`Actions for the ${what}`}
        onClick={(e) => {
          e.stopPropagation();
          const b = e.currentTarget.getBoundingClientRect();
          ctl.menu(r.key, { x: b.left, y: b.bottom + 2 });
        }}
      >
        <MoreHorizontal width={14} height={14} />
      </Mini>
    </div>
  );
});

export function LayersPanel() {
  const doc = useStore((s) => s.doc);
  const selection = useStore((s) => s.selection);
  const foldedGroups = useStore((s) => s.foldedGroups);
  const s = useStore.getState;
  const [renaming, setRenaming] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ key: string; over: string | null; at: "above" | "below" } | null>(null);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<KindFilter>("all");
  const [menu, setMenu] = useState<{ x: number; y: number; items: MenuItem[] } | null>(null);
  const closeMenu = () => setMenu(null);
  useDismiss(!!menu, closeMenu, ['[role="menu"]']);
  /** Where a Shift-click range starts: the row clicked last. */
  const anchor = useRef<string | null>(null);
  const filtering = !!query.trim() || kind !== "all";
  const colors = new Map(doc.threads.map((t) => [t.id, t.color]));
  const n = doc.objects.length;
  const selected = new Set(selection);
  // top of the list = stitched last (sits on top); a lettering shows as one row, a group as a foldable header
  // while filtering, the groups open so what matches shows
  const allRows = useMemo(
    () => buildLayerRows(doc.objects, new Set(filtering ? [] : foldedGroups), doc.groupNames, doc.groupParents),
    [doc.objects, foldedGroups, doc.groupNames, doc.groupParents, filtering],
  );
  const rows = useMemo(() => filterRows(allRows, doc, query, kind), [allRows, doc, query, kind]);
  const detailed = useStore((s) => s.layerDetails);
  const sewOf = useRowSewing(detailed);
  // the handlers read the current state through a ref: one stable object for every row
  const cur = useRef({ drag, setDrag, setRenaming, rows, setMenu });
  cur.current = { drag, setDrag, setRenaming, rows, setMenu };
  const ctl = useRef<LayerCtl | null>(null);
  if (!ctl.current) {
    const row = (key: string) => cur.current.rows.find((r) => r.key === key);
    const setAll = (ids: string[], patch: (o: DesignObject) => Partial<DesignObject>) => s().updateObject(ids, patch);
    ctl.current = {
      select: (key, e) => {
        const r = row(key);
        if (!r) return;
        const sel = s().selection;
        const ids = r.ids;
        const on = r.kind === "group" ? ids.every((id) => sel.includes(id)) : sel.includes(r.o.id);
        // the row clicked last may be filtered out or folded away: then this is a plain click
        if (e.shiftKey && anchor.current && anchor.current !== key && row(anchor.current)) {
          // Shift: the rows from the one clicked last to this one (Ctrl+Shift adds them)
          const range = rangeIds(cur.current.rows, anchor.current, key);
          s().select(e.metaKey || e.ctrlKey ? [...new Set([...sel, ...range])] : range);
          return;
        }
        anchor.current = key;
        if (e.shiftKey || e.metaKey || e.ctrlKey) s().select(on ? sel.filter((x) => !ids.includes(x)) : [...sel.filter((x) => !ids.includes(x)), ...ids]);
        else s().select(ids);
        if (r.kind === "object") s().set({ activeThread: r.o.thread });
      },
      check: (key, on) => {
        const ids = row(key)?.ids ?? [];
        const sel = s().selection;
        s().select(on ? [...sel.filter((x) => !ids.includes(x)), ...ids] : sel.filter((x) => !ids.includes(x)));
      },
      dragStart: (key) => cur.current.setDrag({ key, over: null, at: "above" }),
      dragOver: (key) => {
        const { drag: d, rows: rs } = cur.current;
        if (!d) return;
        const from = rs.findIndex((r) => r.key === d.key);
        const to = rs.findIndex((r) => r.key === key);
        const t = rs[to];
        // a group over anything inside it goes nowhere
        const g = rs[from]?.kind === "group" ? (rs[from] as GroupRow).group : null;
        const doc = s().doc;
        const none = key === d.key || (!!g && !!t && (t.kind === "object" ? !!t.member && within(doc, t.member, g) : within(doc, t.group, g)));
        const over = none ? null : key;
        const at = to < from || (t?.kind === "group" && t.group === (rs[from] as ObjectRow | undefined)?.member) ? "above" : "below";
        if (d.over !== over || d.at !== at) cur.current.setDrag({ ...d, over, at });
      },
      drop: (key) => {
        const d = cur.current.drag;
        cur.current.setDrag(null);
        const from = d && row(d.key);
        const to = row(key);
        if (!from || !to) return;
        if (dropOnRow(s().doc, from, to) === s().doc) return;
        s().commit((doc) => pruneGroups(dropOnRow(doc, from, to)));
      },
      dragEnd: () => cur.current.setDrag(null),
      rename: (key) => cur.current.setRenaming(key),
      toggle: (o, only) => {
        const ids = o.text
          ? s()
              .doc.objects.filter((x) => x.text?.group === o.text!.group)
              .map((x) => x.id)
          : [o.id];
        if (only) s().commit((d) => solo(d, ids));
        else setAll(ids, () => ({ visible: !o.visible }));
      },
      fold: (group, folded) => setGroupsFolded([group], folded),
      showGroup: (key, only) => {
        const r = row(key);
        if (r?.kind !== "group") return;
        if (only) s().commit((d) => solo(d, r.ids));
        else setAll(r.ids, () => ({ visible: r.visible !== "all" }));
      },
      menu: (key, at) => {
        const r = row(key);
        if (!r) return;
        at.preventDefault?.();
        // the row's objects become the selection unless they are in it already
        const sel = s().selection;
        if (!r.ids.every((id) => sel.includes(id))) s().select(r.ids);
        const ids = s().selection;
        const doc = s().doc;
        const objs = doc.objects.filter((o) => ids.includes(o.id));
        const into = (g: string | undefined) => () => s().commit((d) => moveToGroup(d, s().selection, g));
        const targets = groupTargets(doc).filter(([g]) => !objs.every((o) => o.group === g) && !(r.kind === "group" && within(doc, g, r.group)));
        const order = r.kind === "object" ? doc.objects.findIndex((o) => o.id === r.o.id) : -1;
        const items: MenuItem[] = [
          ...(r.kind === "group"
            ? ([
                { label: "Rename", run: () => cur.current.setRenaming(key) },
                { label: r.folded ? "Unfold" : "Fold", run: () => setGroupsFolded([r.group], !r.folded) },
                "-",
              ] as MenuItem[])
            : []),
          ...(r.kind === "object"
            ? ([
                {
                  label: "Move earlier",
                  hint: "Sew it underneath the others, lower in the stitch order",
                  run: () => s().moveInOrder(r.o.id, -1),
                  disabled: order <= 0,
                  disabledHint: "It already stitches first",
                },
                {
                  label: "Move later",
                  hint: "Sew it on top of the others, higher in the stitch order",
                  run: () => s().moveInOrder(r.o.id, 1),
                  disabled: order === doc.objects.length - 1,
                  disabledHint: "It already stitches last",
                },
                "-",
              ] as MenuItem[])
            : []),
          {
            label: "Group",
            kbd: `${mod}G`,
            run: groupSelection,
            disabled: ids.length < 2 && r.kind !== "group",
            disabledHint: "Select two or more objects to group them",
          },
          {
            label: "Ungroup",
            kbd: `${mod}⇧G`,
            run: ungroupSelection,
            disabled: !objs.some((o) => o.group),
            disabledHint: "None of the selected objects is in a group",
          },
          {
            label: "Break apart",
            run: breakApartSelection,
            disabled: !objs.length,
            disabledHint: "Select an item to break apart first",
          },
          {
            label: "Move to group",
            disabled: !targets.length && !objs.some((o) => o.group),
            disabledHint: "There's no other group to move it to",
            sub: [
              ...targets.map(([g, name]): MenuItem => ({ label: name, run: into(g) })),
              ...(targets.length ? (["-"] as MenuItem[]) : []),
              {
                label: "Out of every group",
                run: into(undefined),
                disabled: !objs.some((o) => o.group),
                disabledHint: "None of the selected objects is in a group",
              },
            ],
          },
          "-",
          {
            label: "Select same",
            sub: [
              { label: "Colour", run: () => selectSimilar("color") },
              { label: "Stitch type", run: () => selectSimilar("type") },
            ],
          },
          "-",
          ...(r.kind !== "group" && ids.length
            ? ([
                {
                  label: "After it",
                  hint: "Choose how the thread gets to the next object sewn: automatic, trim, jump or sew",
                  sub: linkMenu(lastInOrder(ids)!),
                },
                "-",
              ] as MenuItem[])
            : []),
          { label: "Show only this", run: () => s().commit((d) => solo(d, ids)), hint: "Hides everything else · Alt-click an eye does the same" },
          { label: "Show all", kbd: `${mod}Alt+3`, run: showAll, disabled: doc.objects.every((o) => o.visible), disabledHint: "Everything is shown already" },
          { label: objs.every((o) => o.locked) ? "Unlock" : "Lock", run: () => setAll(ids, () => ({ locked: !objs.every((o) => o.locked) })) },
          "-",
          {
            label: "Delete",
            kbd: "Del",
            run: () => s().deleteSelection(),
            disabled: objs.some((o) => o.locked),
            disabledHint: "Unlock the selection in Layers first — locked objects stay",
          },
        ];
        cur.current.setMenu({ x: at.x, y: at.y, items });
      },
      linkMenu: (id, e) => {
        const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
        cur.current.setMenu({ x: r.left, y: r.bottom + 2, items: linkMenu(id) });
      },
      tie: (ids, end, on) => setAll(ids, (o) => tiesPatch(withTie(tiesOf(o), end, on))),
      stop: (id, on) => s().updateObject(id, { stopAfter: on }),
      issue: (i) => {
        s().set({ outlineTab: "issues" });
        focus({ ids: [i.objId], at: i.at });
      },
      lockGroup: (key) => {
        const r = row(key);
        if (r?.kind === "group") setAll(r.ids, () => ({ locked: r.locked !== "all" }));
      },
      renameGroup: (group, name) => {
        const names = s().doc.groupNames ?? {};
        if ((names[group] ?? "") === name) return;
        const auto = !name || name === groupInfo(s().doc.objects, { ...names, [group]: "" }, s().doc.groupParents).get(group)?.name;
        s().commit((d) => {
          const { [group]: _, ...rest } = d.groupNames ?? {};
          const next = auto ? rest : { ...rest, [group]: name };
          return { ...d, groupNames: Object.keys(next).length ? next : undefined };
        });
      },
      stepGroup: (key, dir) => {
        const ts = siblings(cur.current.rows, key);
        const k = ts.findIndex((r) => r.key === key);
        const r = ts[k];
        const next = ts[k - dir];
        if (!r || !next) return;
        s().commit((d) => ({ ...d, objects: moveBlock(d.objects, r.ids, next.ids, dir > 0 ? "above" : "below") }));
      },
    };
  }
  if (!n)
    return (
      <>
        <div className="text-[length:var(--fs-sm)] leading-normal text-[var(--muted)]" style={{ padding: "var(--sp-3-5)"}}>
          No objects yet. Draw with a tool, import an SVG or embroidery file, or drop a picture to trace or auto-digitize.
        </div>
        <ReferencesList />
      </>
    );
  const dropOf = (key: string) => (drag?.over === key ? drag.at : null);
  const organise = (e: React.MouseEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const run = (f: (d: typeof doc) => { doc: typeof doc; made: number }, what: string) => () => {
      const out = f(s().doc);
      if (!out.made) return s().toast(`Nothing to group — no two loose objects share a ${what}`);
      s().commit(() => out.doc);
      s().toast(`Made ${out.made} group${out.made === 1 ? "" : "s"} by ${what} — the stitch order is unchanged`, "success");
    };
    const groups = [...liveGroups(doc)];
    setMenu({
      x: r.left,
      y: r.bottom + 2,
      items: [
        { label: "Group loose objects by colour", run: run(groupByThread, "colour"), hint: "One group per colour — the stitch order is unchanged" },
        {
          label: "Group loose objects by stitch type",
          run: run(groupByKind, "stitch type"),
          hint: "One group each for fills, satins, lines and lettering — the stitch order is unchanged",
        },
        { label: "Ungroup all", run: () => s().commit((d) => ungroupAll(d)), disabled: !groups.length, disabledHint: "There are no groups yet" },
        "-",
        { label: "Fold all groups", run: () => setGroupsFolded(groups, true), disabled: !groups.length, disabledHint: "There are no groups yet" },
        { label: "Unfold all groups", run: () => setGroupsFolded(groups, false), disabled: !groups.length, disabledHint: "There are no groups yet" },
        "-",
        {
          label: "Select what's listed",
          run: () => s().select([...new Set(rows.flatMap((x) => x.ids))]),
          hint: "Selects every object the search and filter show",
        },
        { label: "Show all", kbd: `${mod}Alt+3`, run: showAll, disabled: doc.objects.every((o) => o.visible), disabledHint: "Everything is shown already" },
        { label: "Unlock all", kbd: `${mod}Alt+2`, run: unlockAll, disabled: !doc.objects.some((o) => o.locked), disabledHint: "Nothing is locked" },
      ],
    });
  };
  return (
    <div onDragOver={(e) => e.preventDefault()}>
      <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--border)] p-2.5">
        <label className="flex h-[calc(var(--sp-unit)*8.5)] min-w-0 flex-[1_1_100%] items-center gap-1.5 rounded-[var(--r-md)] border border-[var(--border-control)] bg-[var(--bg-3)] px-2.5 text-[var(--faint)] transition-colors focus-within:border-[var(--select)] focus-within:shadow-[0_0_0_3px_var(--select-soft)] [&_input]:h-full [&_input]:min-w-0 [&_input]:flex-1 [&_input]:border-0 [&_input]:bg-transparent [&_input]:text-[length:var(--fs-sm)] [&_input]:text-[var(--text)] [&:has(input::placeholder)]:text-[var(--faint)]">
          <Search width={13} height={13} aria-hidden="true" />
          <TextInput
            type="search"
            placeholder="Find layers"
            aria-label="Find layers by name or colour"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setQuery("")}
          />
          {query && (
            <Mini aria-label="Clear the search" onClick={() => setQuery("")}>
              <X width={12} height={12} />
            </Mini>
          )}
        </label>
        <SelectBox value={kind} aria-label="Filter by stitch type" onChange={(e) => setKind(e.target.value as KindFilter)}>
          {KIND_FILTERS.map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </SelectBox>
        <Mini
          title="Organise layers — group by colour or stitch type, fold groups, show or unlock everything"
          aria-label="Organise layers"
          onClick={organise}
        >
          <FolderTree width={14} height={14} />
        </Mini>
      </div>
      {filtering && (
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--accent-soft)] px-3 py-1.5 text-[length:var(--fs-xs)] font-medium text-[var(--accent-text)]">
          {rows.filter((x) => x.kind === "object").length} of {allRows.filter((x) => x.kind === "object").length} rows
          <Btn variant="subtle" size="small" onClick={() => (setQuery(""), setKind("all"))}>
            Clear
          </Btn>
        </div>
      )}
      {menu && <Menu items={menu.items} x={menu.x} y={menu.y} onClose={closeMenu} />}
      {rows.map((r) =>
        r.kind === "group" ? (
          <GroupHeader
            key={r.key}
            r={r}
            sel={tri(r.ids.filter((id) => selected.has(id)).length, r.ids.length)}
            colors={r.threads.map((t) => colors.get(t) ?? cssToken("--muted", "#222"))}
            drop={dropOf(r.key)}
            renaming={renaming === r.key}
            first={siblings(rows, r.key)[0] === r}
            last={siblings(rows, r.key).at(-1) === r}
            ctl={ctl.current!}
          />
        ) : (
          <LayerRow
            key={r.key}
            o={r.o}
            rowKey={r.key}
            ids={r.ids}
            sew={sewOf(r)}
            detailed={detailed}
            tiesOn={doc.machine.ties}
            i={r.i}
            n={n}
            sel={selected.has(r.o.id)}
            color={colors.get(r.o.thread) ?? cssToken("--muted", "#222")}
            drop={dropOf(r.key)}
            renaming={renaming === r.key}
            depth={r.depth}
            ctl={ctl.current!}
          />
        ),
      )}
      <ReferencesList />
    </div>
  );
}

const tri = (k: number, n: number) => (k === n ? "all" : k ? "some" : "none");

/** On at every one, off at every one, or mixed (null). */
const allSome = (on: boolean[]) => (on.every(Boolean) ? true : on.some(Boolean) ? null : false);

/**
 * What each object row sews (see RowSewing): the same object while nothing in
 * it changes, so the memoised rows only re-render when their own sewing does.
 * The stitches and connections, with the sewing details on, come from the plan
 * of this very document, else the last ones known (by object id) while it is planned.
 */
function useRowSewing(detailed: boolean): (r: ObjectRow) => RowSewing {
  const doc = useStore((s) => s.doc);
  const plan = useStore((s) => s.plan);
  const exact = planOf.get(doc);
  const known = useRef<Map<string, ObjectSewing> | null>(null);
  const byId = useMemo(() => (!detailed ? null : exact ? (known.current = sewingById(doc, exact)) : known.current), [detailed, doc, exact]);
  // the same issues the Issues tab lists
  const issues = useMemo(() => new Map(computeIssues(doc, plan).flatMap((i) => (i.id === linkIssueId(i.objId) ? [[i.objId, i] as const] : []))), [doc, plan]);
  const index = useMemo(() => new Map(doc.objects.map((o, i) => [o.id, i])), [doc.objects]);
  const cache = useRef(new Map<string, RowSewing>());
  if (cache.current.size > 2 * doc.objects.length + 100) cache.current.clear();
  return (r) => {
    const objs = r.ids.flatMap((id) => {
      const i = index.get(id);
      return i === undefined ? [] : [doc.objects[i]];
    });
    const last = objs.reduce((a, b) => (index.get(b.id)! > index.get(a.id)! ? b : a), r.o);
    const counts = byId && r.ids.map((id) => byId.get(id)?.stitches);
    const stitches = counts && !counts.includes(undefined) ? counts.reduce((a, b) => a! + b!, 0) : undefined;
    const next: RowSewing = {
      last: last.id,
      name: r.o.text ? `“${r.o.text.content.split("\n")[0]}”` : r.o.name,
      choice: linkChoiceOf(last),
      stopAfter: last.stopAfter,
      tieIn: allSome(objs.map((o) => hasTie(tiesOf(o), "start"))),
      tieOut: allSome(objs.map((o) => hasTie(tiesOf(o), "end"))),
      issue: issues.get(last.id),
      stitches,
      covered: stitches === 0 && !!byId && r.ids.every((id) => byId.get(id)?.covered),
      conn: byId?.get(last.id)?.after,
    };
    const prev = cache.current.get(r.key);
    if (prev && shallow(prev, next)) return prev;
    cache.current.set(r.key, next);
    return next;
  };
}

/** The group a row sits in (none at the top level). */
const containerOf = (r: LayerListRow) => (r.kind === "group" ? r.parent : r.member);

/** The rows next to `key` in the same group, top first. */
function siblings(rows: LayerListRow[], key: string): LayerListRow[] {
  const r = rows.find((x) => x.key === key);
  if (!r) return [];
  const c = containerOf(r);
  return rows.filter((x) => containerOf(x) === c);
}

/** Reference pictures: under the stitch layers (they are never stitched). */
function ReferencesList() {
  const refs = useStore((s) => s.doc.references) ?? [];
  const refEdit = useStore((s) => s.refEdit);
  const add = async () => {
    const f = await openFile([{ name: "Pictures", extensions: ["png", "jpg", "jpeg", "webp", "bmp", "gif"] }]);
    if (f) await addReference(f.name, f.bytes);
  };
  return (
    <div className="mt-1.5 border-t border-[var(--border)]">
      <div className="flex items-center justify-between pb-1 pl-2.5 pr-2 pt-2 text-[length:var(--fs-xs)] font-semibold uppercase tracking-[var(--track-caps-wide)] text-[var(--muted)]">
        <span title="Reference pictures sit under the stitch layers for tracing and are never stitched">References</span>
        <Mini title="Add a picture to trace (or drop or paste one onto the canvas)" onClick={add}>
          <ImagePlus width={14} height={14} />
        </Mini>
      </div>
      {!refs.length && (
        <div className="px-2.5 pb-2.5 pt-0.5 text-[length:var(--fs-sm)] leading-normal text-[var(--muted)]">
          No reference pictures yet. Drop or paste a picture on the canvas to trace over it — references are never stitched.
        </div>
      )}
      {[...refs].reverse().map((r, idx, list) => (
        <div
          key={r.id}
          className={`group grid grid-cols-[28px_minmax(0,1fr)_auto_22px_22px_22px_22px_22px_22px] items-center gap-1 px-1 py-1 text-[length:var(--fs-sm)] transition-colors hover:bg-[var(--bg-2)] ${refEdit === r.id ? "bg-[var(--accent-soft)]" : ""}`}
          onDoubleClick={() => !r.locked && useStore.getState().set({ refEdit: r.id })}
          title={r.locked ? `${r.name} · locked — unlock it to adjust it on the canvas` : `${r.name} · double-click to adjust it on the canvas`}
        >
          <img className="size-[calc(var(--sp-unit)*7)] rounded-[var(--r-sm)] border border-[var(--border-strong)] bg-[var(--bg-3)] object-cover" src={r.src} alt="" />
          <span className={`min-w-0 truncate text-[length:var(--fs-sm)] ${refEdit === r.id ? "font-semibold text-[var(--accent-text)]" : "font-medium"} ${r.visible ? "" : "opacity-45"}`}>{r.name}</span>
          <span className="whitespace-nowrap text-[length:var(--fs-sm)] tabular-nums text-[var(--muted)]" title="Picture opacity">
            {Math.round(r.opacity * 100)}%
          </span>
          <Mini
            variant={refEdit === r.id ? "primary" : "transparent"}
            title={
              r.locked
                ? "Unlock the picture first to adjust it on the canvas"
                : refEdit === r.id
                  ? "Finish adjusting on the canvas"
                  : "Move, scale or rotate this picture on the canvas"
            }
            disabled={r.locked}
            onClick={() => useStore.getState().set({ refEdit: refEdit === r.id ? null : r.id })}
          >
            <Move width={13} height={13} />
          </Mini>
          <Mini
            title={r.locked ? "Unlock the picture so it can be moved or scaled" : "Lock the picture in place so it isn't nudged while tracing"}
            onClick={() => updateReference(r.id, { locked: !r.locked })}
          >
            {r.locked ? <Lock width={13} height={13} /> : <Unlock width={13} height={13} />}
          </Mini>
          <Mini
            title={r.visible ? "Hide the reference picture" : "Show the reference picture"}
            onClick={() => updateReference(r.id, { visible: !r.visible })}
          >
            {r.visible ? <Eye width={14} height={14} /> : <EyeOff width={14} height={14} />}
          </Mini>
          <Mini
            title={idx === 0 ? "Already above all other reference pictures" : "Bring the picture forward (drawn above other references)"}
            onClick={() => moveReference(r.id, 1)}
          >
            <ChevronUp width={14} height={14} />
          </Mini>
          <Mini
            title={idx === list.length - 1 ? "Already behind all other reference pictures" : "Send the picture back (drawn behind other references)"}
            onClick={() => moveReference(r.id, -1)}
          >
            <ChevronDown width={14} height={14} />
          </Mini>
          <Mini title="Remove the reference picture from this design" onClick={() => removeReference(r.id)}>
            <Trash2 width={13} height={13} />
          </Mini>
        </div>
      ))}
    </div>
  );
}
