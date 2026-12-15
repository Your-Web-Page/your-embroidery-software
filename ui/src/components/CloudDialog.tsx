// File ▸ Yes Cloud…: saving this design on the server, and opening a saved
// design on this or another device. The one auth key opens the workspace; no
// account is shown or changed here.

import { ArrowRotateRight as RefreshCw, ArrowUpFromSquare as Upload, Cloud, FileText, TrashBin as Trash2 } from "@gravity-ui/icons";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  clearCloudAuth,
  CloudAuthError,
  cloudDownload,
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
import { useStore } from "../store";
import { Btn, Dialog, ExtLink, TextInput } from "./ui";

const when = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
};

const HINT = "text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]";
const STAT = "whitespace-nowrap text-[length:var(--fs-sm)] tabular-nums text-[var(--muted)]";
const ROW_STAT = "flex-none whitespace-nowrap text-[length:var(--fs-sm)] tabular-nums text-[var(--muted)]";
const FILE_LIST = "my-[var(--sp-2)] flex max-h-[calc(var(--sp-unit)*85)] flex-col gap-[var(--sp-0-5)] overflow-y-auto rounded-[var(--r-md)] border border-[var(--border)] bg-[var(--bg)] p-[var(--sp-0-5)]";
const FILE_ROW = "flex items-center gap-[var(--sp-0-5)] rounded-[var(--r-sm)] hover:bg-[var(--bg-2)] max-[860px]:min-h-10";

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
          <span className={STAT}>{user ? `Connected to ${server.replace(/^https?:\/\//, "")}` : checking ? "Checking the server…" : "Not unlocked"}</span>
          <div className="flex-1" />
          {(uploading || opening) && (
            <Btn variant="subtle" size="small" onClick={() => transferStop.current?.abort()}>
              {uploading ? "Cancel upload" : "Cancel open"}
            </Btn>
          )}
          <Btn
            variant="secondary"
            onClick={() => {
              transferStop.current?.abort();
              onClose();
            }}
            disabled={busy && !uploading && !opening}
          >
            Close
          </Btn>
        </>
      }
    >
      {checking ? (
        <p className={`${HINT} mt-0`}>
          Checking your Yes server…
        </p>
      ) : !user ? (
        <div>
          <p className={`${HINT} mt-0`}>
            This editor is not unlocked on this device. The current workspace stays open; reload the page and enter the auth key again.
          </p>
          {error && (
            <p className={`${HINT} leading-[var(--lh-copy)] [overflow-wrap:anywhere] text-[var(--danger-text)]`} role="alert">
              {error}
            </p>
          )}
          <div className="mt-[var(--sp-3-5)] flex items-center gap-[var(--sp-2)]">
            <Btn variant="primary" onClick={() => clearCloudAuth()}>
              <Cloud width={14} height={14} /> Unlock again
            </Btn>
            <ExtLink href={`${server.replace(/\/+$/, "")}/cloud/admin`} className="inline-flex items-center text-sm font-medium">
              Open the admin panel
            </ExtLink>
          </div>
          <p className={HINT}>The editor reloads and asks for the auth key. Saved designs stay on the server.</p>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-[var(--sp-2)] border-b border-[var(--border)] pb-[var(--sp-2-5)]">
            <div className="flex min-w-0 flex-1 items-baseline gap-[var(--sp-2)]">
              <strong className="truncate">Your saved designs</strong>
              <span className={STAT}>Unlocked with your auth key</span>
            </div>
          </div>

          <div className="mt-[var(--sp-3)] flex items-end gap-[var(--sp-2)]">
            <label className="m-0 grid flex-1 gap-[var(--sp-1-5)]">
              <span className="text-[length:var(--fs-sm)] font-medium text-[var(--muted)]">Save this design</span>
              <TextInput
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Design name"
                aria-label="Name for the saved design"
              />
            </label>
            <Btn className="mb-[var(--sp-0-5)] flex-none" variant="primary" onClick={() => void upload()} disabled={busy || !title.trim()}>
              <Upload width={14} height={14} /> {busy ? "Saving…" : "Save to cloud"}
            </Btn>
          </div>
          <p className={`${HINT} mt-0`}>
            The design is uploaded as a <code className="rounded-[var(--r-xs)] bg-[var(--bg-2)] px-[var(--sp-1)] py-px text-[length:var(--fs-sm)]">.yes</code> project and kept in the server's media folder. Saved on this device, it opens on another device with
            the same auth key.
          </p>

          <div className="mt-[var(--sp-3-5)] flex items-center justify-between gap-[var(--sp-2)]">
            <b>Saved designs</b>
            <Btn variant="subtle" size="small" onClick={() => void load()} disabled={busy} title="Refresh the list">
              <RefreshCw width={13} height={13} /> Refresh
            </Btn>
          </div>
          {error && <p className={`${HINT} leading-[var(--lh-copy)] [overflow-wrap:anywhere] text-[var(--danger-text)]`}>{error}</p>}
          {!projects && !error && <p className={HINT}>Reading your saved designs…</p>}
          {projects?.length === 0 && !error && <p className={HINT}>Nothing saved in Yes Cloud yet. Save this design to start.</p>}
          {!!projects?.length && (
            <div className={FILE_LIST}>
              {projects.map((p) => (
                <div className={`${FILE_ROW} cursor-default`} key={p.id}>
                  <FileText className="shrink-0 text-[var(--muted)]" width={14} height={14} />
                  <span className="min-w-0 flex-1 truncate" title={p.filename || p.title}>
                    {p.title}
                  </span>
                  <span className={ROW_STAT}>{cloudSize(p.filesize)}</span>
                  <span className={ROW_STAT}>{when(p.updatedAt)}</span>
                  <Btn className="flex-none" variant="secondary" size="small" onClick={() => void open(p)} disabled={busy} title={`Open ${p.title} in a new tab`}>
                    Open
                  </Btn>
                  <Btn className="flex-none" variant="subtle" size="small" iconOnly onClick={() => void remove(p)} disabled={busy} title={`Delete ${p.title} from Yes Cloud`}>
                    <Trash2 width={14} height={14} />
                  </Btn>
                </div>
              ))}
            </div>
          )}
          {!!projects?.length && projects.length < total && (
            <Btn variant="subtle" size="small" onClick={() => void load(true)} disabled={busy}>
              <RefreshCw width={13} height={13} /> Load older designs
            </Btn>
          )}
        </>
      )}
    </Dialog>
  );
}
