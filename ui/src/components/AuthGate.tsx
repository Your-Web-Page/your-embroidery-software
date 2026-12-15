// The editor opens after the one auth key from the server's environment is
// accepted. There are no accounts, email addresses or passwords. Nothing is
// kept on the device, so the key is asked each time the app opens.

import { Key as KeyRound } from "@gravity-ui/icons";
import { Alert, Button, Card, Description, Disclosure, Form, Input, Label, Separator, Spinner, TextField } from "@heroui/react";
import { useEffect, useState } from "react";
import App from "../App";
import { openDroppedFile, openLaunchFiles } from "../lib/actions";
import { setGateOpen, takeDroppedFile } from "../lib/pendingDrop";
import { CloudAuthError, cloudAuthKey, cloudMe, cloudServerUrl, savedCloudUser, setCloudServerUrl, signedIn, type CloudUser } from "../lib/cloud";
import { storedCloudAccountKey } from "../lib/cloudAuth";
import { cloudAutosaveAfterSignIn, cloudAutosaveForget } from "../lib/cloudSync";
import { syncMachineSettings } from "../lib/cloudSettings";
import { hydrateSettings, refreshSettings } from "../lib/serverSettings";
import { autosaveEditedAt, clearAutosave, emptyDoc, flushAutosave, loadAutosave, reloadSettings, setAutosaveOwner, useStore } from "../store";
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
          await hydrateSettings().catch(() => false);
          reloadSettings();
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
      void refreshSettings()
        .then((changed) => {
          if (changed) reloadSettings();
        })
        .catch(() => undefined);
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
      reloadSettings();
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
    <div className={`grid min-h-screen grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] bg-background text-foreground max-[860px]:grid-cols-1 ${isTauri ? "grid-rows-[auto_minmax(0,1fr)]" : ""}`}>
      {isTauri && (
        <div className="col-span-full flex min-h-10 items-center gap-2 border-b border-border bg-surface-secondary px-2" data-tauri-drag-region>
          <img className="size-4 rounded-xs" src="/icon.svg" alt="" draggable={false} data-tauri-drag-region />
          <span className="text-sm text-muted" data-tauri-drag-region>
            Yes
          </span>
          <div className="min-w-6 flex-1 self-stretch" data-tauri-drag-region />
          <WindowControls />
        </div>
      )}
      <aside className="flex flex-col justify-center gap-6 border-r border-border bg-surface p-6 max-[860px]:hidden">
        <img className="size-14 rounded-lg shadow-surface" src="/icon.svg" alt="" width={56} height={56} />
        <div>
          <p className="mb-2 mt-0 text-xs font-semibold uppercase tracking-widest text-accent">Yes</p>
          <h1 className="m-0 max-w-[15ch] text-2xl font-semibold leading-snug">Make something worth stitching.</h1>
        </div>
        <p className="m-0 max-w-[42ch] text-lg leading-loose text-muted">Draw, digitize, letter and export machine embroidery — your designs stay on your own server.</p>
        <ul className="m-0 grid list-none gap-2.5 p-0 text-sm leading-normal text-muted">
          <li className="relative pl-4 before:absolute before:left-0 before:top-1.5 before:size-1.5 before:rounded-full before:bg-accent before:content-['']">One auth key opens the editor. There are no accounts to create.</li>
          <li className="relative pl-4 before:absolute before:left-0 before:top-1.5 before:size-1.5 before:rounded-full before:bg-accent before:content-['']">Your saved designs and machine settings stay together on this server.</li>
          <li className="relative pl-4 before:absolute before:left-0 before:top-1.5 before:size-1.5 before:rounded-full before:bg-accent before:content-['']">No telemetry, and nothing is uploaded until you choose it.</li>
        </ul>
      </aside>

      <main className="flex items-center justify-center p-6 max-[860px]:p-4">
        <Card className="w-full max-w-md p-2 shadow-overlay">
          {checking ? (
            <Card.Content className="flex flex-col items-center gap-2 py-8 text-center" role="status" aria-live="polite">
              <Spinner />
              <h2 className="mt-2 text-xl font-semibold">Opening your designs…</h2>
              <p className="text-sm text-muted">Checking the auth key with {server.replace(/^https?:\/\//, "")}.</p>
            </Card.Content>
          ) : (
            <>
              <Card.Header>
                <Card.Title className="flex items-center gap-2 text-2xl font-semibold">
                  <KeyRound width={18} height={18} className="text-accent" />
                  Unlock the editor
                </Card.Title>
                <Card.Description>
                  Enter the auth key set in the server's .env file. It is asked each time the app opens; nothing is kept on this device.
                </Card.Description>
              </Card.Header>
              <Card.Content className="flex flex-col gap-4">
                <Form className="grid gap-3" onSubmit={submit}>
                  <TextField isRequired value={key} onChange={setKey}>
                    <Label>Auth key</Label>
                    <Input
                      type="password"
                      autoComplete="current-password"
                      spellCheck={false}
                      autoFocus
                      fullWidth
                    />
                  </TextField>
                  {error && (
                    <Alert status="danger">
                      <Alert.Indicator />
                      <Alert.Content>
                        <Alert.Description className="[overflow-wrap:anywhere]">{error}</Alert.Description>
                      </Alert.Content>
                    </Alert>
                  )}
                  <Button variant="primary" fullWidth type="submit" isDisabled={busy || !key.trim()}>
                    {busy ? <Spinner size="sm" /> : <KeyRound width={14} height={14} />}
                    {busy ? "Opening…" : "Unlock"}
                  </Button>
                </Form>

                <Separator />

                <Disclosure>
                  <Disclosure.Heading>
                    <Disclosure.Trigger className="flex w-full items-center gap-1.5 text-sm text-muted hover:text-foreground">
                      <span>Server</span>
                      <Disclosure.Indicator />
                    </Disclosure.Trigger>
                  </Disclosure.Heading>
                  <Disclosure.Content>
                    <Disclosure.Body className="flex flex-col gap-2 px-0 pt-2">
                      <TextField value={server} onChange={setServer}>
                        <Label>Address</Label>
                        <Input
                          type="url"
                          spellCheck={false}
                          fullWidth
                          onBlur={() => {
                            setCloudServerUrl(server);
                            setServer(cloudServerUrl());
                          }}
                          placeholder="https://embroidery.yourwebpage.ca"
                          aria-label="Yes server address"
                        />
                        <Description>Where your designs live. Leave it as it is unless you run your own Yes server.</Description>
                      </TextField>
                    </Disclosure.Body>
                  </Disclosure.Content>
                </Disclosure>

                <p className="text-xs text-muted">The editor opens with this key. Your designs and machine settings stay on your Yes server.</p>
              </Card.Content>
            </>
          )}
        </Card>
      </main>
    </div>
  );
}
