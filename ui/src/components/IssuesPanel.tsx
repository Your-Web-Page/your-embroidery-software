// The Issues panel: what could go wrong on the machine, located on the
// canvas, with one-click fixes (lib/issues.ts finds them).

import { CircleInfo as Info, OctagonXmark as OctagonAlert, Shapes3 as Shapes, Text as Type, TriangleExclamation as TriangleAlert } from "@gravity-ui/icons";
import { Alert, Button, Card } from "@heroui/react";
import type { IconType } from "../icons/iconTypes";
import { DensityMap, Hoop, StitchFill, StitchRunning, StitchSatin } from "../icons/stitch";
import { cleanupCandidates, cleanupDocument, DEFAULT_CLEANUP } from "../lib/shapeCheck";
import { issueCount, issuesOrError, type Issue } from "../lib/issues";
import { pruneGroups } from "../lib/layerRows";
import { useStore } from "../store";
import { focus } from "../lib/focus";
import { useEffect, useMemo, useRef, useState } from "react";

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
  return Icon ? (
    <span className="inline-flex shrink-0 items-center [&_svg]:m-0 [&_svg]:size-3" aria-hidden>
      <Icon width={12} height={12} className="opacity-65" />
    </span>
  ) : null;
}

function SeverityIcon({ level }: { level: Issue["level"] }) {
  const Icon = SEVERITY[level];
  const color = level === "error" ? "text-[var(--danger-text)]" : level === "warning" ? "text-[var(--warning-text)]" : "text-[var(--info-text)]";
  return (
    <span className="mt-0.5 inline-flex shrink-0 items-center [&_svg]:m-0 [&_svg]:size-3.5">
      <Icon width={14} height={14} className={color} aria-label={level} />
    </span>
  );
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
      <div className="p-2.5">
        <Alert status="danger">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description className="text-xs leading-relaxed">
              The design checks could not run on this file: {error}. Your design and the canvas keep working — undo the last change, or save and open it again.
            </Alert.Description>
          </Alert.Content>
        </Alert>
      </div>
    );
  const cleanup = tiny.length ? (
    <div className="p-2 pb-1">
      <Alert status="accent" className="items-center gap-2 p-2.5">
        <Alert.Content>
          <Alert.Description className="text-xs leading-normal text-foreground">
            <b>{tiny.length}</b> tiny or empty object{tiny.length > 1 ? "s" : ""} (fills under {DEFAULT_CLEANUP.minFillArea} mm², lines under{" "}
            {DEFAULT_CLEANUP.minLength} mm)
          </Alert.Description>
        </Alert.Content>
        <Button
          size="sm"
          variant="secondary"
          className="shrink-0"
          data-tip="Remove all tiny or empty objects in one step — they sew as lumps or not at all (Undo brings them back)"
          onPress={() => {
            const s = useStore.getState();
            const n = cleanupDocument(s.commit, s.doc);
            s.toast(`Removed ${n} tiny or empty object${n === 1 ? "" : "s"}`);
          }}
        >
          Clean up
        </Button>
      </Alert>
    </div>
  ) : null;
  if (!issues.length)
    return (
      cleanup ?? (
        <div className="p-3.5 text-sm leading-relaxed text-muted">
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
    <div ref={list} className="flex flex-col gap-1.5 p-2">
      {cleanup}
      {issues.map((i) => {
        const o = doc.objects.find((x) => x.id === i.objId);
        const active = rowSelected(i);
        return (
          <Card
            key={i.id}
            variant="secondary"
            className={`flex-col items-stretch gap-2 border p-2.5 ${active ? "border-accent bg-accent-soft" : "border-border"}`}
            data-issue-selected={active ? "true" : undefined}
          >
            <Button
              variant="ghost"
              size="sm"
              className="h-auto w-full min-w-0 items-start justify-start gap-2 whitespace-normal p-0 text-left [&_svg]:m-0"
              onPress={() => locate(i)}
              data-tip={o ? "Click to select the object and centre this problem on the canvas" : "Click to centre this problem on the canvas"}
            >
              <SeverityIcon level={i.level} />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <IssueTopic title={i.title} />
                  <span className="min-w-0 flex-1">{i.title}</span>
                </span>
                <span className="block whitespace-normal text-xs tabular-nums leading-relaxed text-muted [overflow-wrap:anywhere]">
                  {o ? `${o.name} · ` : ""}
                  {i.detail}
                </span>
              </span>
            </Button>
            {i.fix && (o || i.fix.doc) && (
              <div className="flex items-center justify-end">
                <Button
                  size="sm"
                  variant="secondary"
                  data-tip={`Apply the suggested fix: ${i.fix.label}`}
                  onPress={() => {
                    const { apply, scope, doc: whole } = i.fix!;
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
                </Button>
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
}

/** Issues worth a badge on the tab (warnings and errors). */
export function useIssueCount() {
  return useStore((s) => issueCount(s.doc, s.plan));
}
