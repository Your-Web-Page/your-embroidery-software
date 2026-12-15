// The tools drawer: the rail collapsed into the tool button beside the zoom
// pill. Every kind of work has a named tile here; a kind with alternatives
// opens its own level, so Pen, Curve and Freehand are a tap each instead of a
// long press on a button. The tiles read the same tool table the command palette and the
// options bar use.
import { ChevronLeft, ChevronRight, FileArrowDown as Import, Xmark as X } from "@gravity-ui/icons";
import { Button } from "@heroui/react";
import { useEffect, useRef, type ReactNode, type Ref } from "react";
import { TOOL_ICONS } from "../../icons/toolIcons";
import { Digitize } from "../../icons/stitch";
import { importFile } from "../../lib/actions";
import { useScrollHint } from "../../lib/useScrollHint";
import { useStore } from "../../store";
import type { Tool } from "../../types";
import { Btn, trapTab, useModalFocus } from "../ui";
import { Mark } from "./Mark";
import { TOOL_GROUPS, TOOL_INFO } from "./tools";

export function ToolsSheet({ group, onGroup, onClose }: { group: string | null; onGroup: (next: string | null) => void; onClose: () => void }) {
  const tool = useStore((s) => s.tool);
  const attach = useScrollHint<HTMLDivElement>();
  const here = TOOL_GROUPS.find((g) => g.id === group) ?? null;
  const first = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  useModalFocus(sheet);

  // Escape steps out of a group before it closes the drawer
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (here) onGroup(null);
      else onClose();
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [here, onGroup, onClose]);

  // A level change replaces the button that had the focus. Keep the focus in
  // the drawer, so Tab cannot reach the canvas behind the scrim.
  useEffect(() => {
    if (sheet.current && !sheet.current.contains(document.activeElement)) sheet.current.focus({ preventScroll: true });
  }, [here]);

  // a mouse can start on the first row; a phone should not scroll to a focus
  useEffect(() => {
    if (window.matchMedia?.("(hover: hover) and (pointer: fine)").matches) first.current?.focus();
  }, [here]);

  const pick = (id: Tool) => {
    useStore.getState().setTool(id);
    onClose();
  };

  const open = (then: () => void) => {
    onClose();
    // the drawer closes first, so a dialog opens over the canvas, not over it
    setTimeout(then, 0);
  };

  return (
    <div
      ref={sheet}
      className="fixed inset-x-0 bottom-0 z-[var(--z-menu)] flex max-h-[78dvh] w-full flex-col rounded-t-[var(--r-lg)] border-t border-[var(--border)] bg-[var(--panel)] pb-[env(safe-area-inset-bottom)] shadow-[var(--shadow)] focus:outline-none"
      role="dialog"
      aria-modal="true"
      aria-label={here ? here.label : "Tools"}
      tabIndex={-1}
      onKeyDown={(e) => trapTab(e, sheet.current)}
    >
      <div className="flex min-h-12 flex-none items-center gap-2 border-b border-[var(--border)] px-2">
        <Btn variant="subtle" size="small" iconOnly className="size-10 shrink-0" onClick={() => (here ? onGroup(null) : onClose())} aria-label={here ? "Back to every tool" : "Close"} title={here ? "Back to every tool" : "Close"}>
          {here ? <ChevronLeft width={19} height={19} /> : <X width={18} height={18} />}
        </Btn>
        <b className="min-w-0 flex-1 truncate [font-family:var(--display)] text-lg font-semibold">{here ? here.label : "Tools"}</b>
        <span className="text-xs text-muted">{here ? `${here.tools.length} tools` : `${TOOL_GROUPS.length} kinds`}</span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain p-2" ref={attach} role={here ? "radiogroup" : undefined} aria-label={here ? here.label : undefined}>
        {here ? (
          here.tools.map((t, i) => {
            const Icon = TOOL_ICONS[t];
            const on = tool === t;
            return (
              <ToolRow
                key={t}
                buttonRef={i === 0 ? first : undefined}
                icon={<Icon width={19} height={19} />}
                label={TOOL_INFO[t].label}
                hint={TOOL_INFO[t].hint}
                on={on}
                role="radio"
                checked={on}
                onClick={() => pick(t)}
                right={on ? <Mark checked /> : undefined}
              />
            );
          })
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {TOOL_GROUPS.map((g, i) => {
              const active = g.tools.includes(tool);
              const multi = g.tools.length > 1;
              const Icon = TOOL_ICONS[active ? tool : g.tools[0]];
              const cardTitle = { "data-tip": `${g.label} — ${active && multi ? `${TOOL_INFO[tool].label} in hand` : g.hint}` };
              return (
                <Button
                  key={g.id}
                  ref={i === 0 ? first : undefined}
                  variant={active ? "secondary" : "ghost"}
                  className="flex h-full min-h-[calc(var(--sp-unit)*23)] w-full shrink-0 flex-col items-start gap-2 whitespace-normal rounded-[var(--r-lg)] border border-[var(--border)] bg-[var(--bg-3)] p-2.5 text-left text-[var(--text)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-2)]"
                  aria-current={active ? "true" : undefined}
                  {...cardTitle}
                  onClick={() => (multi ? onGroup(g.id) : pick(g.tools[0]))}
                >
                  <span className="flex w-full items-center justify-between">
                    <span className="inline-flex size-9 items-center justify-center rounded-[var(--r-lg)] bg-default-100" aria-hidden="true">
                      <Icon width={21} height={21} />
                    </span>
                    {multi ? (
                      <ChevronRight width={16} height={16} className="ml-auto shrink-0" aria-hidden="true" />
                    ) : active ? (
                      <span className="inline-flex size-5 items-center justify-center">
                        <Mark checked />
                      </span>
                    ) : null}
                  </span>
                  <span className="font-semibold">{g.label}</span>
                  <span className="text-xs text-muted">{active && multi ? `${TOOL_INFO[tool].label} in hand` : g.hint}</span>
                </Button>
              );
            })}
          </div>
        )}
      </div>
      <div className="grid flex-none grid-cols-2 gap-1.5 border-t border-[var(--border)] p-2">
        <Btn variant="secondary" size="small" className="shrink-0" onClick={() => open(() => void importFile())} title="Import SVG artwork, an embroidery file or a picture">
          <Import width={15} height={15} /> Import
        </Btn>
        <Btn
          variant="secondary"
          size="small"
          className="shrink-0"
          onClick={() => open(() => useStore.getState().setDialog("digitize"))}
          title="Auto-digitize a picture into embroidery stitches"
        >
          <Digitize width={16} height={16} /> Auto-digitize
        </Btn>
      </div>
    </div>
  );
}

/** One row inside a tool group. */
function ToolRow({
  icon,
  label,
  hint,
  on,
  right,
  onClick,
  buttonRef,
  role,
  checked,
  current,
}: {
  icon: ReactNode;
  label: string;
  hint: string;
  on: boolean;
  right?: ReactNode;
  onClick: () => void;
  buttonRef?: Ref<HTMLButtonElement>;
  role?: "radio";
  checked?: boolean;
  current?: boolean;
}) {
  const extra = {
    role,
    "aria-checked": role ? checked : undefined,
    "aria-current": current ? ("true" as const) : undefined,
    "data-tip": `${label} — ${hint}`,
  };
  return (
    <Button
      ref={buttonRef}
      variant={on ? "secondary" : "ghost"}
      className="flex h-auto min-h-14 w-full shrink-0 items-center justify-start gap-3 whitespace-normal px-3 py-2 text-left"
      {...extra}
      onClick={onClick}
    >
      <span className="inline-flex size-5 shrink-0 items-center justify-center">{icon}</span>
      <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5 text-left">
        <span className="text-sm font-medium">{label}</span>
        <small className="text-xs text-muted">{hint}</small>
      </span>
      {right}
    </Button>
  );
}
