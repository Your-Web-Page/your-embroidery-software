// The editor opens after the one auth key from the server's environment is
// accepted. There are no accounts, email addresses or passwords. The key is
// typed once on this screen, and the session stays on this device.

import { KeyRound, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import App from "../App";
import { openDroppedFile, openLaunchFiles } from "../lib/actions";
import { setGateOpen, takeDroppedFile } from "../lib/pendingDrop";
import { CloudAuthError, cloudAuthKey, cloudMe, cloudServerUrl, savedCloudUser, setCloudServerUrl, signedIn, type CloudUser } from "../lib/cloud";
import { storedCloudAccountKey } from "../lib/cloudAuth";
import { cloudAutosaveAfterSignIn, cloudAutosaveForget } from "../lib/cloudSync";
import { syncMachineSettings } from "../lib/cloudSettings";
import { hydrateSettings } from "../lib/serverSettings";
import { autosaveEditedAt, clearAutosave, emptyDoc, flushAutosave, loadAutosave, setAutosaveOwner, useStore } from "../store";
import { isTauri } from "../lib/platform";
import { WindowControls } from "./WindowControls";

let launchOpened = false;

function openLaunchOnce(): void {
  if (launchOpened) return;
  launchOpened = true;
  void openLaunchFiles();
}

/** Open the desktop's launch file and a file dropped on the gate, after the editor exists. */
function openPendingFiles(): void {
  openLaunchOnce();
  const dropped = takeDroppedFile();
  if (dropped) void openDroppedFile(dropped);
}

const errorMessage = (e: unknown) => (e instanceof Error && e.message ? e.message : "Something went wrong. Try again.");

/**
 * Put this workspace's recovery copy back before the editor mounts. The store
 * is reset first: a token whose server changed may have loaded another
 * workspace's tabs before validation, and those must not show up here.
 */
function restoreAccount(account: CloudUser): void {
  const owner = storedCloudAccountKey() ?? String(account.id);
  const autosave = useStore.getState().prefs.autosave;
  setAutosaveOwner(owner);
  let restored = autosave ? loadAutosave() : null;
  let legacyOwner: string | null = null;
  let migrated = false;
  if (!restored && autosave) {
    // The old per-account key from before the server was part of it.
    legacyOwner = String(account.id);
    setAutosaveOwner(legacyOwner);
    restored = loadAutosave();
    migrated = !!restored;
  }
  if (!restored && autosave) {
    // The copy from before recovery copies were per account: give it to the
    // first account validated after the update, then move it to that account.
    legacyOwner = null;
    setAutosaveOwner(null);
    restored = loadAutosave();
    migrated = !!restored;
  }
  setAutosaveOwner(owner);
  // another workspace's cloud copy is not this one's
  cloudAutosaveForget();
  // nothing to restore: a blank hoop behind the start screen, no design of its own
  const blank = { id: "blank", doc: emptyDoc(), dirty: false, recentId: null };
  useStore.getState().restoreTabs(restored ? restored.tabs : [blank], restored ? restored.active : blank.id);
  // unlocking opens the start screen, with these designs behind it
  useStore.getState().set({ home: true });
  if (migrated) {
    flushAutosave();
    if (legacyOwner !== null) {
      setAutosaveOwner(legacyOwner);
      clearAutosave();
    }
    setAutosaveOwner(null);
    clearAutosave();
    setAutosaveOwner(owner);
  }
  // Once the editor shows these designs: the server's copy is used when it was
  // saved after this device's last change (lib/cloudSync). Deferred, so the
  // editor is mounted when a newer one replaces what it restored.
  const editedAt = restored ? autosaveEditedAt() : 0;
  setTimeout(() => cloudAutosaveAfterSignIn(editedAt), 0);
}

export function AuthGate() {
  const [user, setUser] = useState<CloudUser | null>(null);
  const [checking, setChecking] = useState(() => signedIn());
  const [server, setServer] = useState(() => cloudServerUrl());
  const [key, setKey] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // A saved token is checked with the server before the editor opens. A token
  // the server no longer accepts shows the unlock form; a server that cannot
  // be reached at all (this device is offline) opens the editor with the
  // account the device already unlocked as, and the designs it holds.
  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        if (signedIn()) {
          let saved: CloudUser | null = null;
          let offline = false;
          try {
            saved = await cloudMe();
          } catch (e) {
            // A rejected token is not offline use: the key is asked for again.
            // No answer means offline, and this device's own copy opens.
            if (e instanceof CloudAuthError) throw e;
            offline = true;
            saved = savedCloudUser();
          }
          if (!live) return;
          if (!saved) {
            setChecking(false);
            return;
          }
          // The workspace's machines first: the dialogs show what this server
          // keeps, not what another server left here. Offline these requests
          // fail, and this device keeps its own machines (lib/cloudSettings).
          await syncMachineSettings().catch(() => undefined);
          if (!live) return;
          restoreAccount(saved);
          setUser(saved);
          setTimeout(openPendingFiles, 0);
          if (offline)
            setTimeout(
              () => useStore.getState().toast("Offline: your designs open from this device. Yes Cloud saves when the server answers again.", "info"),
              0,
            );
          return;
        }
        if (live) setChecking(false);
      } catch (e) {
        if (!live) return;
        setError(errorMessage(e));
        setChecking(false);
      }
    })();
    return () => {
      live = false;
    };
  }, []);

  // While this screen is up, a dropped file waits for the workspace (boot.tsx
  // holds it); once the editor is shown, drops open as usual.
  useEffect(() => {
    setGateOpen(!user);
    return () => setGateOpen(false);
  }, [user]);

  // A session the server no longer accepts reloads into this screen.
  useEffect(() => {
    const signedOut = () => window.location.reload();
    window.addEventListener("yes-cloud-signed-out", signedOut);
    return () => window.removeEventListener("yes-cloud-signed-out", signedOut);
  }, []);

  // A session the server ended (its auth key changed, or the device signed out
  // elsewhere) is noticed when this window comes back to the front, when the
  // network returns, and once a minute while it stays open. A server that does
  // not answer (offline) keeps the editor open, as at launch.
  useEffect(() => {
    if (!user) return;
    const check = () => {
      if (document.visibilityState === "hidden") return;
      void cloudMe().catch(() => undefined);
    };
    const timer = setInterval(check, 60_000);
    window.addEventListener("focus", check);
    window.addEventListener("online", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", check);
      window.removeEventListener("online", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [user]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!key.trim()) return;
    setBusy(true);
    setError(null);
    try {
      setCloudServerUrl(server);
      const opened = await cloudAuthKey(key);
      await hydrateSettings();
      await syncMachineSettings().catch(() => undefined);
      restoreAccount(opened);
      setUser(opened);
      setTimeout(openPendingFiles, 0);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (user) return <App />;

  return (
    <div className={`auth-screen ${isTauri ? "desktop" : ""}`}>
      {isTauri && (
        <div className="auth-titlebar" data-tauri-drag-region>
          <img className="auth-titlebar-mark" src="/icon.svg" alt="" draggable={false} data-tauri-drag-region />
          <span className="auth-titlebar-name" data-tauri-drag-region>
            Yes
          </span>
          <div className="title-drag" data-tauri-drag-region />
          <WindowControls />
        </div>
      )}
      <aside className="auth-pitch">
        <img className="auth-logo" src="/icon.svg" alt="" width={56} height={56} />
        <div>
          <p className="auth-kicker">Yes</p>
          <h1>Make something worth stitching.</h1>
        </div>
        <p className="auth-lead">Draw, digitize, letter and export machine embroidery — your designs stay on your own server.</p>
        <ul className="auth-points">
          <li>One auth key opens the editor. There are no accounts to create.</li>
          <li>Your saved designs and machine settings stay together on this server.</li>
          <li>No telemetry, and nothing is uploaded until you choose it.</li>
        </ul>
      </aside>

      <main className="auth-panel">
        <div className="auth-card">
          {checking ? (
            <div className="auth-checking" role="status" aria-live="polite">
              <Loader2 className="auth-spinner" size={22} />
              <h2>Opening your designs…</h2>
              <p className="hint">Checking the auth key with {server.replace(/^https?:\/\//, "")}.</p>
            </div>
          ) : (
            <>
              <div className="auth-head">
                <KeyRound size={18} />
                <h2>Unlock the editor</h2>
              </div>
              <p className="hint auth-intro">Enter the auth key set in the server's .env file.</p>

              <form className="auth-form" onSubmit={submit}>
                <label className="field">
                  <span>Auth key</span>
                  <input
                    className="input"
                    type="password"
                    autoComplete="current-password"
                    spellCheck={false}
                    autoFocus
                    value={key}
                    onChange={(e) => setKey(e.target.value)}
                    required
                    aria-label="Auth key"
                  />
                </label>
                {error && (
                  <p className="hint cloud-error" role="alert">
                    {error}
                  </p>
                )}
                <button className="btn primary auth-submit" type="submit" disabled={busy || !key.trim()}>
                  {busy ? <Loader2 className="auth-spinner" size={14} /> : <KeyRound size={14} />}
                  {busy ? "Opening…" : "Unlock"}
                </button>
              </form>

              <details className="auth-server">
                <summary>Server</summary>
                <label className="field">
                  <span>Address</span>
                  <input
                    className="input"
                    type="url"
                    value={server}
                    spellCheck={false}
                    onChange={(e) => setServer(e.target.value)}
                    onBlur={() => {
                      setCloudServerUrl(server);
                      setServer(cloudServerUrl());
                    }}
                    placeholder="https://embroidery.yourwebpage.ca"
                    aria-label="Yes server address"
                  />
                </label>
                <p className="hint">Where your designs live. Leave it as it is unless you run your own Yes server.</p>
              </details>

              <p className="hint auth-privacy">The editor opens with this key. Your designs and machine settings stay on your Yes server.</p>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
