import { ArrowUturnCcwLeft as Undo2, ArrowUturnCwRight as Redo2, Check, ChevronRight, FloppyDisk as Save, Magnifier as Search } from "@gravity-ui/icons";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useShallow } from "zustand/react/shallow";
import { Btn, useDismiss } from "./ui";
import { saveDocument } from "../lib/actions";
import { useStore } from "../store";
import { buildMenus, mod, type MenuItem } from "./menuModel";
import { useWindowFocused, useWindowTitle, WindowControls } from "./WindowControls";
import { BrandMark } from "./BrandMark";
import { ThemeButton } from "./ThemeButton";

export function MenuBar() {
  const [open, setOpen] = useState<string | null>(null);
  // one menu button is the bar's tab stop; ← → move it (as a menubar should)
  const [barAt, setBarAt] = useState(0);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const ref = useRef<HTMLDivElement>(null);
  // Subscribe only to what the menus display (not to every animation frame).
  useStore(
    useShallow((st) => [
      st.tool,
      st.viewMode,
      st.selection,
      st.doc.options,
      st.doc.threadSources,
      st.past.length > 0,
      st.future.length > 0,
      st.showJumps,
      st.showUnderlay,
      st.showGrid,
      st.showDensity,
      st.smartGuides,
      st.theme,
      st.outlineTab,
      st.inspectorTab,
      st.layout,
      st.stitchColors,
      st.colorFocus,
      st.activeThread,
      st.prefs.hints,
      st.gridStep,
      st.prefs.snapPoints,
    ]),
  );
  const s = useStore.getState();
  const docName = useStore((st) => st.doc.name);
  const saved = useStore((st) => st.saved);
  const title = `${docName || "Untitled"}${saved ? "" : " •"} — Your Embroidery Software`;
  useWindowTitle(title);
  const focused = useWindowFocused();

  // Escape is the menu bar's own (see the keyboard handling below)
  useDismiss(!!open, () => setOpen(null), ["[data-menu]", "[data-menu-button]"], { escape: false });

  const wide = useSyncExternalStore(watchWideMenus, wideMenus, serverWide);
  const all = buildMenus();
  // A wide desktop bar has room for all nine menus. A narrow desktop window
  // keeps the everyday menus out and folds the rest under More.
  const primary = ["File", "Edit", "View"].filter((n) => all[n]);
  const extra = Object.keys(all).filter((n) => !primary.includes(n));
  const folded = !wide && extra.length > 0;
  const names = folded ? [...primary, "More"] : Object.keys(all);
  const menus: Record<string, MenuItem[]> = folded ? { ...all, More: extra.map((n) => ({ label: n, sub: all[n] })) } : all;
  const tabAt = Math.min(barAt, names.length - 1);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const focusWithin = useRef(false);
  const openRef = useRef(open);
  openRef.current = open;
  const namesRef = useRef(names);
  namesRef.current = names;
  const barAtRef = useRef(barAt);
  barAtRef.current = barAt;
  const wideRef = useRef(wide);
  // Track focus in the bar without clearing it when a focused button is removed
  // by the fold: a pointer press or focus outside the bar clears it.
  useEffect(() => {
    const onFocusIn = (e: FocusEvent) => {
      const target = e.target as Node;
      // A removed focused button leaves focus on the body: keep the last state
      // so the fold can put focus back on a menu button.
      if (target === document.body || target === document.documentElement) return;
      focusWithin.current = !!ref.current?.contains(target);
    };
    const onPointerDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) focusWithin.current = false;
    };
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => {
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("pointerdown", onPointerDown, true);
    };
  }, []);
  // When the bar folds or expands, a menu or a focused button can disappear.
  // Close the menu and keep keyboard focus on a button that is still there.
  useEffect(() => {
    if (wideRef.current === wide) return;
    wideRef.current = wide;
    const hadFocus = focusWithin.current || openRef.current !== null;
    const target = namesRef.current[Math.min(barAtRef.current, namesRef.current.length - 1)];
    setOpen(null);
    if (!hadFocus) return;
    const btn = [...(ref.current?.querySelectorAll<HTMLButtonElement>("[data-menu-button]") ?? [])].find((b) => b.textContent === target);
    if (btn) {
      setBarAt(namesRef.current.indexOf(target));
      btn.focus();
    }
  }, [wide]);
  const showMenu = (name: string, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    setPos({ x: r.left, y: r.bottom + 2 });
    setOpen(name);
  };
  // closing from the keyboard or a command gives the focus back to the menu's button
  const closeMenu = (focus: boolean) => {
    const at = open ? names.indexOf(open) : -1;
    setOpen(null);
    // before a command runs, so a dialog it opens returns the focus here
    if (focus && at >= 0) buttons.current[at]?.focus();
  };
  // keyboard: ← → between menus, ↑ ↓ within, → / Enter into a submenu, Esc closes
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      const i = names.indexOf(open);
      if (e.key === "Escape") {
        const btn = ref.current?.querySelectorAll<HTMLButtonElement>("[data-menu-button]")[i];
        setOpen(null);
        btn?.focus();
        return;
      }
      const active = document.activeElement as HTMLElement | null;
      if ((e.key === "ArrowRight" || e.key === "ArrowLeft") && !active?.closest("[data-menu-sub]")) {
        const btn = ref.current?.querySelectorAll<HTMLButtonElement>("[data-menu-button]")[(i + (e.key === "ArrowRight" ? 1 : names.length - 1)) % names.length];
        const hasSub = active?.closest("[data-menu-item]")?.getAttribute("aria-haspopup") === "menu";
        if (btn && !(e.key === "ArrowRight" && hasSub)) {
          e.preventDefault();
          const r = btn.getBoundingClientRect();
          setPos({ x: r.left, y: r.bottom + 2 });
          setOpen(names[(i + (e.key === "ArrowRight" ? 1 : names.length - 1)) % names.length]);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // A window resize moves the buttons: the open menu goes back under its own.
  useEffect(() => {
    if (!open) return;
    const follow = () => {
      const btn = [...(ref.current?.querySelectorAll<HTMLButtonElement>("[data-menu-button]") ?? [])].find((b) => b.textContent === open);
      if (!btn) return setOpen(null);
      const r = btn.getBoundingClientRect();
      setPos({ x: r.left, y: r.bottom + 2 });
    };
    window.addEventListener("resize", follow);
    return () => window.removeEventListener("resize", follow);
  }, [open]);

  return (
    <div
      className={`col-start-1 row-start-1 flex min-h-11 min-w-0 items-center gap-1.5 overflow-hidden border border-b-0 border-[var(--chrome-border)] bg-[var(--chrome)] pr-2 pl-4 text-[var(--chrome-fg)] select-none ${
        focused ? "" : "opacity-55"
      }`}
      ref={ref}
      data-tauri-drag-region
    >
      <BrandMark className="size-[calc(var(--sp-unit)*6.25)] shrink-0 text-[var(--chrome-fg)]" />
      <span
        className="pr-2 pl-1 text-[length:var(--fs-xl)] font-bold tracking-[var(--track-wide)] text-[var(--chrome-fg)] [font-family:var(--display)] max-[1100px]:hidden"
        data-tauri-drag-region
      >
        Yes
      </span>
      <div className="flex min-w-0 items-center gap-1" role="menubar" aria-label="Main menu">
        {names.map((name, i) => (
          <Btn
            key={name}
            variant={open === name ? "secondary" : "subtle"}
            size="small"
            data-menu-button=""
            className={`h-[calc(var(--sp-unit)*7.5)] px-3 text-xs font-medium ${open === name ? "bg-[var(--accent)] text-[var(--accent-fg)]" : "text-[var(--chrome-muted)] hover:bg-[var(--chrome-hover)] hover:text-[var(--chrome-fg)]"}`}
            {...({
              ref: (el: HTMLButtonElement | null) => {
                buttons.current[i] = el;
              },
            } as object)}
            role="menuitem"
            tabIndex={tabAt === i ? 0 : -1}
            aria-haspopup="menu"
            aria-expanded={open === name}
            aria-controls={open === name ? `menu-${name}` : undefined}
            onFocus={() => setBarAt(i)}
            onPointerDown={(e) => {
              if (open === name) closeMenu(false);
              else showMenu(name, e.currentTarget);
            }}
            onPointerEnter={(e) => {
              if (open && open !== name) showMenu(name, e.currentTarget);
            }}
            onKeyDown={(e) => {
              // Enter, Space or ↓ opens it on its first item; ← → walk the bar
              if (e.key === "Enter" || e.key === " " || e.key === "ArrowDown") {
                e.preventDefault();
                e.stopPropagation();
                showMenu(name, e.currentTarget);
              } else if (!open && (e.key === "ArrowRight" || e.key === "ArrowLeft")) {
                e.preventDefault();
                const step = e.key === "ArrowRight" ? 1 : names.length - 1;
                buttons.current[(i + step) % names.length]?.focus();
              }
            }}
            // a click with detail 0 comes from the keyboard or a screen reader
            onClick={(e) => {
              if (e.detail !== 0) return;
              if (open === name) closeMenu(true);
              else showMenu(name, e.currentTarget);
            }}
          >
            {name}
          </Btn>
        ))}
      </div>
      <div className="mx-1 h-[var(--sp-4-5)] w-px bg-[var(--chrome-border)]" />
      <Btn
        variant="subtle"
        size="small"
        iconOnly
        className="size-[calc(var(--sp-unit)*7.5)] min-w-[calc(var(--sp-unit)*7.5)] p-0 text-[var(--chrome-muted)] hover:bg-[var(--chrome-hover)] hover:text-[var(--chrome-fg)]"
        aria-label="Save"
        title={`Save design (${mod}S)`}
        onClick={() => saveDocument()}
      >
        <Save width={15} height={15} />
      </Btn>
      <Btn
        variant="subtle"
        size="small"
        iconOnly
        className="size-[calc(var(--sp-unit)*7.5)] min-w-[calc(var(--sp-unit)*7.5)] p-0 text-[var(--chrome-muted)] hover:bg-[var(--chrome-hover)] hover:text-[var(--chrome-fg)]"
        aria-label="Undo"
        title={s.past.length ? `Undo last change (${mod}Z)` : `Nothing to undo (${mod}Z)`}
        onClick={s.undo}
        disabled={!s.past.length}
      >
        <Undo2 width={15} height={15} />
      </Btn>
      <Btn
        variant="subtle"
        size="small"
        iconOnly
        className="size-[calc(var(--sp-unit)*7.5)] min-w-[calc(var(--sp-unit)*7.5)] p-0 text-[var(--chrome-muted)] hover:bg-[var(--chrome-hover)] hover:text-[var(--chrome-fg)]"
        aria-label="Redo"
        title={s.future.length ? `Redo last undone change (${mod}Shift+Z)` : `Nothing to redo (${mod}Shift+Z)`}
        onClick={s.redo}
        disabled={!s.future.length}
      >
        <Redo2 width={15} height={15} />
      </Btn>
      {/* the free space moves the window (desktop); double-click maximises */}
      <Btn
        variant="subtle"
        size="small"
        iconOnly
        className="size-[calc(var(--sp-unit)*7.5)] min-w-[calc(var(--sp-unit)*7.5)] p-0 text-[var(--chrome-muted)] hover:bg-[var(--chrome-hover)] hover:text-[var(--chrome-fg)]"
        aria-label="Command palette"
        title={`Command palette — search any tool or menu command (${mod}K)`}
        onClick={() => s.setDialog("palette")}
      >
        <Search width={15} height={15} />
      </Btn>
      <div className="min-w-6 flex-1 self-stretch max-[900px]:hidden" data-tauri-drag-region />
      <ThemeButton className="size-[calc(var(--sp-unit)*7.5)] min-w-[calc(var(--sp-unit)*7.5)] p-0 text-[var(--chrome-muted)] hover:bg-[var(--chrome-hover)] hover:text-[var(--chrome-fg)]" />
      <WindowControls />
      {open && menus[open] && <Menu key={open} id={`menu-${open}`} items={menus[open]} x={pos.x} y={pos.y} onClose={() => closeMenu(true)} />}
    </div>
  );
}

/** Desktop width with room to show all nine menus in the top bar. */
const WIDE_MENUS_PX = 900;
const WIDE_MENUS_QUERY = `(min-width: ${WIDE_MENUS_PX}px)`;

const wideMenus = () => window.matchMedia(WIDE_MENUS_QUERY).matches;
const serverWide = () => true;

function watchWideMenus(onChange: () => void) {
  const mq = window.matchMedia(WIDE_MENUS_QUERY);
  let wide = mq.matches;
  const check = () => {
    if (mq.matches === wide) return;
    wide = mq.matches;
    onChange();
  };
  mq.addEventListener("change", check);
  window.addEventListener("resize", check);
  return () => {
    mq.removeEventListener("change", check);
    window.removeEventListener("resize", check);
  };
}

/**
 * A dropdown of menu items. Items with a submenu open it to the side (left
 * when there is no room) on hover, → or Enter; ← goes back; a command closes
 * every level.
 */
export function Menu({
  items,
  x,
  y,
  alt,
  up,
  label,
  hints,
  onClose,
  onBack,
  id,
}: {
  items: MenuItem[];
  x: number;
  y: number;
  alt?: number;
  /** Ties the menu to the button that opened it (aria-controls). */
  id?: string;
  /** Opens upwards: `y` is where it ends (a button in the bottom bar). */
  up?: boolean;
  /** A heading for a menu that needs to say what it is (the phone's Canvas menu). */
  label?: string;
  /** Show each command's hint under its name: a thumb has no tooltip. */
  hints?: boolean;
  onClose: () => void;
  onBack?: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [openSub, setOpenSub] = useState<{ i: number; x: number; y: number; alt: number } | null>(null);
  const [place, setPlace] = useState({ x, y });
  // The room beside the anchor. A menu never grows past the window: it scrolls
  // in that room instead of being pushed away from the button that opened it.
  const room = up ? y - 4 : window.innerHeight - y - 4;
  const limit = Math.max(96, room);
  // keep the menu on screen
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    let nx = x;
    if (x + w > window.innerWidth - 4) nx = alt != null ? alt - w : window.innerWidth - w - 4;
    const ny = up ? Math.max(4, y - h) : room >= 96 ? y : Math.max(4, window.innerHeight - h - 4);
    setPlace({ x: Math.max(4, nx), y: ny });
  }, [x, y, alt, up, room]);
  // the same, again, when the window changes size under an open menu
  useEffect(() => {
    const onResize = () => {
      const el = ref.current;
      if (!el) return;
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      const r = up ? y - 4 : window.innerHeight - y - 4;
      let nx = x;
      if (x + w > window.innerWidth - 4) nx = alt != null ? alt - w : window.innerWidth - w - 4;
      const ny = up ? Math.max(4, y - h) : r >= 96 ? y : Math.max(4, window.innerHeight - h - 4);
      setPlace({ x: Math.max(4, nx), y: ny });
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [x, y, alt, up]);
  // a submenu is anchored to the item under the pointer: a resize closes it
  useEffect(() => {
    if (!openSub) return;
    const close = () => setOpenSub(null);
    window.addEventListener("resize", close);
    return () => window.removeEventListener("resize", close);
  }, [openSub]);
  const focusables = () =>
    [...(ref.current?.querySelectorAll<HTMLButtonElement>(":scope > [data-menu-item]") ?? [])].filter(
      (b) => !b.disabled && b.getAttribute("aria-disabled") !== "true",
    );
  // the first item takes the focus (keyboard navigation)
  useEffect(() => {
    focusables()[0]?.focus({ preventScroll: true });
  }, []);
  const showSub = (i: number, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    setOpenSub({ i, x: r.right + 2, y: r.top - 6, alt: r.left - 2 });
  };
  const subItems = openSub ? items[openSub.i] : null;
  // In the page's body, not inside the bar or panel that opened it: a fixed
  // menu inside an element with a backdrop-filter would be placed against that
  // element, so a submenu (and any menu opened from a panel) lands far from
  // the item it belongs to.
  return createPortal(
    <div
      ref={ref}
      id={id}
      className={`fixed z-[50] max-h-[calc(100vh-8px)] overflow-y-auto overscroll-contain rounded-[var(--r-xl)] border border-[var(--border)] bg-[var(--overlay)] p-2 text-[var(--overlay-foreground)] shadow-[var(--shadow-lg)] ${
        onBack ? "min-w-[calc(var(--sp-unit)*52.5)]" : hints ? "min-w-[calc(var(--sp-unit)*68)] max-w-[calc(100vw-8px)]" : "min-w-[calc(var(--sp-unit)*59)]"
      }`}
      data-menu=""
      data-menu-sub={onBack ? "" : undefined}
      data-menu-hint-list={hints ? "" : undefined}
      role="menu"
      aria-label={label}
      style={{ left: place.x, top: place.y, maxHeight: limit}}
      onKeyDown={(e) => {
        if (
          e.target !== document.activeElement ||
          !(e.currentTarget as HTMLElement).contains(e.target as Node) ||
          (e.target as HTMLElement).parentElement !== e.currentTarget
        )
          return;
        const f = focusables();
        const k = f.indexOf(document.activeElement as HTMLButtonElement);
        if (e.key === "Tab") {
          // menus are not where Tab goes: it closes and gives the focus back
          e.preventDefault();
          e.stopPropagation();
          onClose();
          return;
        }
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          e.stopPropagation();
          f[(k + (e.key === "ArrowDown" ? 1 : f.length - 1)) % f.length]?.focus();
        } else if (e.key === "ArrowLeft" && onBack) {
          e.preventDefault();
          e.stopPropagation();
          onBack();
        }
      }}
    >
      {label && (
        <div className="px-2.5 pt-1.5 pb-1 text-[length:var(--fs-xs)] font-semibold tracking-[var(--track-caps)] text-[var(--muted)] uppercase">{label}</div>
      )}
      {items.map((it, i) =>
        it === "-" ? (
          <div key={i} className="mx-1.5 my-1 h-px bg-[var(--border)]" data-menu-sep="" role="separator" />
        ) : (
          <Btn
            key={i}
            variant={openSub?.i === i ? "secondary" : "subtle"}
            size="small"
            data-menu-item=""
            role={it.sub ? "menuitem" : it.checked == null ? "menuitem" : "menuitemcheckbox"}
            aria-checked={it.checked == null ? undefined : it.checked}
            className={`group h-auto w-full justify-start gap-2 rounded-[var(--r-md)] px-2.5 py-1.5 text-left text-[length:var(--fs-md)] font-normal whitespace-normal ${
              hints ? "min-h-11 items-start" : ""
            }`}
            disabled={it.disabled}
            title={it.disabled && it.disabledHint ? it.disabledHint : it.hint}
            aria-haspopup={it.sub ? "menu" : undefined}
            aria-expanded={it.sub ? openSub?.i === i : undefined}
            onPointerEnter={(e) => (it.sub && !it.disabled ? showSub(i, e.currentTarget) : setOpenSub(null))}
            onKeyDown={(e) => {
              if (it.sub && (e.key === "ArrowRight" || e.key === "Enter")) {
                e.preventDefault();
                e.stopPropagation();
                showSub(i, e.currentTarget);
              }
            }}
            onClick={(e) => {
              if (it.sub) return showSub(i, e.currentTarget);
              onClose();
              it.run?.();
            }}
          >
            <span className="inline-flex w-[calc(var(--sp-unit)*3.75)] flex-none justify-center [&>svg]:opacity-85">
              {it.checked ? <Check width={13} height={13} /> : it.icon && <it.icon width={14} height={14} />}
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-px">
              <span className="[overflow-wrap:break-word]">{it.label}</span>
              {hints && (it.disabled && it.disabledHint ? it.disabledHint : it.hint) && (
                <span className="block text-[length:var(--fs-xs)] leading-[var(--lh-ui)] font-normal whitespace-normal text-[var(--muted)]">
                  {it.disabled && it.disabledHint ? it.disabledHint : it.hint}
                </span>
              )}
            </span>
            {it.kbd && (
              <span className="ml-auto shrink-0 font-mono text-[length:var(--fs-2xs)] text-[var(--muted)] group-hover:text-inherit group-focus-visible:text-inherit">
                {it.kbd}
              </span>
            )}
            {it.sub && <ChevronRight width={13} height={13} className="ml-auto shrink-0 opacity-60" />}
          </Btn>
        ),
      )}
      {openSub && subItems && subItems !== "-" && subItems.sub && (
        <Menu
          items={subItems.sub}
          x={openSub.x}
          y={openSub.y}
          alt={openSub.alt}
          onClose={onClose}
          onBack={() => {
            const i = openSub.i;
            setOpenSub(null);
            ref.current?.querySelectorAll<HTMLElement>(":scope > [data-menu-item], :scope > [data-menu-sep]")[i]?.focus();
          }}
        />
      )}
    </div>,
    document.body,
  );
}
