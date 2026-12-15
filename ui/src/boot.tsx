import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";
import { emptyDoc, flushAutosave, loadAutosave, tabsWithChanges, useStore } from "./store";
import { engine } from "./engine/client";
import { openDroppedFile, openLaunchFiles, openLaunchedFile } from "./lib/actions";
import { setFabricDefaults } from "./lib/geometry";
import { calibratedDefaults } from "./lib/calibration";
import { newObjectDefaults } from "./lib/fabricPresets";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { AuthGate } from "./components/AuthGate";
import { accountsRequired, adoptServedBy } from "./lib/cloud";
import { gateOpen, holdDroppedFile, setGateOpen, takeDroppedFile } from "./lib/pendingDrop";
import { isTauri } from "./lib/platform";
import { listenAndroidBack } from "./lib/androidBack";
import { overlayOpen } from "./lib/overlay";
import { applyTheme } from "./lib/theme";

// New objects start from the fabric's pull compensation, the design's preset,
// if one is on, and the fabric's calibrated numbers on top (Calibrate fabric…).
setFabricDefaults(() => {
  const doc = useStore.getState().doc;
  return newObjectDefaults(doc, calibratedDefaults(doc.fabric));
});

// Restore the last session (when autosave is on), every design in its own
// tab, or start on a blank hoop. A restored design with changes not in a file
// stays unsaved. Either way the start screen is first; its table shows these
// designs and can open them again.
const restored = useStore.getState().prefs.autosave ? loadAutosave() : null;
if (restored) useStore.getState().restoreTabs(restored.tabs, restored.active);
// nothing to restore: the editor opens on a blank hoop, with no design of its own
else useStore.setState({ doc: emptyDoc(), saved: true, recentId: null, past: [], future: [] });
useStore.setState({ home: true });
// leaving: the last edits go into the autosave (it waits 600 ms after an edit)
window.addEventListener("pagehide", () => void flushAutosave());
// A reload or a closed tab loses unsaved designs when the autosave is off: ask
// first, the way the desktop app asks when its window closes.
window.addEventListener("beforeunload", (e) => {
  const kept = flushAutosave();
  if (isTauri) return;
  // with autosave on, a design too big for the recovery copy is lost too
  if (!kept && tabsWithChanges(useStore.getState()).length) {
    e.preventDefault();
    e.returnValue = "";
  }
});
// Desktop: closing the window. With autosave on the design comes back at the
// next start; without it, unsaved changes are asked about first.
if (isTauri)
  void import("@tauri-apps/api/window").then(({ getCurrentWindow }) =>
    getCurrentWindow().onCloseRequested((e) => {
      // what the autosave couldn't keep (it's off, or the design didn't fit) is asked about
      const kept = flushAutosave();
      const s = useStore.getState();
      // with the autosave off, every design with changes not in a file is asked about
      const lost = tabsWithChanges(s).length;
      if (
        !kept &&
        lost &&
        !confirm(
          `Close Your Embroidery Software without saving? ${lost === 1 ? "One design has changes" : `${lost} designs have changes`} since the last save, and they'll be lost.`,
        )
      )
        e.preventDefault();
    }),
  );
applyTheme(useStore.getState().theme);

// Android's Back closes what is in front (a sheet, a dialog, a tool) before it
// leaves the app — see lib/androidBack.ts.
listenAndroidBack();

// The browser build installs as an app: the manifest (public/manifest.webmanifest)
// and a service worker are what a browser asks for. The worker keeps no cache.
if (!isTauri && import.meta.env.PROD && "serviceWorker" in navigator) {
  void navigator.serviceWorker.register("/sw.js").catch(() => {
    // no worker: the page still works, it just cannot be installed
  });
}

// A file the installed app was opened with (the manifest's file_handlers) comes
// through launchQueue: it opens like a dropped file, or waits on the sign-in screen.
type LaunchQueue = { setConsumer: (consumer: (params: { files?: { getFile: () => Promise<File> }[] }) => void) => void };
const launchQueue = (window as unknown as { launchQueue?: LaunchQueue }).launchQueue;
if (!isTauri && launchQueue) {
  launchQueue.setConsumer((params) => {
    void (async () => {
      for (const handle of params.files ?? []) {
        const file = await handle.getFile().catch(() => null);
        if (!file) continue;
        if (gateOpen()) holdDroppedFile(file);
        else await openLaunchedFile(file);
      }
    })();
  });
}

/**
 * The editor opens only after an account is signed in. A server started with
 * its CMS off (CMS_DISABLE) is the exception: there are no accounts there, so
 * it opens straight into the editor.
 */
function Root() {
  const [accounts, setAccounts] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    // an app opened from a server starts on that server; the sign-in screen
    // then shows the address it found
    void accountsRequired().then(async (on) => {
      await adoptServedBy();
      if (!live) return;
      setGateOpen(on);
      setAccounts(on);
      // Nothing to sign in to, so the editor opens now: a launch file, and one
      // dropped while the health answer was pending, comes with it.
      if (!on) {
        void openLaunchFiles();
        const held = takeDroppedFile();
        if (held) void openDroppedFile(held);
      }
    });
    return () => {
      live = false;
    };
  }, []);
  if (accounts === null) return <div className="h-screen bg-[var(--bg)]" aria-hidden="true" />;
  return accounts ? <AuthGate /> : <App />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary>
      <Root />
    </ErrorBoundary>
  </StrictMode>,
);

// A file dropped anywhere opens like one dropped on the canvas (the panels,
// menus and timeline have no drop zone: the window would navigate to the file).
window.addEventListener("dragover", (e) => {
  if (e.dataTransfer?.types.includes("Files")) e.preventDefault();
});
window.addEventListener("drop", (e) => {
  const f = e.dataTransfer?.files?.[0];
  if (!f || e.defaultPrevented) return;
  e.preventDefault();
  if (overlayOpen()) return;
  // On the sign-in screen the account's workspace replaces the store after
  // signing in, so the file waits there and opens with the account's designs.
  if (gateOpen()) holdDroppedFile(f);
  else void openDroppedFile(f);
});

// A desktop window painted before its fonts and icons were ready keeps those
// parts as they were drawn: plain squares where icons go, the menu's labels
// overlapping, and the right of the window left unpainted by a frame that came
// before it was its final size. Once the fonts are in, a resize of one pixel
// and back makes the web view paint the whole page again. The browser draws
// its page whole, so this is only for the app.
if (isTauri) {
  const repaint = () => {
    const s = document.documentElement.style;
    s.setProperty("--boot-repaint", "0px");
    requestAnimationFrame(() => requestAnimationFrame(() => s.removeProperty("--boot-repaint")));
  };
  void (document.fonts?.ready ?? Promise.resolve()).then(() => {
    // two frames on, so the first painted frame is already there to replace
    requestAnimationFrame(() => requestAnimationFrame(repaint));
  });
}

// dev builds, and production builds made with VITE_PERF=1 for profiling
if (import.meta.env.DEV || import.meta.env.VITE_PERF) Object.assign(window, { __store: useStore, __engine: engine });
