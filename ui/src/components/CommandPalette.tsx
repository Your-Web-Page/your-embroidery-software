// Command palette (Ctrl+K): every command of the menus, found by typing a
// few letters of its name or its menu ("conv sat", "align left"). The list
// is the menu model itself, so the palette and the menus never disagree;
// recently used commands come first.

import { Magnifier as Search } from "@gravity-ui/icons";
import { useEffect, useMemo, useRef, useState } from "react";
import { commandScore as score } from "../lib/commandSearch";
import { useStore } from "../store";
import { buildMenus, flattenMenus, type MenuEntry } from "./menuModel";
import { loadJson, safeSetItem } from "../lib/storage";
import { Btn, TextInput, trapTab, useModalFocus } from "./ui";

const RECENT_KEY = "yes.palette.recent";
const recent = (): string[] => {
  return loadJson(RECENT_KEY, []);
};
const keyOf = (path: string[], label: string) => [...path, label].join(" ▸ ");

/** The label with the matched words marked. */
function Marked({ text, query }: { text: string; query: string }) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return <>{text}</>;
  const lower = text.toLowerCase();
  const hit = new Array(text.length).fill(false);
  for (const w of words) {
    const i = lower.indexOf(w);
    if (i >= 0) for (let k = i; k < i + w.length; k++) hit[k] = true;
  }
  const parts: { t: string; on: boolean }[] = [];
  for (let i = 0; i < text.length; i++) {
    const last = parts[parts.length - 1];
    if (last && last.on === hit[i]) last.t += text[i];
    else parts.push({ t: text[i], on: hit[i] });
  }
  return <>{parts.map((p, i) => (p.on ? <mark className="bg-transparent font-bold text-inherit underline underline-offset-2" key={i}>{p.t}</mark> : <span key={i}>{p.t}</span>))}</>;
}

export function CommandPalette({ onClose }: { onClose: () => void }) {
  const [q, setQ] = useState("");
  const [at, setAt] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  useModalFocus(box);
  const all = useMemo(() => flattenMenus(buildMenus()), []);
  const results = useMemo(() => {
    const rec = recent();
    return all
      .map((c) => ({ ...c, key: keyOf(c.path, c.item.label), score: score(q, c.item.label, c.path.join(" ")) }))
      .filter((c) => c.score > 0)
      .map((c) => ({ ...c, score: c.score + (rec.includes(c.key) ? (q ? 0.5 : 10 - rec.indexOf(c.key) * 0.5) : 0) + (c.item.disabled ? -2 : 0) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 60);
  }, [all, q]);
  useEffect(() => input.current?.focus(), []);
  // land on the first option that can run; a query may only match disabled ones
  useEffect(() => setAt(results.findIndex((c) => !c.item.disabled)), [results]);
  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [at]);

  // disabled options stay visible (they explain why) but the arrows step past them
  const step = (dir: 1 | -1) => {
    if (!results.length) return;
    setAt((a) => {
      const n = results.length;
      const base = a < 0 ? (dir === 1 ? -1 : 0) : a;
      for (let k = 1; k <= n; k++) {
        const i = (((base + dir * k) % n) + n) % n;
        if (!results[i].item.disabled) return i;
      }
      return a;
    });
  };

  const run = (c: { key: string; item: MenuEntry }) => {
    if (c.item.disabled) {
      if (c.item.disabledHint) useStore.getState().toast(c.item.disabledHint, "info");
      return;
    }
    safeSetItem(RECENT_KEY, JSON.stringify([c.key, ...recent().filter((k) => k !== c.key)].slice(0, 12)));
    onClose();
    c.item.run?.();
  };

  const kbd = "rounded-[var(--r-sm)] border border-b-2 border-[var(--border)] bg-[var(--bg)] px-[var(--sp-1)] py-px [font-family:var(--mono)] text-[length:var(--fs-xs)]";
  return (
    <div className="fixed inset-0 z-[var(--z-popover)] flex items-start justify-center bg-[var(--scrim-soft)] pt-[12vh]" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box} className="flex max-h-[64vh] w-[min(620px,calc(100vw-32px))] flex-col overflow-hidden rounded-[var(--r-lg)] border border-[var(--border)] bg-[var(--bg-3)] shadow-[var(--shadow)]" role="dialog" aria-modal="true" aria-label="Command palette" onKeyDown={(e) => trapTab(e, box.current)}>
        <div className="flex items-center gap-[var(--sp-2-5)] border-b border-[var(--border)] px-[var(--sp-3-5)] py-[var(--sp-3)] text-[var(--muted)]">
          <Search width={16} height={16} />
          <TextInput
            ref={input}
            className="w-full min-w-0 flex-1 border-0 bg-transparent text-[length:var(--fs-xl)] text-[var(--text)] shadow-none"
            value={q}
            placeholder="Find a command or menu…"
            role="combobox"
            aria-label="Find a command or menu"
            aria-autocomplete="list"
            aria-expanded="true"
            aria-controls="palette-list"
            aria-activedescendant={at >= 0 && results[at] ? `palette-option-${at}` : undefined}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") return onClose();
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                step(e.key === "ArrowDown" ? 1 : -1);
              }
              if (e.key === "Enter" && results[at]) run(results[at]);
            }}
          />
        </div>
        <div className="overflow-y-auto p-[var(--sp-1-5)]" ref={list} id="palette-list" role="listbox" aria-label="Commands">
          {results.length ? (
            results.map((c, i) => {
              const note = c.item.disabled && c.item.disabledHint ? c.item.disabledHint : c.item.hint;
              return (
                <Btn
                  key={c.key}
                  id={`palette-option-${i}`}
                  variant={i === at ? "primary" : "subtle"}
                  size="small"
                  role="option"
                  aria-selected={i === at}
                  disabled={c.item.disabled}
                  // the arrow keys move the active option (skipping disabled ones);
                  // the input keeps the focus
                  tabIndex={-1}
                  className="h-auto w-full justify-start gap-[var(--sp-2)] whitespace-normal px-[var(--sp-2-5)] py-[var(--sp-2)] text-left"
                  title={note}
                  onPointerMove={() => !c.item.disabled && setAt(i)}
                  onClick={() => run(c)}
                >
                  <span className="inline-flex shrink-0 opacity-80">{c.item.icon && <c.item.icon width={15} height={15} />}</span>
                  <span className="flex min-w-0 flex-1 flex-col items-start gap-[var(--sp-0-5)]">
                    <span className="text-[length:var(--fs-md)]">
                      <Marked text={c.item.label} query={q} />
                      {c.item.checked ? " ✓" : ""}
                    </span>
                    <span className="w-full truncate text-[length:var(--fs-xs)] opacity-80">
                      {c.path.join(" ▸ ")}
                      {note ? ` · ${note}` : ""}
                    </span>
                  </span>
                  {c.item.kbd && <span className={`${kbd} flex-none text-[length:var(--fs-xs)] opacity-80`}>{c.item.kbd}</span>}
                </Btn>
              );
            })
          ) : (
            <div className="p-[var(--sp-4-5)] text-center text-[var(--muted)]">No command matches “{q}”.</div>
          )}
        </div>
        <div className="flex gap-[var(--sp-3-5)] border-t border-[var(--border)] px-[var(--sp-3-5)] py-[var(--sp-2)] text-[length:var(--fs-xs)] text-[var(--muted)]">
          <span>
            <kbd className={kbd}>↑</kbd> <kbd className={kbd}>↓</kbd> Choose
          </span>
          <span>
            <kbd className={kbd}>Enter</kbd> Run
          </span>
          <span>
            <kbd className={kbd}>Esc</kbd> Close
          </span>
        </div>
      </div>
    </div>
  );
}
