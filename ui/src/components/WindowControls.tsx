// Window caption buttons for the desktop app (the native frame is off:
// tauri.conf.json "decorations": false). The menu bar is the title bar:
// elements with data-tauri-drag-region move the window, a double-click on
// them maximises. Nothing is shown in the browser.

import { CopyTransparent, Minus, Square, Xmark } from "@gravity-ui/icons";
import { useEffect, useState } from "react";
import { isTauri } from "../lib/platform";
import { Btn } from "./ui";

type Win = Awaited<ReturnType<typeof getWindow>>;
const getWindow = async () => (await import("@tauri-apps/api/window")).getCurrentWindow();

/** Whether the window is maximised and focused (desktop only). */
function useWindowState(): { win: Win | null; maximized: boolean; focused: boolean } {
  const [win, setWin] = useState<Win | null>(null);
  const [maximized, setMaximized] = useState(false);
  const [focused, setFocused] = useState(true);
  useEffect(() => {
    if (!isTauri) return;
    let live = true;
    const offs: (() => void)[] = [];
    void getWindow().then(async (w) => {
      if (!live) return;
      setWin(w);
      const sync = async () => live && setMaximized(await w.isMaximized());
      await sync();
      offs.push(await w.onResized(sync));
      offs.push(await w.onFocusChanged(({ payload }) => live && setFocused(payload)));
    });
    return () => {
      live = false;
      offs.forEach((f) => f());
    };
  }, []);
  return { win, maximized, focused };
}

/** Keeps the native window title (taskbar, Alt-Tab) in step with the design. */
export function useWindowTitle(title: string) {
  useEffect(() => {
    document.title = title;
    if (isTauri) void getWindow().then((w) => w.setTitle(title).catch(() => {}));
  }, [title]);
}

/** Focus state of the window, for dimming the title bar when inactive. */
export function useWindowFocused(): boolean {
  return useWindowState().focused;
}

export function WindowControls() {
  const { win, maximized } = useWindowState();
  if (!isTauri) return null;
  return (
    <div className="ml-1 flex flex-none self-stretch">
      <Btn
        variant="subtle"
        size="small"
        iconOnly
        className="size-7 min-w-7 p-0 text-[var(--chrome-fg)] hover:bg-[var(--chrome-hover)]"
        title="Minimise window"
        aria-label="Minimise window"
        onClick={() => win?.minimize()}
      >
        <Minus width={10} height={10} aria-hidden />
      </Btn>
      <Btn
        variant="subtle"
        size="small"
        iconOnly
        className="size-7 min-w-7 p-0 text-[var(--chrome-fg)] hover:bg-[var(--chrome-hover)]"
        title={maximized ? "Restore window size" : "Maximise window"}
        aria-label={maximized ? "Restore window size" : "Maximise window"}
        onClick={() => win?.toggleMaximize()}
      >
        {maximized ? <CopyTransparent width={10} height={10} aria-hidden /> : <Square width={10} height={10} aria-hidden />}
      </Btn>
      <Btn
        variant="subtle"
        size="small"
        iconOnly
        className="size-7 min-w-7 p-0 text-[var(--chrome-fg)] hover:bg-[var(--win-close)] hover:text-[var(--danger-foreground)]"
        title="Close window"
        aria-label="Close window"
        onClick={() => win?.close()}
      >
        <Xmark width={10} height={10} aria-hidden />
      </Btn>
    </div>
  );
}
