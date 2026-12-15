// Camera input for Auto-digitize: a still from the device camera goes through
// the same image path as a chosen file. getUserMedia needs a secure context
// (the desktop app, or localhost/https in a browser); the caller keeps the
// dialog open behind this overlay so Cancel returns to it.

import { Camera, Xmark as X } from "@gravity-ui/icons";
import { useEffect, useRef, useState } from "react";
import { Btn } from "./ui";

export function CameraCapture({ onCapture, onClose }: { onCapture: (bytes: Uint8Array) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const alive = useRef(true);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // StrictMode mounts this effect twice in development: a per-effect flag
    // makes the first getUserMedia stop its own stream instead of the second
    // effect's remount keeping it alive.
    let cancelled = false;
    alive.current = true;
    const stop = () => {
      stream.current?.getTracks().forEach((track) => track.stop());
      stream.current = null;
    };
    const media = navigator.mediaDevices;
    if (!media?.getUserMedia) {
      setError("This browser cannot use a camera here. Choose an image instead.");
      return stop;
    }
    media
      .getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      })
      .then((s) => {
        if (cancelled || !video.current) {
          s.getTracks().forEach((track) => track.stop());
          return;
        }
        stream.current = s;
        video.current.srcObject = s;
      })
      .catch((e: DOMException) => {
        if (cancelled) return;
        setError(
          e.name === "NotAllowedError"
            ? "Camera access was denied — allow the camera in the browser, or choose an image instead."
            : e.name === "NotFoundError"
              ? "No camera was found — choose an image instead."
              : `The camera could not start (${e.message || e.name}). Choose an image instead.`,
        );
      });
    return () => {
      cancelled = true;
      alive.current = false;
      stop();
    };
  }, []);

  // Escape closes this overlay, not the digitizer behind it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  const takePicture = () => {
    const v = video.current;
    if (!v?.videoWidth || !v.videoHeight) return;
    const canvas = document.createElement("canvas");
    canvas.width = v.videoWidth;
    canvas.height = v.videoHeight;
    canvas.getContext("2d")?.drawImage(v, 0, 0);
    canvas.toBlob(
      (blob) => {
        if (!blob || !alive.current) return;
        blob
          .arrayBuffer()
          .then((b) => alive.current && onCapture(new Uint8Array(b)))
          .catch(() => alive.current && setError("The photo could not be read — try again."));
      },
      "image/jpeg",
      0.92,
    );
  };

  return (
    <div className="fixed inset-0 z-[calc(var(--z-dialog)_+_5)] grid place-items-center bg-[var(--scrim)] p-[var(--sp-4)] max-[760px]:p-0" role="dialog" aria-modal="true" aria-label="Camera" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="flex max-h-[calc(100vh_-_48px)] w-[min(720px,calc(100vw_-_32px))] flex-col gap-[var(--sp-3)] rounded-[var(--r-lg)] border border-[var(--border)] bg-[var(--bg-3)] p-[var(--sp-4)] shadow-[var(--shadow)] max-[760px]:h-dvh max-[760px]:max-h-dvh max-[760px]:w-screen max-[760px]:rounded-none max-[760px]:border-0 max-[760px]:pb-[calc(var(--sp-4)_+_env(safe-area-inset-bottom))] max-[760px]:pt-[calc(var(--sp-4)_+_env(safe-area-inset-top))]">
        <div className="flex items-center gap-[var(--sp-2)]">
          <h3 className="m-0 text-[length:var(--fs-xl)] font-semibold">Camera</h3>
          <Btn variant="subtle" size="small" className="ml-auto" onClick={onClose} title="Close the camera" aria-label="Close the camera">
            <X width={16} height={16} />
          </Btn>
        </div>
        {error ? (
          <p className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--danger-text)]" role="alert">
            {error}
          </p>
        ) : (
          <video ref={video} className="aspect-[4/3] max-h-[min(56vh,440px)] w-full rounded-[var(--r-md)] bg-[var(--inverse)] object-contain max-[760px]:max-h-none max-[760px]:flex-1" autoPlay playsInline muted aria-label="Camera preview" onPlaying={() => setReady(true)} />
        )}
        <p className="px-[var(--sp-0-5)] py-[var(--sp-2-5)] text-[length:var(--fs-sm)] leading-[var(--lh-copy)] text-[var(--muted)]">
          Fill the frame with the artwork, keep the camera square to it and avoid shadows. The photo goes through the same digitizer as a file.
        </p>
        <div className="flex justify-end gap-[var(--sp-2)]">
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn variant="primary" disabled={!ready || !!error} onClick={takePicture} title="Use this frame as the artwork">
            <Camera width={14} height={14} /> Take picture
          </Btn>
        </div>
      </div>
    </div>
  );
}
