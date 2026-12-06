// Android's Back button, answered in the app's own order before the system
// leaves: a sheet in front of the phone shell closes, a dialog closes, a tool
// in hand goes back to Select, and only then does Back leave the app.
//
// Tauri reports the press through app's `onBackButtonPress` (Android only),
// and registering a handler takes the default away — so every press is
// answered: the first handler that has something to close takes it, the last
// exits on purpose.

import { useEffect, useRef } from "react";
import { useStore } from "../store";
import { isTauri } from "./platform";

type Handler = () => boolean;
const handlers = new Set<Handler>();

/** Registers a Back handler for while `active`; it answers whether it closed something. */
export function useAndroidBack(onBack: () => void, active: boolean): void {
  const latest = useRef(onBack);
  latest.current = onBack;
  useEffect(() => {
    if (!active) return;
    const h: Handler = () => {
      latest.current();
      return true;
    };
    handlers.add(h);
    return () => {
      handlers.delete(h);
    };
  }, [active]);
}

let wired = false;

/** Starts listening for the system's Back once (Android only; nowhere else does it fire). */
export function listenAndroidBack(): void {
  if (wired || !isTauri) return;
  wired = true;
  void import("@tauri-apps/api/app").then(async ({ onBackButtonPress, exit }) => {
    await onBackButtonPress(() => {
      // the most recent handler (a sheet in front) goes first
      for (const h of [...handlers].reverse()) if (h()) return;
      const s = useStore.getState();
      if (s.dialog) return s.setDialog(null);
      if (s.tool !== "select") return s.setTool("select");
      void exit();
    });
  });
}
