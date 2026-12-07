// Help ▸ Check for updates…: asks Yes Cloud for the newest published build of
// this platform and offers its download. The app cannot install by itself —
// Android always shows its own installer — so this finds the build, says what
// changed and hands the file to the system.

import { useCallback, useEffect, useRef, useState } from "react";
import { formatSize, laterVersion, platformLabel, platformOf, rememberLater, type AppRelease, type UpdateCheck } from "../lib/updates";
import { checkForUpdates, downloadRelease } from "../lib/updateCheck";
import { useStore } from "../store";
import { isTauri } from "../lib/platform";
import { Btn, Dialog } from "./ui";

type State = { step: "checking" } | { step: "done"; result: UpdateCheck } | { step: "error"; message: string };

/** How the download finishes on this platform, in the dialog's words. */
function installHint(platform: ReturnType<typeof platformOf>): string {
  // (Android's app asks: an APK opened inside it would land in a browser that has no installer)
  if (platform === "android") {
    return isTauri
      ? "The latest build opens in your browser: download the APK there and open it, and Android asks to update this app. Allow your browser to install unknown apps when it asks."
      : "Android downloads the APK and asks you to install it. If the browser asks, allow it to install unknown apps.";
  }
  if (platform === "windows") {
    return isTauri
      ? "Yes closes, replaces itself with the new build and opens again. Your designs stay where they are."
      : "The installer downloads in your browser. Run it to replace this copy — your designs stay where they are.";
  }
  return isTauri
    ? "Yes downloads the build and opens your system's installer."
    : "The download opens in your browser; install it the way this copy was installed.";
}

export function UpdatesDialog({ onClose }: { onClose: () => void }) {
  const [state, setState] = useState<State>({ step: "checking" });
  const alive = useRef(true);
  const toast = useStore((s) => s.toast);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const check = useCallback(async () => {
    setState({ step: "checking" });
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
    if (release) rememberLater(release.version);
    onClose();
  };
  const uploaded = release?.uploaded ? new Date(release.uploaded) : null;
  const uploadedText = uploaded && !Number.isNaN(uploaded.getTime()) ? uploaded.toLocaleDateString() : "";

  const download = async (build: AppRelease) => {
    try {
      await downloadRelease(build);
      toast(isTauri ? `Updating to version ${build.version}…` : `Downloading version ${build.version}…`, "success");
      onClose();
    } catch (error) {
      toast(`Could not open the download: ${(error as Error).message}`, "error");
    }
  };

  return (
    <Dialog
      title="Updates"
      onClose={close}
      footer={
        <>
          <div className="spacer" />
          {state.step !== "checking" && <Btn onClick={check}>Check again</Btn>}
          <Btn onClick={close}>{release ? "Later" : "Close"}</Btn>
          {release && (
            <Btn variant="primary" onClick={() => void download(release)}>
              {isTauri ? "Update now" : "Download & install"}
            </Btn>
          )}
        </>
      }
    >
      <p className="hint">
        {platformLabel(platform)} build{result ? `, version ${result.current}` : ""}. Builds are published in this device’s Yes Cloud server.
      </p>
      {state.step === "checking" && <p>Checking for a newer build…</p>}
      {state.step === "error" && (
        <>
          <p>Could not check for updates — {state.message}.</p>
          <p className="hint">The app looks for builds on the Yes Cloud server it uses; check the server address on the sign-in screen.</p>
        </>
      )}
      {release && (
        <>
          <p>
            <strong>Version {release.version} is available.</strong>
            {release.size ? ` It is ${formatSize(release.size)}.` : ""}
          </p>
          {uploadedText && <p className="hint">Uploaded {uploadedText}.</p>}
          {release.notes && <p style={{ whiteSpace: "pre-wrap" }}>{release.notes}</p>}
          <p className="hint">{installHint(platform)}</p>
          {skipped && <p className="hint">You chose Later for this version; it is still here whenever you want it.</p>}
        </>
      )}
      {state.step === "done" && !release && <p>No newer build is published for {platformLabel(platform)} — this copy is up to date.</p>}
    </Dialog>
  );
}
