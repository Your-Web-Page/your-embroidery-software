// Every command the desktop's menus hold, searchable and drillable: the sheet
// opens on the menus, a menu opens its commands, a command runs and the sheet
// closes. It reads the same menu model the menu bar reads, so every command,
// every check mark and every disabled state is the desktop's.
import { ChevronLeft, ChevronRight, Search, SlidersHorizontal, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { MenuItem } from "../menuModel";
import { ToolSheet } from "./ToolSheet";

interface Command {
  id: string;
  label: string;
  hint?: string;
  checked?: boolean;
  disabled?: boolean;
  run: () => void;
}

interface Sub {
  label: string;
  items: MenuItem[];
}

/** One level of the menus: the commands it runs, and the submenus it holds. */
function levelOf(items: MenuItem[]): { commands: Command[]; subs: Sub[] } {
  const commands: Command[] = [];
  const subs: Sub[] = [];
  items.forEach((it, i) => {
    if (it === "-") return;
    if (it.sub) subs.push({ label: it.label, items: it.sub });
    else if (it.run) commands.push({ id: `${it.label}.${i}`, label: it.label, hint: it.hint, checked: it.checked, disabled: it.disabled, run: it.run });
  });
  return { commands, subs };
}

/** Every command under a menu or submenu, for counting. */
const countIn = (items: MenuItem[]): number => {
  const { commands, subs } = levelOf(items);
  return commands.length + subs.reduce((sum, s) => sum + countIn(s.items), 0);
};

const searchOf = (q: string, path: string, c: Command) => q.split(/\s+/).every((w) => `${path} ${c.label} ${c.hint ?? ""}`.toLowerCase().includes(w));

export function CommandSheet({
  entries,
  menu,
  search,
  onMenu,
  onSearch,
  onClose,
}: {
  entries: Record<string, MenuItem[]>;
  menu: string | null;
  search: string;
  onMenu: (next: string | null) => void;
  onSearch: (next: string) => void;
  onClose: () => void;
}) {
  const [tools, setTools] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  // a fresh sheet is a search away; a level change keeps the finger where it was
  useEffect(() => {
    if (!menu && !search) searchRef.current?.focus();
  }, [menu, search]);

  const q = search.trim().toLowerCase();

  // every command with the path that leads to it: what a search looks at
  const all = useMemo(() => {
    const out: { path: string; command: Command }[] = [];
    const walk = (items: MenuItem[], path: string[]) => {
      const { commands, subs } = levelOf(items);
      for (const c of commands) out.push({ path: path.join(" › "), command: c });
      for (const s of subs) walk(s.items, [...path, s.label]);
    };
    for (const [name, items] of Object.entries(entries)) walk(items, [name]);
    return out;
  }, [entries]);

  const found = useMemo(() => (q ? all.filter(({ path, command }) => searchOf(q, path, command)).slice(0, 60) : []), [all, q]);

  const run = (c: Command) => {
    if (c.disabled) return;
    onClose();
    // the sheet closes first, so a dialog opens over the canvas, not over it
    setTimeout(c.run, 0);
  };

  // "File" or "File › Export"
  const [root, sub] = menu ? (menu.split(" › ") as [string, string | undefined]) : [null, undefined];
  const here = root && entries[root] ? (sub ? (levelOf(entries[root]).subs.find((s) => s.label === sub)?.items ?? []) : entries[root]) : [];
  const { commands, subs } = levelOf(here);

  const back = () => {
    if (sub) onMenu(root);
    else if (root) onMenu(null);
    else onClose();
  };

  const tick = (on?: boolean) =>
    on ? (
      <span className="mtick" aria-label="On">
        ✓
      </span>
    ) : (
      <span className="mtick" aria-hidden>
        ·
      </span>
    );

  if (tools) return <ToolSheet onClose={() => setTools(false)} extra={null} />;

  return (
    <div className="msheet cmdsheet" role="dialog" aria-label="Commands">
      <div className="msheet-head">
        <button className="mbtn" onClick={back} aria-label={menu ? "Back" : "Close"}>
          {menu ? <ChevronLeft size={19} /> : <X size={18} />}
        </button>
        <b className="msheet-title">{menu ?? "Commands"}</b>
        <span className="mstat">{q ? `${found.length} found` : menu ? `${countIn(here)}` : `${all.length}`}</span>
      </div>
      <div className="msheet-search">
        <Search size={16} aria-hidden />
        <input
          ref={searchRef}
          className="msearch"
          type="search"
          value={search}
          placeholder="Search every command"
          aria-label="Search every command"
          onChange={(e) => onSearch(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && (search ? onSearch("") : back())}
        />
        {search ? (
          <button className="mbtn tiny" onClick={() => onSearch("")} aria-label="Clear the search">
            Clear
          </button>
        ) : null}
      </div>
      <div className="msheet-scroll">
        {q ? (
          found.length ? (
            found.map(({ path, command }) => (
              <button key={`${path}.${command.id}`} className="mitem" disabled={command.disabled} onClick={() => run(command)}>
                {tick(command.checked)}
                <span className="mitem-label">
                  {command.label}
                  <small>{path}</small>
                </span>
                {command.hint ? <kbd className="mkey">{command.hint}</kbd> : null}
              </button>
            ))
          ) : (
            <p className="mhint">No command has “{search.trim()}” in its name or menu.</p>
          )
        ) : menu ? (
          <>
            {commands.map((c) => (
              <button key={c.id} className="mitem" disabled={c.disabled} onClick={() => run(c)}>
                {tick(c.checked)}
                <span className="mitem-label">{c.label}</span>
                {c.hint ? <kbd className="mkey">{c.hint}</kbd> : null}
              </button>
            ))}
            {subs.map((s) => (
              <button key={s.label} className="mitem" onClick={() => onMenu(`${menu} › ${s.label}`)}>
                <ChevronRight size={15} className="mitem-glyph" />
                <span className="mitem-label">{s.label}</span>
                <small className="mstat">{countIn(s.items)}</small>
              </button>
            ))}
          </>
        ) : (
          <>
            <button className="mitem" onClick={() => setTools(true)}>
              <SlidersHorizontal size={17} />
              <span className="mitem-label">
                Tools
                <small>Every drawing and editing tool, and the view modes</small>
              </span>
              <ChevronRight size={15} />
            </button>
            {Object.keys(entries).map((name) => (
              <button key={name} className="mitem" onClick={() => onMenu(name)}>
                <span className="mtick" aria-hidden>
                  {name === "File" ? "▤" : ""}
                </span>
                <span className="mitem-label">{name}</span>
                <small className="mstat">{countIn(entries[name])}</small>
                <ChevronRight size={15} />
              </button>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
