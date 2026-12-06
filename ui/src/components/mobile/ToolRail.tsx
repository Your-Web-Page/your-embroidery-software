// The workspace's left edge: every drawing tool as a square target under the
// thumb, the way a photo editor keeps its tools beside the canvas. A kind of
// work with alternatives (drawing, shapes) shows the tool in hand and opens
// the others on a hold, or from the small corner mark. More tools sits pinned
// in the foot, so the five less-used tools are one tap away even when the rail
// is short. The foot also holds the actions that begin a design — import and
// auto-digitize. Thread colours are on the task bar's Colour panel.
import { Import, MoreHorizontal, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { TOOL_ICONS } from "../../icons/toolIcons";
import { Digitize } from "../../icons/stitch";
import { importFile } from "../../lib/actions";
import { useAndroidBack } from "../../lib/androidBack";
import { useScrollHint } from "../../lib/useScrollHint";
import { useStore } from "../../store";
import { activeOf, MORE_TOOLS, RAIL, RAIL_GROUPS, TOOL_INFO } from "./tools";

interface Flyout {
  id: string;
  x: number;
  y: number;
}

export function ToolRail() {
  const tool = useStore((s) => s.tool);
  const dialog = useStore((s) => s.dialog);
  const [flyout, setFlyout] = useState<Flyout | null>(null);
  const attach = useScrollHint<HTMLDivElement>();
  const group = flyout ? (flyout.id === MORE_TOOLS.id ? MORE_TOOLS : RAIL_GROUPS[flyout.id]) : null;
  const opener = useRef<HTMLElement | null>(null);

  /** Close the menu, and put focus back on the button it came from. */
  const closeFlyout = useCallback((restoreFocus = true) => {
    setFlyout(null);
    const el = opener.current;
    opener.current = null;
    if (restoreFocus && el) window.setTimeout(() => el.focus(), 0);
  }, []);

  // a change of tool settles the flyout; Escape closes it and returns focus
  useEffect(() => setFlyout(null), [tool]);
  useEffect(() => {
    if (!flyout) return;
    // a menu opens on its first item, so a keyboard never starts at the scrim
    document.querySelector<HTMLElement>(".mflyout .mflyout-item")?.focus();
    const k = (e: KeyboardEvent) => e.key === "Escape" && closeFlyout();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [flyout, closeFlyout]);
  // Android's Back closes the tool list before anything under it
  useAndroidBack(() => closeFlyout(), flyout !== null);
  // a dialog opens over everything; the tool list steps aside for its own focus
  useEffect(() => {
    if (dialog) closeFlyout(false);
  }, [dialog, closeFlyout]);

  const openFlyout = (id: string, el: HTMLElement) => {
    opener.current = el;
    const next = id === MORE_TOOLS.id ? MORE_TOOLS : RAIL_GROUPS[id];
    const r = el.getBoundingClientRect();
    // keep the list off the task bar, even from a scrolled rail; a long list
    // scrolls inside the flyout rather than running past the window
    const height = Math.min(72 + next.tools.length * 62, window.innerHeight - 86);
    setFlyout({ id, x: r.right + 6, y: Math.max(8, Math.min(r.top, window.innerHeight - height - 69)) });
  };

  return (
    <nav className="mrail" aria-label="Tools">
      <div className="mrail-list" ref={attach}>
        {RAIL.map((id, i) =>
          id === "-" ? <span className="mrail-sep" key={`sep-${i}`} aria-hidden /> : <RailButton key={id} id={id} onOpen={openFlyout} />,
        )}
      </div>
      <div className="mrail-foot">
        <button className="mrail-action" aria-label="Import" title="Import SVG artwork, an embroidery file or a picture" onClick={() => void importFile()}>
          <Import size={19} />
        </button>
        <button
          className="mrail-action"
          aria-label="Auto-digitize"
          title="Auto-digitize a picture into embroidery stitches"
          onClick={() => useStore.getState().setDialog("digitize")}
        >
          <Digitize size={20} />
        </button>
        <MoreButton open={flyout?.id === "more"} onOpen={openFlyout} />
      </div>
      {group && (
        <>
          <button className="mflyout-scrim" aria-label="Close the tool list" onClick={() => closeFlyout()} />
          <div className="mflyout" role="menu" aria-label={group.label} style={{ left: flyout!.x, top: flyout!.y }}>
            <span className="mflyout-title">{group.label}</span>
            {group.tools.map((t) => {
              const Icon = TOOL_ICONS[t];
              return (
                <button
                  key={t}
                  role="menuitemradio"
                  aria-checked={tool === t}
                  className={`mflyout-item${tool === t ? " on" : ""}`}
                  title={`${TOOL_INFO[t].label} — ${TOOL_INFO[t].hint}`}
                  onClick={() => {
                    useStore.getState().setTool(t);
                    closeFlyout();
                  }}
                >
                  <Icon size={19} />
                  <span className="mflyout-text">
                    <span>{TOOL_INFO[t].label}</span>
                    <small>{TOOL_INFO[t].hint}</small>
                  </span>
                </button>
              );
            })}
            <button className="mflyout-close" onClick={() => closeFlyout()} aria-label="Close">
              <X size={15} />
            </button>
          </div>
        </>
      )}
    </nav>
  );
}

function RailButton({ id, onOpen }: { id: string; onOpen: (id: string, el: HTMLElement) => void }) {
  const group = RAIL_GROUPS[id];
  const tool = useStore((s) => s.tool);
  const active = activeOf(group, tool);
  const Icon = TOOL_ICONS[active];
  const label = TOOL_INFO[active].label;
  const family = group.tools.length > 1;
  const timer = useRef<number | null>(null);
  const held = useRef(false);
  const restore = useRef<() => void>(() => {});

  const stop = () => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
    restore.current();
    restore.current = () => {};
  };
  // a finger lifted before the hold fired leaves no timer behind
  useEffect(
    () => () => {
      if (timer.current) window.clearTimeout(timer.current);
    },
    [],
  );

  const down = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (!family || e.button !== 0 || timer.current) return;
    held.current = false;
    const el = e.currentTarget;
    // the rail stays put while the hold is timing, so a scroll does not steal the pick
    const scroll = document.querySelector(".mrail-list");
    const was = scroll?.classList.contains("noscroll") ?? false;
    if (scroll) scroll.classList.add("noscroll");
    restore.current = () => {
      if (scroll && !was) scroll.classList.remove("noscroll");
    };
    timer.current = window.setTimeout(() => {
      held.current = true;
      onOpen(id, el);
      stop();
      if (navigator.vibrate) navigator.vibrate(8);
    }, 380);
  };

  return (
    <div className="mrail-cell">
      <button
        className={`mrail-btn${group.tools.includes(tool) ? " on" : ""}`}
        aria-label={family ? `${label} — hold for more tools` : label}
        aria-pressed={group.tools.includes(tool)}
        title={
          family
            ? `${label} — hold for ${group.tools
                .map((t) => TOOL_INFO[t].label)
                .filter((l) => l !== label)
                .join(", ")}`
            : `${label} — ${TOOL_INFO[active].hint}`
        }
        onPointerDown={down}
        onPointerUp={stop}
        onPointerLeave={stop}
        onPointerCancel={stop}
        onClick={() => {
          if (held.current) {
            held.current = false;
            return;
          }
          useStore.getState().setTool(active);
        }}
      >
        <Icon size={21} />
      </button>
      {family && (
        <button
          className="mrail-corner"
          aria-label={`More ${label} tools`}
          title={`More ${label} tools`}
          onClick={(e) => onOpen(id, e.currentTarget.parentElement as HTMLElement)}
        />
      )}
    </div>
  );
}

/** The pinned menu of less-used tools; it shows the one in hand once picked. */
function MoreButton({ open, onOpen }: { open: boolean; onOpen: (id: string, el: HTMLElement) => void }) {
  const tool = useStore((s) => s.tool);
  const group = MORE_TOOLS;
  const active = group.tools.includes(tool) ? tool : null;
  const Icon = active ? TOOL_ICONS[active] : MoreHorizontal;
  const label = active ? TOOL_INFO[active].label : "More tools";
  const choices = group.tools.map((t) => TOOL_INFO[t].label).join(", ");
  const otherChoices = group.tools.filter((t) => t !== active).map((t) => TOOL_INFO[t].label).join(", ");
  return (
    <button
      className={`mrail-action mrail-more${active ? " on" : ""}`}
      aria-label={active ? `${label} — More tools (${choices})` : `More tools — ${choices}`}
      aria-haspopup="menu"
      aria-expanded={open}
      title={active ? `${label} — tap for More tools (${otherChoices})` : `More tools — ${choices}. Tap for the other tools`}
      onClick={(e) => onOpen("more", e.currentTarget)}
    >
      <Icon size={20} />
      {active && (
        <span className="mrail-more-mark" aria-hidden>
          <MoreHorizontal size={10} />
        </span>
      )}
    </button>
  );
}
