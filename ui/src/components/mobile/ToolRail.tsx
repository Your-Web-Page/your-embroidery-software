// The workspace's left edge: every drawing tool as a square target under the
// thumb, the way a photo editor keeps its tools beside the canvas. A kind of
// work with alternatives (drawing, shapes) shows the tool in hand and opens
// the others on a hold, or from the small corner mark. The foot of the rail
// holds the actions that begin a design — import, auto-digitize — and the
// thread colours as a foreground/background pair.
import { Import, X } from "lucide-react";
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { TOOL_ICONS } from "../../icons/toolIcons";
import { Digitize, Spool } from "../../icons/stitch";
import { importFile } from "../../lib/actions";
import { useAndroidBack } from "../../lib/androidBack";
import { useScrollHint } from "../../lib/useScrollHint";
import { useStore } from "../../store";
import { activeOf, GROUPS, RAIL, TOOL_INFO } from "./tools";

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
  const group = flyout ? GROUPS[flyout.id] : null;

  // a change of tool settles the flyout, and Escape closes it
  useEffect(() => setFlyout(null), [tool]);
  useEffect(() => {
    if (!flyout) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && setFlyout(null);
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [flyout]);
  // Android's Back closes the tool list before anything under it
  useAndroidBack(() => setFlyout(null), flyout !== null);
  // a dialog opens over everything; the tool list steps aside
  useEffect(() => {
    if (dialog) setFlyout(null);
  }, [dialog]);

  return (
    <nav className="mrail" aria-label="Tools">
      <div className="mrail-list" ref={attach}>
        {RAIL.map((id, i) => (id === "-" ? <span className="mrail-sep" key={`sep-${i}`} aria-hidden /> : <RailButton key={id} id={id} onFlyout={setFlyout} />))}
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
        <ThreadColours />
      </div>
      {group && (
        <>
          <button className="mflyout-scrim" aria-label="Close the tool list" onClick={() => setFlyout(null)} />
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
                    setFlyout(null);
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
            <button className="mflyout-close" onClick={() => setFlyout(null)} aria-label="Close">
              <X size={15} />
            </button>
          </div>
        </>
      )}
    </nav>
  );
}

function RailButton({ id, onFlyout }: { id: string; onFlyout: (f: Flyout) => void }) {
  const group = GROUPS[id];
  const tool = useStore((s) => s.tool);
  const active = activeOf(group, tool);
  const Icon = TOOL_ICONS[active];
  const label = TOOL_INFO[active].label;
  const more = group.tools.length > 1;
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

  const open = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    // keep the list off the task bar, even from a scrolled rail
    const height = 72 + group.tools.length * 62;
    onFlyout({ id, x: r.right + 6, y: Math.max(8, Math.min(r.top, window.innerHeight - height - 69)) });
  };

  const down = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (!more || e.button !== 0 || timer.current) return;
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
      open(el);
      stop();
      if (navigator.vibrate) navigator.vibrate(8);
    }, 380);
  };

  return (
    <div className="mrail-cell">
      <button
        className={`mrail-btn${group.tools.includes(tool) ? " on" : ""}`}
        aria-label={more ? `${label} — hold for more tools` : label}
        aria-pressed={group.tools.includes(tool)}
        title={
          more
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
      {more && (
        <button
          className="mrail-corner"
          aria-label={`More ${label} tools`}
          title={`More ${label} tools`}
          onClick={(e) => open(e.currentTarget.parentElement as HTMLElement)}
        />
      )}
    </div>
  );
}

/** The thread in hand over the fabric colour, as a pair of swatches. */
function ThreadColours() {
  const doc = useStore((s) => s.doc);
  const active = useStore((s) => s.activeThread);
  const selection = useStore((s) => s.selection);
  const fabric = useStore((s) => s.fabricColor);
  const selected = selection.length ? doc.objects.find((o) => o.id === selection[0]) : undefined;
  const id = active ?? selected?.thread ?? doc.threads[0]?.id;
  const thread = doc.threads.find((t) => t.id === id);
  const name = thread?.name ?? "No thread yet";
  return (
    <button
      className="mcolors"
      aria-label="Thread colours"
      title={`Thread colours — ${name} on the fabric; match spools and manage My threads`}
      onClick={() => useStore.getState().setDialog("threads")}
    >
      <span className="mcolors-fg" style={{ background: thread?.color ?? "transparent" }} />
      <span className="mcolors-bg" style={{ background: fabric }} />
      <Spool size={12} className="mcolors-mark" />
    </button>
  );
}
