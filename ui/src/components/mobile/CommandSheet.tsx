// Every command the desktop's menus hold, searchable and drillable: the sheet
// opens on the menus, a menu opens its commands, a command runs and the sheet
// closes. It reads the same menu model the menu bar reads, so every command,
// every check mark and every disabled state is the desktop's.
import { ArrowUturnCcwLeft as Undo2, Boxes3 as Boxes, ChevronLeft, ChevronRight, CircleQuestion as CircleHelp, Eye, FolderOpen, Magnifier as Search, Pencil as PenTool, Sparkles, VectorSquare as Spline, Xmark as X } from "@gravity-ui/icons";
import { useEffect, useMemo, useRef } from "react";
import { StitchSatin } from "../../icons/stitch";
import { flattenMenuTree, menuAt } from "../../lib/menuTree";
import type { MenuItem } from "../menuModel";
import { Btn, TextInput, trapTab, useModalFocus } from "../ui";
import { Mark, type MenuIcon } from "./Mark";

interface Command {
  id: string;
  label: string;
  hint?: string;
  /** The same icon the desktop menu shows for this command. */
  icon?: MenuIcon;
  checked?: boolean;
  disabled?: boolean;
  /** Why it is unavailable now: a finger has no tooltip, so the row says it. */
  disabledHint?: string;
  run: () => void;
}

interface Sub {
  label: string;
  items: MenuItem[];
  disabled?: boolean;
  /** Why it is unavailable now: the row says it, since a finger has no tooltip. */
  disabledHint?: string;
}

/** One level of the menus: the commands it runs, and the submenus it holds. */
function levelOf(items: MenuItem[]): { commands: Command[]; subs: Sub[] } {
  const commands: Command[] = [];
  const subs: Sub[] = [];
  items.forEach((it, i) => {
    if (it === "-") return;
    if (it.sub) subs.push({ label: it.label, items: it.sub, disabled: it.disabled, disabledHint: it.disabledHint });
    // A checked line without a command (the custom grid spacing) is shown too,
    // disabled: the phone must say why no grid step is ticked.
    else if (it.run || (it.disabled && it.checked !== undefined))
      commands.push({
        id: `${it.label}.${i}`,
        label: it.label,
        hint: it.hint,
        icon: it.icon,
        checked: it.checked,
        disabled: it.disabled,
        disabledHint: it.disabledHint,
        run: it.run ?? (() => {}),
      });
  });
  return { commands, subs };
}

/** Every command under a menu or submenu, for counting. */
const countIn = (items: MenuItem[]): number => {
  const { commands, subs } = levelOf(items);
  return commands.length + subs.reduce((sum, s) => sum + countIn(s.items), 0);
};

const searchOf = (q: string, path: string, c: Command) => q.split(/\s+/).every((w) => `${path} ${c.label} ${c.hint ?? ""}`.toLowerCase().includes(w));

/** A short signpost for each top-level menu: a tile reads faster than a list row. */
const MENU_CARDS: Record<string, { hint: string; icon: MenuIcon }> = {
  File: { hint: "Start, open, import, save and export", icon: FolderOpen },
  Edit: { hint: "Undo, clipboard, selection and settings", icon: Undo2 },
  Object: { hint: "Arrange, align, repeat and group", icon: Boxes },
  Create: { hint: "Borders, quilting and ready-made designs", icon: Sparkles },
  Path: { hint: "Nodes, effects, conversions and routing", icon: Spline },
  Stitch: { hint: "Appliqué, gradients and sewing options", icon: StitchSatin },
  View: { hint: "Canvas, panels, theme and zoom", icon: Eye },
  Tools: { hint: "The drawing and editing tools", icon: PenTool },
  Help: { hint: "Guides, licences and updates", icon: CircleHelp },
};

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

  // A row that opens a level is removed, and the browser drops the focus to
  // the page. Keep it in the sheet, so Escape still goes back and the next
  // Escape closes. While the search field is typing, the focus stays there.
  useEffect(() => {
    const active = document.activeElement as HTMLElement | null;
    if (active && box.current?.contains(active)) return;
    box.current?.focus({ preventScroll: true });
  }, [menu]);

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
            command: {
              id,
              label: item.label,
              hint: item.hint,
              icon: item.icon,
              checked: item.checked,
              disabled: item.disabled,
              disabledHint: item.disabledHint,
              run: item.run,
            },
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
  const title = path.length ? path[path.length - 1] : "Menu";

  const back = () => {
    if (path.length > 1) onMenu(path.slice(0, -1).join(" › "));
    else if (path.length === 1) onMenu(null);
    else onClose();
  };

  return (
    <div
      ref={box}
      className="fixed inset-x-0 bottom-0 z-[var(--z-menu)] flex max-h-[calc(100dvh_-_56px)] flex-col rounded-t-[var(--r-lg)] border-t border-[var(--border)] bg-[var(--panel)] pb-[env(safe-area-inset-bottom)] shadow-[var(--shadow)] focus:outline-none"
      role="dialog"
      aria-modal="true"
      aria-label="Menu"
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
      <div className="flex min-h-12 flex-none items-center gap-2 border-b border-[var(--border)] px-2">
        <Btn variant="subtle" size="small" iconOnly className="size-10 shrink-0" onClick={back} aria-label={menu ? "Back" : "Close"} title={menu ? "Back" : "Close"}>
          {menu ? <ChevronLeft width={19} height={19} /> : <X width={18} height={18} />}
        </Btn>
        <b className="min-w-0 flex-1 truncate [font-family:var(--display)] text-lg font-semibold">{title}</b>
        <span className="text-xs text-muted">{q ? `${found.length} found` : menu ? `${countIn(here)}` : `${all.length}`}</span>
      </div>
      <div className="mx-2 my-2 flex flex-none items-center gap-2 text-[var(--muted)]">
        <Search width={16} height={16} aria-hidden />
        <TextInput
          ref={searchRef}
          className="w-full"
          type="text"
          enterKeyHint="search"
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
          <Btn variant="secondary" size="small" className="shrink-0" onClick={() => onSearch("")} aria-label="Clear the search" title="Clear the search">
            Clear
          </Btn>
        ) : null}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain p-2.5">
        {q ? (
          found.length ? (
            found.map(({ path, command }) => (
              <Btn
                key={`${path}.${command.id}`}
                variant="transparent"
                size="small"
                className="flex h-auto min-h-12 w-full shrink-0 items-center justify-start gap-3 whitespace-normal px-3 py-2 text-left"
                disabled={command.disabled}
                aria-pressed={command.checked === undefined ? undefined : command.checked}
                title={command.disabled && command.disabledHint ? command.disabledHint : command.hint}
                onClick={() => run(command)}
              >
                <Mark checked={command.checked} icon={command.icon} />
                <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5 text-left">
                  <span className="text-sm font-medium">{command.label}</span>
                  <small className="text-xs text-muted">{command.disabled && command.disabledHint ? `${path} — ${command.disabledHint}` : path}</small>
                </span>
              </Btn>
            ))
          ) : (
            <p className="px-3 py-4 text-center text-sm text-[var(--muted)]">No command has “{search.trim()}” in its name or menu.</p>
          )
        ) : menu ? (
          <>
            {commands.map((c) => (
              <Btn
                key={c.id}
                variant="transparent"
                size="small"
                className="flex h-auto min-h-12 w-full shrink-0 items-center justify-start gap-3 whitespace-normal px-3 py-2 text-left"
                disabled={c.disabled}
                aria-pressed={c.checked === undefined ? undefined : c.checked}
                title={c.disabled && c.disabledHint ? c.disabledHint : c.hint}
                onClick={() => run(c)}
              >
                <Mark checked={c.checked} icon={c.icon} />
                <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5 text-left">
                  <span className="text-sm font-medium">{c.label}</span>
                  {c.disabled && c.disabledHint ? <small className="text-xs text-muted">{c.disabledHint}</small> : c.hint ? <small className="text-xs text-muted">{c.hint}</small> : null}
                </span>
              </Btn>
            ))}
            {subs.map((s) => (
              <Btn
                key={s.label}
                variant="transparent"
                size="small"
                className="flex h-auto min-h-12 w-full shrink-0 items-center justify-start gap-3 whitespace-normal px-3 py-2 text-left"
                disabled={s.disabled}
                aria-haspopup="menu"
                aria-expanded={false}
                title={s.disabled && s.disabledHint ? s.disabledHint : undefined}
                onClick={() => onMenu([...path, s.label].join(" › "))}
              >
                <Mark />
                <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5 text-left">
                  <span className="text-sm font-medium">{s.label}</span>
                  {s.disabled && s.disabledHint ? <small className="text-xs text-muted">{s.disabledHint}</small> : null}
                </span>
                <small className="ml-auto text-xs text-muted">{countIn(s.items)}</small>
                <ChevronRight width={15} height={15} className="shrink-0" />
              </Btn>
            ))}
          </>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {Object.keys(entries).map((name) => {
              const card = MENU_CARDS[name];
              const Icon = card?.icon;
              return (
                <Btn
                  key={name}
                  variant="secondary"
                  size="small"
                  className="flex h-full min-h-24 w-full shrink-0 flex-col items-start gap-2 whitespace-normal rounded-[var(--r-lg)] border border-[var(--border)] bg-[var(--bg-3)] p-2.5 text-left text-[var(--text)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-2)]"
                  aria-label={card ? `${name} — ${card.hint}` : name}
                  title={card ? `${name} — ${card.hint}` : name}
                  onClick={() => onMenu(name)}
                >
                  <span className="flex w-full items-center justify-between">
                    <span className="inline-flex size-9 items-center justify-center rounded-[var(--r-md)] bg-[var(--accent-soft)] text-[var(--accent-text)]" aria-hidden="true">
                      {Icon ? <Icon width={19} height={19} /> : name.slice(0, 1)}
                    </span>
                    <span className="ml-auto flex items-center gap-1">
                      <small className="text-xs text-muted">{countIn(entries[name])}</small>
                      <ChevronRight width={14} height={14} className="shrink-0" aria-hidden="true" />
                    </span>
                  </span>
                  <span className="font-semibold">{name}</span>
                  {card && <span className="text-xs text-muted">{card.hint}</span>}
                </Btn>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
