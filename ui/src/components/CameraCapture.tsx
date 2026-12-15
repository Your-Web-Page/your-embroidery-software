// Camera input for Auto-digitize: a still from the device camera goes through
// the same image path as a chosen file. getUserMedia needs a secure context
// (the desktop app, or localhost/https in a browser); the caller keeps the
// dialog open behind this overlay so Cancel returns to it.

import { Camera } from "@gravity-ui/icons";
import { Alert, Button, Modal, Separator } from "@heroui/react";
import { useEffect, useRef, useState } from "react";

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
    <Modal.Backdrop isOpen onOpenChange={(open) => !open && onClose()}>
      <Modal.Container placement="center" size="lg">
        <Modal.Dialog className="sm:max-w-2xl" aria-label="Camera">
          <Modal.CloseTrigger aria-label="Close the camera" data-tip="Close the camera" />
          <Modal.Header>
            <Modal.Heading>Camera</Modal.Heading>
          </Modal.Header>
          <Separator className="my-3" />
          <Modal.Body className="flex flex-col gap-3">
            {error ? (
              <Alert status="danger">
                <Alert.Indicator />
                <Alert.Content>
                  <Alert.Description>{error}</Alert.Description>
                </Alert.Content>
              </Alert>
            ) : (
              <video
                ref={video}
                className="aspect-[4/3] max-h-[min(56vh,440px)] w-full rounded-md bg-background object-contain"
                autoPlay
                playsInline
                muted
                aria-label="Camera preview"
                onPlaying={() => setReady(true)}
              />
            )}
            <p className="text-sm leading-normal text-muted">
              Fill the frame with the artwork, keep the camera square to it and avoid shadows. The photo goes through the same digitizer as a file.
            </p>
          </Modal.Body>
          <Separator className="my-3" />
          <Modal.Footer>
            <Button variant="secondary" onPress={onClose}>
              Cancel
            </Button>
            <Button variant="primary" isDisabled={!ready || !!error} onPress={takePicture} data-tip="Use this frame as the artwork">
              <Camera width={14} height={14} /> Take picture
            </Button>
          </Modal.Footer>
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}
