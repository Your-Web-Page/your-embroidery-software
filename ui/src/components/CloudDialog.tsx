// File ▸ Yes Cloud…: the signed-in account, saving this design on the server
// (S3-backed), and opening a saved design on this or another device.

import { Cloud, FileText, LogOut, RefreshCw, Trash2, Upload } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  clearCloudAuth,
  CloudAuthError,
  cloudDownload,
  cloudLogout,
  cloudMe,
  cloudProjects,
  cloudRemove,
  cloudServerUrl,
  cloudSize,
  cloudUpload,
  signedIn,
  type CloudProject,
  type CloudUser,
} from "../lib/cloud";
import { openDocumentBytes } from "../lib/actions";
import { cloudDeleted, cloudOpened } from "../lib/cloudSync";
import { projectBytes } from "../lib/projectFile";
import { tabsWithChanges, useStore } from "../store";
import { Dialog } from "./ui";

const when = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
};

export function CloudDialog({ onClose }: { onClose: () => void }) {
  const doc = useStore((s) => s.doc);
  const server = cloudServerUrl();
  const [user, setUser] = useState<CloudUser | null>(null);
  const [checking, setChecking] = useState(() => signedIn());
  const [title, setTitle] = useState(() => doc.name || "Untitled design");
  const [projects, setProjects] = useState<CloudProject[] | null>(null);
  const projectsRef = useRef<CloudProject[] | null>(null);
  const [total, setTotal] = useState(0);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [opening, setOpening] = useState(false);
  const transferStop = useRef<AbortController | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    projectsRef.current = projects;
  }, [projects]);

  // Closing the dialog (its X, Escape or the window) cancels a transfer still waiting.
  useEffect(() => () => transferStop.current?.abort(), []);

  /** A 401 clears the token in lib/cloud; the gate takes over. */
  const failed = useCallback((e: unknown) => {
    const err = e as Error;
    setError(err.message);
    if (err.name === "CloudAuthError" || e instanceof CloudAuthError || !signedIn()) {
      setUser(null);
      setProjects(null);
      setTotal(0);
    }
  }, []);

  const load = useCallback(
    async (append = false) => {
      setBusy(true);
      setError(null);
      try {
        const page = append ? Math.floor((projectsRef.current?.length ?? 0) / 100) + 1 : 1;
        const result = await cloudProjects(page);
        setProjects((current) => (append ? [...(current ?? []), ...result.docs] : result.docs));
        setTotal(result.totalDocs);
      } catch (e) {
        if (append) setProjects((current) => current ?? []);
        else setProjects([]);
        failed(e);
      } finally {
        setBusy(false);
      }
    },
    [failed],
  );

  useEffect(() => {
    if (!signedIn()) {
      setChecking(false);
      return;
    }
    let live = true;
    setChecking(true);
    void cloudMe()
      .then((u) => {
        if (!live || !u) return;
        setUser(u);
        void load();
      })
      .catch((e) => live && failed(e))
      .finally(() => live && setChecking(false));
    return () => {
      live = false;
    };
  }, [failed, load]);

  const signOut = async () => {
    const s = useStore.getState();
    if (!s.prefs.autosave) {
      const lost = tabsWithChanges(s).length;
      if (lost && !confirm(`Sign out without saving? ${lost === 1 ? "One design has" : `${lost} designs have`} changes that aren't in a file.`)) return;
    }
    setBusy(true);
    setError(null);
    try {
      await cloudLogout();
      setUser(null);
      setProjects(null);
      setTotal(0);
      useStore.getState().toast("Signed out of Yes Cloud", "success");
    } finally {
      setBusy(false);
    }
  };

  const upload = async () => {
    const name = title.trim();
    if (!name) return;
    const stop = new AbortController();
    transferStop.current = stop;
    setUploading(true);
    setBusy(true);
    setError(null);
    try {
      const saved = await cloudUpload(name, projectBytes(doc), doc.name, stop.signal);
      useStore.getState().toast(`Saved “${saved.title}” to Yes Cloud`, "success");
      await load();
    } catch (e) {
      if (stop.signal.aborted) setError("Upload canceled. The design was not saved to Yes Cloud.");
      else failed(e);
    } finally {
      transferStop.current = null;
      setUploading(false);
      setBusy(false);
    }
  };

  const open = async (p: CloudProject) => {
    const stop = new AbortController();
    transferStop.current = stop;
    setOpening(true);
    setBusy(true);
    setError(null);
    try {
      const bytes = await cloudDownload(p, stop.signal);
      if (stop.signal.aborted) return;
      const opened = await openDocumentBytes(p.filename || `${p.title}.yes`, bytes);
      if (!opened) return;
      // its saved copy is where Save writes, and auto-save keeps it up to date
      cloudOpened(p);
      useStore.getState().toast(`Opened “${p.title}” from Yes Cloud`, "success");
      onClose();
    } catch (e) {
      if (stop.signal.aborted) setError("Open canceled.");
      else failed(e);
    } finally {
      transferStop.current = null;
      setOpening(false);
      setBusy(false);
    }
  };

  const remove = async (p: CloudProject) => {
    if (!confirm(`Delete “${p.title}” from Yes Cloud? This cannot be undone.`)) return;
    setBusy(true);
    setError(null);
    try {
      await cloudRemove(p.id);
      cloudDeleted(p.id);
      useStore.getState().toast(`Deleted “${p.title}”`, "success");
      await load();
    } catch (e) {
      failed(e);
      setBusy(false);
    }
  };

  return (
    <Dialog
      wide
      title="Yes Cloud"
      onClose={onClose}
      footer={
        <>
          <span className="stat">{user ? `Connected to ${server.replace(/^https?:\/\//, "")}` : checking ? "Checking account…" : "Not signed in"}</span>
          <div className="spacer" />
          {(uploading || opening) && (
            <button className="btn" onClick={() => transferStop.current?.abort()}>
              {uploading ? "Cancel upload" : "Cancel open"}
            </button>
          )}
          <button
            className="btn"
            onClick={() => {
              transferStop.current?.abort();
              onClose();
            }}
            disabled={busy && !uploading && !opening}
          >
            Close
          </button>
        </>
      }
    >
      {checking ? (
        <p className="hint" style={{ marginTop: 0 }}>
          Checking your Yes Cloud account…
        </p>
      ) : !user ? (
        <div className="cloud-signedout">
          <p className="hint" style={{ marginTop: 0 }}>
            Yes Cloud is not signed in on this device. The editor is holding the current workspace, so sign in again on the app's sign-in screen.
          </p>
          {error && (
            <p className="hint cloud-error" role="alert">
              {error}
            </p>
          )}
          <div className="cloud-actions">
            <button className="btn primary" onClick={() => clearCloudAuth()}>
              <Cloud size={14} /> Go to sign in
            </button>
            <a className="btn sm ghost" href={`${server.replace(/\/+$/, "")}/payload/admin`} target="_blank" rel="noreferrer">
              Open the admin panel
            </a>
          </div>
          <p className="hint">The editor closes and opens the sign-in screen. Saved designs stay on the server.</p>
        </div>
      ) : (
        <>
          <div className="cloud-account">
            <div>
              <strong>{user.email}</strong>
              <span className="stat">{user.role === "admin" ? "administrator" : "designer"}</span>
            </div>
            <button className="btn sm ghost" onClick={() => void signOut()} disabled={busy}>
              <LogOut size={13} /> Sign out
            </button>
          </div>

          <div className="cloud-save">
            <label className="field">
              <span>Save this design</span>
              <input
                className="input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Design name"
                aria-label="Name for the saved design"
              />
            </label>
            <button className="btn primary" onClick={() => void upload()} disabled={busy || !title.trim()}>
              <Upload size={14} /> {busy ? "Saving…" : "Save to cloud"}
            </button>
          </div>
          <p className="hint" style={{ marginTop: 0 }}>
            The design is uploaded as a <code>.yes</code> project and kept in the server's media folder. Saved from this laptop, it opens on your PC after
            signing in there.
          </p>

          <div className="cloud-head">
            <b>Saved designs</b>
            <button className="btn sm ghost" onClick={() => void load()} disabled={busy} title="Refresh the list">
              <RefreshCw size={13} /> Refresh
            </button>
          </div>
          {error && <p className="hint cloud-error">{error}</p>}
          {!projects && !error && <p className="hint">Reading your saved designs…</p>}
          {projects?.length === 0 && !error && <p className="hint">Nothing saved in Yes Cloud yet. Save this design to start.</p>}
          {!!projects?.length && (
            <div className="files-list cloud-list">
              {projects.map((p) => (
                <div className="files-row cloud-row" key={p.id}>
                  <FileText size={14} />
                  <span className="nm" title={p.filename || p.title}>
                    {p.title}
                  </span>
                  <span className="stat">{cloudSize(p.filesize)}</span>
                  <span className="stat">{when(p.updatedAt)}</span>
                  <button className="btn sm" onClick={() => void open(p)} disabled={busy} title={`Open ${p.title} in a new tab`}>
                    Open
                  </button>
                  <button className="icon-btn" onClick={() => void remove(p)} disabled={busy} title={`Delete ${p.title} from Yes Cloud`}>
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}
          {!!projects?.length && projects.length < total && (
            <button className="btn sm ghost" onClick={() => void load(true)} disabled={busy}>
              <RefreshCw size={13} /> Load older designs
            </button>
          )}
        </>
      )}
    </Dialog>
  );
}
