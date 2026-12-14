// Every command the desktop's menus hold, searchable and drillable: the sheet
// opens on the menus, a menu opens its commands, a command runs and the sheet
// closes. It reads the same menu model the menu bar reads, so every command,
// every check mark and every disabled state is the desktop's.
import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef } from "react";
import { flattenMenuTree, menuAt } from "../../lib/menuTree";
import type { MenuItem } from "../menuModel";
import { trapTab, useModalFocus } from "../ui";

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
    // A checked line without a command (the custom grid spacing) is shown too,
    // disabled: the phone must say why no grid step is ticked.
    else if (it.run || (it.disabled && it.checked !== undefined))
      commands.push({ id: `${it.label}.${i}`, label: it.label, hint: it.hint, checked: it.checked, disabled: it.disabled, run: it.run ?? (() => {}) });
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
  const searchRef = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);
  // a modal sheet on the phone: Tab stays inside it and the trigger gets the focus back
  useModalFocus(box);

  // A mouse can start typing at once; a phone cannot, and focusing here would
  // raise the keyboard over the menus before anything was tapped.
  useEffect(() => {
    if (!menu && !search && window.matchMedia?.("(hover: hover) and (pointer: fine)").matches) searchRef.current?.focus();
  }, [menu, search]);

  const q = search.trim().toLowerCase();

  // every command with the path that leads to it: what a search looks at
  const all = useMemo(
    () =>
      flattenMenuTree(entries).flatMap(({ path, item }) => {
        if (!item.run) return [];
        const id = `${path.join(".")}.${item.label}`;
        return [
          {
            path: path.join(" › "),
            command: { id, label: item.label, hint: item.hint, checked: item.checked, disabled: item.disabled, run: item.run },
          },
        ];
      }),
    [entries],
  );

  const found = useMemo(() => (q ? all.filter(({ path, command }) => searchOf(q, path, command)).slice(0, 60) : []), [all, q]);

  const run = (c: Command) => {
    if (c.disabled) return;
    onClose();
    // the sheet closes first, so a dialog opens over the canvas, not over it
    setTimeout(c.run, 0);
  };

  // "File", "View › Show", "View › Show › Grid spacing" … however deep it goes
  const path = menu ? menu.split(" › ") : [];
  const here = menuAt(entries, path) ?? [];
  const { commands, subs } = levelOf(here);
  const title = path.length ? path[path.length - 1] : "Commands";

  const back = () => {
    if (path.length > 1) onMenu(path.slice(0, -1).join(" › "));
    else if (path.length === 1) onMenu(null);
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

  return (
    <div
      ref={box}
      className="msheet cmdsheet"
      role="dialog"
      aria-modal="true"
      aria-label="Commands"
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          // Esc steps back a level, then closes: it never reaches the editor behind
          e.preventDefault();
          e.stopPropagation();
          if (search) onSearch("");
          else back();
          return;
        }
        trapTab(e, box.current);
      }}
    >
      <div className="msheet-head">
        <button className="mbtn" onClick={back} aria-label={menu ? "Back" : "Close"}>
          {menu ? <ChevronLeft size={19} /> : <X size={18} />}
        </button>
        <b className="msheet-title">{title}</b>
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
          onChange={(e) => {
            // a search covers every menu; leave the level it was typed from
            if (menu) onMenu(null);
            onSearch(e.target.value);
          }}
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
                  <span className="mitem-name">{command.label}</span>
                  <small>{path}</small>
                </span>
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
                <span className="mitem-label">
                  <span className="mitem-name">{c.label}</span>
                  {c.hint ? <small>{c.hint}</small> : null}
                </span>
              </button>
            ))}
            {subs.map((s) => (
              <button key={s.label} className="mitem" onClick={() => onMenu([...path, s.label].join(" › "))}>
                <ChevronRight size={15} className="mitem-glyph" />
                <span className="mitem-label">
                  <span className="mitem-name">{s.label}</span>
                </span>
                <small className="mstat">{countIn(s.items)}</small>
              </button>
            ))}
          </>
        ) : (
          <>
            {Object.keys(entries).map((name) => (
              <button key={name} className="mitem" onClick={() => onMenu(name)}>
                <span className="mtick" aria-hidden>
                  {name === "File" ? "▤" : ""}
                </span>
                <span className="mitem-label">
                  <span className="mitem-name">{name}</span>
                </span>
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
