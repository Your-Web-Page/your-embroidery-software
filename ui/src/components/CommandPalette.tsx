// Command palette (Ctrl+K): every command of the menus, found by typing a
// few letters of its name or its menu ("conv sat", "align left"). The list
// is the menu model itself, so the palette and the menus never disagree;
// recently used commands come first.

import { Magnifier as Search } from "@gravity-ui/icons";
import { Description, InputGroup, Kbd, Label, ListBox, Modal, Separator } from "@heroui/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { commandScore as score } from "../lib/commandSearch";
import { useStore } from "../store";
import { buildMenus, flattenMenus, type MenuEntry } from "./menuModel";
import { loadJson, safeSetItem } from "../lib/storage";

const RECENT_KEY = "yes.palette.recent";
const recent = (): string[] => loadJson(RECENT_KEY, []);
const keyOf = (path: string[], label: string) => [...path, label].join(" ▸ ");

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
  useEffect(() => setAt(results.findIndex((c) => !c.item.disabled)), [results]);
  useEffect(() => {
    list.current?.querySelector('[data-selected="true"], [aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [at]);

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

  const disabledKeys = new Set(results.filter((c) => c.item.disabled).map((c) => c.key));
  const selectedKeys = at >= 0 && results[at] ? new Set([results[at].key]) : new Set<string>();

  return (
    <Modal.Backdrop isOpen onOpenChange={(open) => !open && onClose()}>
      <Modal.Container placement="top" scroll="inside" size="lg">
        <Modal.Dialog className="mt-[10vh] max-h-[68vh] p-0 sm:max-w-xl" aria-label="Command palette">
          <Modal.Header className="p-3">
            <InputGroup fullWidth>
              <InputGroup.Prefix>
                <Search width={16} height={16} />
              </InputGroup.Prefix>
              <InputGroup.Input
                ref={input}
                value={q}
                placeholder="Find a command or menu…"
                aria-label="Find a command or menu"
                aria-autocomplete="list"
                aria-controls="palette-list"
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                    e.preventDefault();
                    step(e.key === "ArrowDown" ? 1 : -1);
                  }
                  if (e.key === "Enter" && results[at]) {
                    e.preventDefault();
                    run(results[at]);
                  }
                }}
              />
            </InputGroup>
          </Modal.Header>
          <Separator />
          <Modal.Body className="p-1.5" ref={list}>
            {results.length ? (
              <ListBox
                id="palette-list"
                aria-label="Commands"
                selectionMode="single"
                selectedKeys={selectedKeys}
                disabledKeys={disabledKeys}
                onAction={(k) => {
                  const hit = results.find((c) => c.key === String(k));
                  if (hit) run(hit);
                }}
              >
                {results.map((c, i) => {
                  const note = c.item.disabled && c.item.disabledHint ? c.item.disabledHint : c.item.hint;
                  return (
                    <ListBox.Item
                      key={c.key}
                      id={c.key}
                      textValue={c.item.label}
                      data-tip={note}
                      onHoverChange={(hovered) => {
                        if (hovered && !c.item.disabled) setAt(i);
                      }}
                    >
                      {c.item.icon && <c.item.icon width={15} height={15} className="shrink-0 opacity-80" />}
                      <div className="flex min-w-0 flex-1 flex-col">
                        <Label>
                          <Marked text={c.item.label} query={q} />
                          {c.item.checked ? " ✓" : ""}
                        </Label>
                        <Description className="truncate">
                          {c.path.join(" ▸ ")}
                          {note ? ` · ${note}` : ""}
                        </Description>
                      </div>
                      {c.item.kbd && <Kbd className="ml-auto shrink-0">{c.item.kbd}</Kbd>}
                    </ListBox.Item>
                  );
                })}
              </ListBox>
            ) : (
              <div className="p-5 text-center text-sm text-muted">No command matches “{q}”.</div>
            )}
          </Modal.Body>
          <Separator />
          <Modal.Footer className="flex-wrap justify-start gap-x-4 gap-y-1 px-3.5 py-2 text-xs text-muted [&>span]:whitespace-nowrap">
            <span>
              <Kbd>↑</Kbd> <Kbd>↓</Kbd> Choose
            </span>
            <span>
              <Kbd>Enter</Kbd> Run
            </span>
            <span>
              <Kbd>Esc</Kbd> Close
            </span>
          </Modal.Footer>
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}
