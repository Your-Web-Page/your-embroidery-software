// The Issues panel: what could go wrong on the machine, located on the
// canvas, with one-click fixes (lib/issues.ts finds them).

import { Info, OctagonAlert, Shapes, TriangleAlert, type LucideIcon, Type } from "lucide-react";
import { DensityMap, Hoop, StitchFill, StitchRunning, StitchSatin } from "../icons/stitch";
import { cleanupCandidates, cleanupDocument, DEFAULT_CLEANUP } from "../lib/shapeCheck";
import { issueCount, issuesOrError, type Issue } from "../lib/issues";
import { pruneGroups } from "../lib/layerRows";
import { useStore } from "../store";
import { focus } from "../lib/focus";
import { useEffect, useMemo, useRef, useState } from "react";
import { Btn } from "./ui";

/** How bad an issue is: a shape of its own per level (never colour alone). */
const SEVERITY: Record<Issue["level"], LucideIcon> = { error: OctagonAlert, warning: TriangleAlert, info: Info };

/** What an issue is about, by its title. */
function IssueTopic({ title }: { title: string }) {
  const Icon: LucideIcon | null = /hoop/i.test(title)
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
  return Icon ? <Icon size={12} className="issue-topic" aria-hidden /> : null;
}

function SeverityIcon({ level }: { level: Issue["level"] }) {
  const Icon = SEVERITY[level];
  return <Icon size={14} className={`lvl-${level}`} aria-label={level} />;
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
    list.current?.querySelector(".issue.sel")?.scrollIntoView({ block: "nearest" });
  }, [selection, picked]);
  const tiny = useMemo(() => cleanupCandidates(doc), [doc]);
  if (error)
    return (
      <div className="hint" role="alert" style={{ padding: 14 }}>
        The design checks could not run on this file: {error}. Your design and the canvas keep working — undo the last change, or save and open it again.
      </div>
    );
  const cleanup = tiny.length ? (
    <div className="issue-cleanup">
      <span>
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
        <div className="hint" style={{ padding: 14 }}>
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
            className={`issue ${rowSelected(i) ? "sel" : ""}`}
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
              <b>
                <IssueTopic title={i.title} />
                {i.title}
              </b>
              <span className="stat">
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
