// The editor is for signed-in accounts: this screen is shown until the saved
// Yes Cloud token is checked, or a new account is created and signed in.
// Accounts and their saved designs live on the Yes server; the editor itself
// stays local, so nothing here is sent anywhere except the account request.

import { Cloud, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import App from "../App";
import { openDroppedFile, openLaunchFiles } from "../lib/actions";
import { setGateOpen, takeDroppedFile } from "../lib/pendingDrop";
import { cloudChangePassword, cloudLogin, cloudMe, cloudRegister, cloudServerUrl, setCloudServerUrl, signedIn, type CloudUser } from "../lib/cloud";
import { storedCloudAccountKey } from "../lib/cloudAuth";
import { cloudAutosaveAfterSignIn, cloudAutosaveForget } from "../lib/cloudSync";
import { syncMachineSettings } from "../lib/cloudSettings";
import { hydrateSettings } from "../lib/serverSettings";
import { clearAutosave, emptyDoc, flushAutosave, loadAutosave, setAutosaveOwner, useStore } from "../store";
import { isTauri } from "../lib/platform";
import { WindowControls } from "./WindowControls";

type Mode = "signin" | "signup" | "password";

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
 * Put this account's recovery copy back before the editor mounts. The store is
 * reset first: a token whose server changed may have loaded the old account's
 * tabs before validation, and those must not show up under this account.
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
  // another account's cloud copy is not this one's
  cloudAutosaveForget();
  // nothing to restore: a blank hoop behind the start screen, no design of its own
  const blank = { id: "blank", doc: emptyDoc(), dirty: false, recentId: null };
  useStore.getState().restoreTabs(restored ? restored.tabs : [blank], restored ? restored.active : blank.id);
  // a sign-in is a new session: start at the start screen, with these designs open behind it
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
  // Once the editor shows these designs: the account's Yes Cloud has the latest
  // from another computer when it was saved after this device's last change
  // (lib/cloudSync). Deferred, so the editor is mounted when a newer one replaces the sample.
  setTimeout(() => cloudAutosaveAfterSignIn(restored ? autosaveEditedAt() : 0), 0);
}

/** When this device last changed the designs it restores: the recovery copy's write time. */
function autosaveEditedAt(): number {
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key?.startsWith("yes.autosave.edited.")) continue;
    const at = Number(localStorage.getItem(key));
    if (Number.isFinite(at) && at > 0) return at;
  }
  return 0;
}

export function AuthGate() {
  const [user, setUser] = useState<CloudUser | null>(null);
  const [checking, setChecking] = useState(() => signedIn());
  const [mode, setMode] = useState<Mode>("signin");
  const [server, setServer] = useState(() => cloudServerUrl());
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // A saved token is checked with the server before the editor opens; 401s
  // clear it and the sign-in screen comes back. A network failure keeps the
  // screen up with its error rather than letting the editor through.
  useEffect(() => {
    if (!signedIn()) {
      setChecking(false);
      return;
    }
    let live = true;
    void cloudMe()
      .then(async (u) => {
        if (!live || !u) return;
        // This account's machines first: the dialogs then show what the
        // account keeps, not what the last signed-in account had here.
        await syncMachineSettings().catch(() => undefined);
        if (!live) return;
        restoreAccount(u);
        setUser(u);
        setTimeout(openPendingFiles, 0);
      })
      .catch((e) => {
        if (live) setError(errorMessage(e));
      })
      .finally(() => {
        if (live) setChecking(false);
      });
    return () => {
      live = false;
    };
  }, []);

  // While this screen is up, a dropped file waits for the account's workspace
  // (boot.tsx holds it); once the editor is shown, drops open as usual.
  useEffect(() => {
    setGateOpen(!user);
    return () => setGateOpen(false);
  }, [user]);

  // Signing out (or a session the server no longer accepts) reloads into this
  // screen, so the previous account's design is not left in the editor.
  useEffect(() => {
    const signedOut = () => window.location.reload();
    window.addEventListener("yes-cloud-signed-out", signedOut);
    return () => window.removeEventListener("yes-cloud-signed-out", signedOut);
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === "signup" && password.length < 8) {
      setError("Use a password of at least 8 characters.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      setCloudServerUrl(server);
      // A password change needs the account signed in first (an account carried
      // over from an older server has no password this server can check); every
      // device is then signed out, so it ends on this screen with a new one.
      if (mode === "password") {
        await cloudLogin(email, password);
        if (newPassword.length < 8) {
          setError("Use a new password of at least 8 characters.");
          return;
        }
        await cloudChangePassword(password, newPassword);
        setPassword("");
        setNewPassword("");
        setMode("signin");
        setError(null);
        return;
      }
      const account = mode === "signup" ? await cloudRegister(email, password, name) : await cloudLogin(email, password);
      setPassword("");
      // Settings are per account and the editor read the old ones at boot:
      // adopt this account's server settings before the editor opens.
      await hydrateSettings();
      // The machines and hoops the account keeps in its record on the server.
      await syncMachineSettings().catch(() => undefined);
      // Taken after the requests: a file dropped while signing in is held too.
      const pending = takeDroppedFile();
      if (pending) {
        // A file was dropped on the gate: open it now, rather than reloading
        // and losing it.
        restoreAccount(account);
        setUser(account);
        setTimeout(() => {
          openLaunchOnce();
          void openDroppedFile(pending);
        }, 0);
        return;
      }
      window.location.reload();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const switchMode = () => {
    setMode((m) => (m === "signin" ? "signup" : "signin"));
    setPassword("");
    setNewPassword("");
    setError(null);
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
        <p className="auth-lead">Draw, digitize, letter and export machine embroidery — with your designs kept to your account.</p>
        <ul className="auth-points">
          <li>Your saved designs open on any computer you sign in to.</li>
          <li>AI help runs through your own server; the key never reaches this page.</li>
          <li>No telemetry, and nothing is uploaded until you choose it.</li>
        </ul>
      </aside>

      <main className="auth-panel">
        <div className="auth-card">
          {checking ? (
            <div className="auth-checking" role="status" aria-live="polite">
              <Loader2 className="auth-spinner" size={22} />
              <h2>Signing you in…</h2>
              <p className="hint">Checking your account with {server.replace(/^https?:\/\//, "")}.</p>
            </div>
          ) : (
            <>
              <div className="auth-head">
                <Cloud size={18} />
                <h2>{mode === "signin" ? "Sign in" : mode === "signup" ? "Create your account" : "Change your password"}</h2>
              </div>
              <p className="hint auth-intro">
                {mode === "signin"
                  ? "Use the Yes account that keeps your saved designs."
                  : mode === "signup"
                    ? "One account keeps your designs and settings together on this server."
                    : "Sign in, then choose the password this server will use from now on."}
              </p>

              <form className="auth-form" onSubmit={submit}>
                {mode === "signup" && (
                  <label className="field">
                    <span>
                      Name <span className="stat">(optional)</span>
                    </span>
                    <input className="input" type="text" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} aria-label="Name" />
                  </label>
                )}
                <label className="field">
                  <span>Email</span>
                  <input
                    className="input"
                    type="email"
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    autoFocus
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    aria-label="Email"
                  />
                </label>
                <label className="field">
                  <span>Password</span>
                  <input
                    className="input"
                    type="password"
                    autoComplete={mode === "signup" ? "new-password" : "current-password"}
                    minLength={mode === "signup" ? 8 : undefined}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    aria-label="Password"
                  />
                </label>
                {mode === "password" && (
                  <label className="field">
                    <span>New password</span>
                    <input
                      className="input"
                      type="password"
                      autoComplete="new-password"
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      required
                      aria-label="New password"
                    />
                  </label>
                )}
                {mode === "signup" && (
                  <p className="hint auth-password-hint">At least 8 characters. The first account on a new server becomes its administrator.</p>
                )}
                {mode === "password" && (
                  <p className="hint auth-password-hint">At least 8 characters. Every device is signed out, and you sign in again with the new one.</p>
                )}
                {error && (
                  <p className="hint cloud-error" role="alert">
                    {error}
                  </p>
                )}
                <button
                  className="btn primary auth-submit"
                  type="submit"
                  disabled={busy || !email.trim() || !password || (mode === "password" && newPassword.length < 8)}
                >
                  {busy ? <Loader2 className="auth-spinner" size={14} /> : <Cloud size={14} />}
                  {busy
                    ? mode === "signup"
                      ? "Creating your account…"
                      : "Signing in…"
                    : mode === "signin"
                      ? "Sign in"
                      : mode === "signup"
                        ? "Create account"
                        : "Change password"}
                </button>
              </form>

              {mode === "password" && (
                <p className="auth-switch">
                  <button className="btn sm ghost" type="button" onClick={switchMode} disabled={busy}>
                    Back to sign in
                  </button>
                </p>
              )}

              <p className="auth-switch">
                {mode === "signin" ? "New to Yes?" : "Already have an account?"}{" "}
                <button className="btn sm ghost" type="button" onClick={switchMode} disabled={busy}>
                  {mode === "signin" ? "Create an account" : "Sign in instead"}
                </button>
              </p>

              {mode === "signin" && (
                <p className="auth-switch">
                  <button
                    className="btn sm ghost"
                    type="button"
                    onClick={() => (setMode("password"), setError(null), setPassword(""), setNewPassword(""))}
                    disabled={busy}
                  >
                    Change my password
                  </button>
                </p>
              )}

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
                <p className="hint">Where your account lives. Leave it as it is unless you run your own Yes server.</p>
              </details>

              <p className="hint auth-privacy">The editor opens only after you sign in. Your account and saved designs stay on your Yes server.</p>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
