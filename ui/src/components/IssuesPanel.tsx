// The Issues panel: what could go wrong on the machine, located on the
// canvas, with one-click fixes (lib/issues.ts finds them).

import { CircleInfo as Info, OctagonXmark as OctagonAlert, Shapes3 as Shapes, Text as Type, TriangleExclamation as TriangleAlert } from "@gravity-ui/icons";
import type { IconType } from "../icons/iconTypes";
import { DensityMap, Hoop, StitchFill, StitchRunning, StitchSatin } from "../icons/stitch";
import { cleanupCandidates, cleanupDocument, DEFAULT_CLEANUP } from "../lib/shapeCheck";
import { issueCount, issuesOrError, type Issue } from "../lib/issues";
import { pruneGroups } from "../lib/layerRows";
import { useStore } from "../store";
import { focus } from "../lib/focus";
import { useEffect, useMemo, useRef, useState } from "react";
import { Btn } from "./ui";

/** How bad an issue is: a shape of its own per level (never colour alone). */
const SEVERITY: Record<Issue["level"], IconType> = { error: OctagonAlert, warning: TriangleAlert, info: Info };

/** What an issue is about, by its title. */
function IssueTopic({ title }: { title: string }) {
  const Icon: IconType | null = /hoop/i.test(title)
    ? Hoop
    : /satin|zig-zag/i.test(title)
      ? StitchSatin
      : /dense/i.test(title)
        ? DensityMap
        : /fill|rows/i.test(title)
          ? StitchFill
          : /running|long stitch|outline/i.test(title)
            ? StitchRunning
            : /lettering/i.test(title)
              ? Type
              : /shape|self-inters|open|tiny/i.test(title)
                ? Shapes
                : null;
  return Icon ? <Icon width={12} height={12} className="mr-[var(--sp-1)] shrink-0 align-[-1px] opacity-60" aria-hidden /> : null;
}

function SeverityIcon({ level }: { level: Issue["level"] }) {
  const Icon = SEVERITY[level];
  const color = level === "error" ? "text-[var(--danger-text)]" : level === "warning" ? "text-[var(--warning-text)]" : "text-[var(--info-text)]";
  return <Icon width={14} height={14} className={color} aria-label={level} />;
}

export function IssuesPanel() {
  const doc = useStore((s) => s.doc);
  const plan = useStore((s) => s.plan);
  const selection = useStore((s) => s.selection);
  const { issues, error } = useMemo(() => issuesOrError(doc, plan), [doc, plan]);
  // the issues of the selected objects light up, the first comes into view (a warning clicked in Layers lands here)
  const list = useRef<HTMLDivElement>(null);
  // the row clicked in the list itself: an object can have several issues, and
  // only the one picked lights up (otherwise picking one lights up its twins)
  const [picked, setPicked] = useState<{ id: string; for: string } | null>(null);
  useEffect(() => {
    list.current?.querySelector('[data-issue-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [selection, picked]);
  const tiny = useMemo(() => cleanupCandidates(doc), [doc]);
  if (error)
    return (
      <div className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]" role="alert" style={{ padding: "var(--sp-3-5)"}}>
        The design checks could not run on this file: {error}. Your design and the canvas keep working — undo the last change, or save and open it again.
      </div>
    );
  const cleanup = tiny.length ? (
    <div className="mx-[var(--sp-2-5)] my-[var(--sp-2)] flex items-center gap-[var(--sp-2)] rounded-[var(--r-md)] bg-[color-mix(in_srgb,var(--accent)_7%,transparent)] px-[var(--sp-2-5)] py-[var(--sp-2)] text-[length:var(--fs-sm)]">
      <span className="flex-1">
        <b>{tiny.length}</b> tiny or empty object{tiny.length > 1 ? "s" : ""} (fills under {DEFAULT_CLEANUP.minFillArea} mm², lines under{" "}
        {DEFAULT_CLEANUP.minLength} mm)
      </span>
      <Btn
        size="small"
        title="Remove all tiny or empty objects in one step — they sew as lumps or not at all (Undo brings them back)"
        onClick={() => {
          const s = useStore.getState();
          const n = cleanupDocument(s.commit, s.doc);
          s.toast(`Removed ${n} tiny or empty object${n === 1 ? "" : "s"}`);
        }}
      >
        Clean up
      </Btn>
    </div>
  ) : null;
  if (!issues.length)
    return (
      cleanup ?? (
        <div className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]" style={{ padding: "var(--sp-3-5)"}}>
          No problems found. Any stitching warnings appear here and as markers on the canvas while this tab is open.
        </div>
      )
    );
  const selected = new Set(selection);
  // the objects a click selects; while the selection is still those, only the
  // row that was clicked stays lit
  const rowSelected = (i: Issue) => (picked && picked.for === selection.join() ? picked.id === i.id : selected.has(i.objId));
  const locate = (i: Issue) => {
    const ids = i.objId ? [i.objId] : [];
    setPicked({ id: i.id, for: ids.join() });
    focus({ ids: ids.length ? ids : undefined, at: i.at });
  };
  return (
    <div ref={list}>
      {cleanup}
      {issues.map((i) => {
        const o = doc.objects.find((x) => x.id === i.objId);
        return (
          <div
            key={i.id}
            className={`mx-[var(--sp-2)] my-[var(--sp-1-5)] grid cursor-pointer grid-cols-[16px_minmax(0,1fr)_auto] items-start gap-[var(--sp-2)] rounded-[var(--r-md)] border px-[var(--sp-3)] py-[var(--sp-2-5)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--select)] ${
              rowSelected(i)
                ? "border-[var(--text)] bg-[var(--accent-soft)]"
                : "border-[var(--border-strong)] bg-[var(--bg-3)] hover:border-[var(--text)] hover:bg-[var(--bg-2)]"
            }`}
            data-issue-selected={rowSelected(i) ? "true" : undefined}
            role="button"
            tabIndex={0}
            onClick={() => locate(i)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                locate(i);
              }
            }}
            title={o ? "Click to select the object and centre this problem on the canvas" : "Click to centre this problem on the canvas"}
          >
            <SeverityIcon level={i.level} />
            <div>
              <b className="block text-[length:var(--fs-sm)] font-semibold">
                <IssueTopic title={i.title} />
                {i.title}
              </b>
              <span className="block whitespace-normal text-[length:var(--fs-xs)] tabular-nums leading-[var(--lh-copy)] text-[var(--muted)] [overflow-wrap:anywhere]">
                {o ? `${o.name} · ` : ""}
                {i.detail}
              </span>
            </div>
            {i.fix && (o || i.fix.doc) && (
              <Btn
                size="small"
                title={`Apply the suggested fix: ${i.fix.label}`}
                onClick={(e) => {
                  e.stopPropagation();
                  const { apply, scope, doc: whole } = i.fix!;
                  // a fix may remove the object (null)
                  useStore.getState().commit((d) =>
                    whole
                      ? whole(d)
                      : pruneGroups({
                          ...d,
                          objects: d.objects.flatMap((x) => {
                            if (!apply || !(scope ? scope(x) : x.id === o?.id)) return [x];
                            const y = apply(x);
                            return y ? [y] : [];
                          }),
                        }),
                  );
                }}
              >
                {i.fix.label}
              </Btn>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Issues worth a badge on the tab (warnings and errors). */
export function useIssueCount() {
  return useStore((s) => issueCount(s.doc, s.plan));
}
