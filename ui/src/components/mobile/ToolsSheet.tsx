// The tools drawer: the rail collapsed into the tool button beside the zoom
// pill. Every kind of work has a named tile here; a kind with alternatives
// opens its own level, so Pen, Curve and Freehand are a tap each instead of a
// long press on a button. The tiles read the same tool table the command palette and the
// options bar use.
import { ChevronLeft, ChevronRight, Import, X } from "lucide-react";
import { useEffect, useRef, type ReactNode, type Ref } from "react";
import { TOOL_ICONS } from "../../icons/toolIcons";
import { Digitize } from "../../icons/stitch";
import { importFile } from "../../lib/actions";
import { useScrollHint } from "../../lib/useScrollHint";
import { useStore } from "../../store";
import type { Tool } from "../../types";
import { trapTab, useModalFocus } from "../ui";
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
      className="msheet mtools"
      role="dialog"
      aria-modal="true"
      aria-label={here ? here.label : "Tools"}
      tabIndex={-1}
      onKeyDown={(e) => trapTab(e, sheet.current)}
    >
      <div className="msheet-head">
        <button className="mbtn" onClick={() => (here ? onGroup(null) : onClose())} aria-label={here ? "Back to every tool" : "Close"}>
          {here ? <ChevronLeft size={19} /> : <X size={18} />}
        </button>
        <b className="msheet-title">{here ? here.label : "Tools"}</b>
        <span className="mstat">{here ? `${here.tools.length} tools` : `${TOOL_GROUPS.length} kinds`}</span>
      </div>
      <div className="msheet-scroll" ref={attach} role={here ? "radiogroup" : undefined} aria-label={here ? here.label : undefined}>
        {here ? (
          here.tools.map((t, i) => {
            const Icon = TOOL_ICONS[t];
            const on = tool === t;
            return (
              <ToolRow
                key={t}
                buttonRef={i === 0 ? first : undefined}
                icon={<Icon size={19} />}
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
          <div className="mtool-grid">
            {TOOL_GROUPS.map((g, i) => {
              const active = g.tools.includes(tool);
              const multi = g.tools.length > 1;
              const Icon = TOOL_ICONS[active ? tool : g.tools[0]];
              return (
                <button
                  key={g.id}
                  ref={i === 0 ? first : undefined}
                  className={`mtool-card${active ? " on" : ""}`}
                  aria-current={active ? "true" : undefined}
                  title={`${g.label} — ${active && multi ? `${TOOL_INFO[tool].label} in hand` : g.hint}`}
                  onClick={() => (multi ? onGroup(g.id) : pick(g.tools[0]))}
                >
                  <span className="mtool-card-top">
                    <span className="mtool-card-ico" aria-hidden="true">
                      <Icon size={21} />
                    </span>
                    {multi ? (
                      <ChevronRight size={16} className="mtool-card-arrow" aria-hidden="true" />
                    ) : active ? (
                      <span className="mtool-card-check">
                        <Mark checked />
                      </span>
                    ) : null}
                  </span>
                  <span className="mtool-card-label">{g.label}</span>
                  <span className="mtool-card-hint">{active && multi ? `${TOOL_INFO[tool].label} in hand` : g.hint}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
      <div className="msheet-foot">
        <button className="mchip" onClick={() => open(() => void importFile())} title="Import SVG artwork, an embroidery file or a picture">
          <Import size={15} /> Import
        </button>
        <button
          className="mchip"
          onClick={() => open(() => useStore.getState().setDialog("digitize"))}
          title="Auto-digitize a picture into embroidery stitches"
        >
          <Digitize size={16} /> Auto-digitize
        </button>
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
  return (
    <button
      ref={buttonRef}
      role={role}
      aria-checked={role ? checked : undefined}
      aria-current={current ? "true" : undefined}
      className={`mitem${on ? " on" : ""}`}
      title={`${label} — ${hint}`}
      onClick={onClick}
    >
      <span className="mtool-ico">{icon}</span>
      <span className="mitem-label">
        <span className="mitem-name">{label}</span>
        <small>{hint}</small>
      </span>
      {right}
    </button>
  );
}
