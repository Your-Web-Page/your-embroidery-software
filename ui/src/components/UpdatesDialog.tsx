// Help ▸ Check for updates…: asks Yes Cloud for the newest published build of
// this platform and downloads it inside the app. The desktop shell downloads
// it and starts it; a phone downloads the APK in its browser, because Android
// installs an app only from a browser it has allowed. A page downloads the
// file itself, with progress, and the user opens it.

import { Check } from "@gravity-ui/icons";
import { useCallback, useEffect, useRef, useState } from "react";
import { formatSize, laterVersion, platformLabel, platformOf, rememberLater, type AppRelease, type UpdateCheck } from "../lib/updates";
import { checkForUpdates, downloadRelease } from "../lib/updateCheck";
import { useStore } from "../store";
import { isTauri } from "../lib/platform";
import { Btn, Dialog } from "./ui";

type State = { step: "checking" } | { step: "done"; result: UpdateCheck } | { step: "error"; message: string };

const HINT = "text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]";
type Job = { stage: "download" | "install"; done: number; total: number };

/** How the download finishes on this platform, in the dialog's words. */
function installHint(platform: ReturnType<typeof platformOf>): string {
  // Android only installs an app from a browser it has allowed: a WebView cannot
  if (platform === "android") {
    return isTauri
      ? "Android installs an app only from its own browser, so Yes opens your browser at the APK. Open the file when the download finishes, and Android asks to update this app. Allow your browser to install unknown apps when it asks."
      : "Android downloads the APK and asks you to install it. If the browser asks, allow it to install unknown apps.";
  }
  if (platform === "windows") {
    return isTauri
      ? "Yes downloads the new build in this window, then closes and opens the new version. Your designs stay where they are."
      : "The update downloads in this window. Open the downloaded file to install it — your designs stay where they are.";
  }
  return isTauri
    ? "Yes downloads the build in this window and opens your system's installer."
    : "The update downloads in this window; install it the way this copy was installed.";
}

export function UpdatesDialog({ onClose }: { onClose: () => void }) {
  const [state, setState] = useState<State>({ step: "checking" });
  const [job, setJob] = useState<Job | null>(null);
  const [downloaded, setDownloaded] = useState(false);
  const [browserDownload, setBrowserDownload] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const alive = useRef(true);
  const abort = useRef<AbortController | null>(null);
  const toast = useStore((s) => s.toast);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const check = useCallback(async () => {
    setState({ step: "checking" });
    setJob(null);
    setDownloaded(false);
    setBrowserDownload(false);
    setFailure(null);
    try {
      const result = await checkForUpdates();
      if (alive.current) setState({ step: "done", result });
    } catch (error) {
      if (alive.current) setState({ step: "error", message: (error as Error).message || "the server did not answer" });
    }
  }, []);

  useEffect(() => {
    void check();
  }, [check]);

  const result = state.step === "done" ? state.result : null;
  const release: AppRelease | null = result?.release ?? null;
  const platform = platformOf();
  // a build offered once and dismissed is not offered again by itself: the X,
  // Escape and "Later" all count as this version's answer
  const skipped = release ? laterVersion() === release.version : false;
  const close = () => {
    abort.current?.abort();
    if (release) rememberLater(release.version);
    onClose();
  };
  const uploaded = release?.uploaded ? new Date(release.uploaded) : null;
  const uploadedText = uploaded && !Number.isNaN(uploaded.getTime()) ? uploaded.toLocaleDateString() : "";
  const pct = job ? Math.min(100, Math.round((job.done / Math.max(1, job.total)) * 100)) : 0;
  // formatSize says nothing for an unknown size; a download at its start has 0 bytes
  const progressSize = (bytes: number) => formatSize(bytes) || "0 KB";

  const download = async (build: AppRelease) => {
    setFailure(null);
    setDownloaded(false);
    setBrowserDownload(false);
    const controller = new AbortController();
    abort.current = controller;
    setJob({ stage: "download", done: 0, total: build.size });
    try {
      const outcome = await downloadRelease(
        build,
        (progress) => {
          if (alive.current) setJob({ stage: "download", done: progress.downloaded, total: progress.total || build.size });
        },
        controller.signal,
      );
      if (!alive.current) return;
      if (outcome === "cancelled") {
        setJob(null);
        return;
      }
      if (outcome === "installed") {
        // Windows closes this app as the new build goes in; the other shells
        // have handed the build to the system's installer by now
        setJob({ stage: "install", done: build.size, total: build.size });
        toast(`Updating to version ${build.version}…`, "success");
        onClose();
        return;
      }
      setJob(null);
      if (outcome === "saved") setDownloaded(true);
      else setBrowserDownload(true);
    } catch (error) {
      if (!alive.current) return;
      setJob(null);
      if ((error as Error).name === "AbortError") return;
      setFailure((error as Error).message || "the download stopped");
    } finally {
      if (abort.current === controller) abort.current = null;
    }
  };
  const cancel = () => abort.current?.abort();

  return (
    <Dialog
      title="Updates"
      onClose={close}
      footer={
        <>
          <div className="flex-1" />
          {state.step !== "checking" && (
            <Btn onClick={check} disabled={!!job}>
              Check again
            </Btn>
          )}
          {job && !isTauri && (
            <Btn variant="subtle" onClick={cancel}>
              Cancel
            </Btn>
          )}
          <Btn onClick={close}>{release ? "Later" : "Close"}</Btn>
          {release && (
            <Btn variant="primary" disabled={!!job} onClick={() => void download(release)}>
              {job
                ? "Downloading…"
                : failure
                  ? "Try again"
                  : downloaded || browserDownload
                    ? "Download again"
                    : isTauri && platform !== "android"
                      ? "Update now"
                      : "Download update"}
            </Btn>
          )}
        </>
      }
    >
      <p className={HINT}>
        {platformLabel(platform)} build{result ? `, version ${result.current}` : ""}. Builds are published in this device’s Yes Cloud server.
      </p>
      {state.step === "checking" && <p>Checking for a newer build…</p>}
      {state.step === "error" && (
        <>
          <p>Could not check for updates — {state.message}.</p>
          <p className={HINT}>The app looks for builds on the Yes Cloud server it uses; check the server address on the unlock screen.</p>
        </>
      )}
      {release && (
        <>
          <p>
            <strong>Version {release.version} is available.</strong>
            {release.size ? ` It is ${formatSize(release.size)}.` : ""}
          </p>
          {uploadedText && <p className={HINT}>Uploaded {uploadedText}.</p>}
          {release.notes && <p className="whitespace-pre-wrap">{release.notes}</p>}
          <p className={HINT}>{installHint(platform)}</p>
          {job && (
            <div className="my-[var(--sp-1)] flex items-center gap-[var(--sp-2)]">
              <div
                className="h-2 flex-1 overflow-hidden rounded-[var(--r-full)] border border-[var(--border)] bg-[var(--bg-2)]"
                role="progressbar"
                aria-label={`Downloading version ${release.version}`}
                aria-valuenow={pct}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <i className="block h-full rounded-[inherit] bg-[var(--accent)] transition-[width]" style={{ width: `${pct}%`}} />
              </div>
              <span className="min-w-[calc(var(--sp-unit)*28)] flex-none text-right text-[length:var(--fs-sm)] tabular-nums text-[var(--muted)]">
                {job.stage === "install"
                  ? "Starting the installer…"
                  : job.total
                    ? `${progressSize(job.done)} of ${progressSize(job.total)}`
                    : progressSize(job.done)}
              </span>
            </div>
          )}
          {downloaded && (
            <p className="flex items-center gap-[var(--sp-1-5)] text-[var(--success-text)]">
              <Check width={14} height={14} /> Saved. Open the file to install this version.
            </p>
          )}
          {browserDownload && (
            <p className={HINT}>
              {platform === "android"
                ? "Your browser is downloading the APK. Open it when the download finishes, and Android asks to update this app."
                : "The browser is downloading the file. Open it when the download finishes."}
            </p>
          )}
          {failure && (
            <p className="text-[var(--danger-text)]" role="alert">
              Could not download the update — {failure}.
            </p>
          )}
          {skipped && <p className={HINT}>You chose Later for this version; it is still here whenever you want it.</p>}
        </>
      )}
      {state.step === "done" && !release && <p>No newer build is published for {platformLabel(platform)} — this copy is up to date.</p>}
    </Dialog>
  );
}
