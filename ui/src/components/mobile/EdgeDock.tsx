// The right edge of the phone's canvas, for a thumb or the S Pen holding the
// phone in one hand: zoom in and out, fit, undo and redo, each a large target
// that never sits under the other hand. Repeating a button (holding the pen on
// undo) steps through as many times as the finger stays.
import { Redo2, Undo2 } from "lucide-react";
import { useCallback, useEffect, useRef } from "react";
import { KEY_ZOOM, fit, zoomBy } from "../../lib/zoom";
import { useStore } from "../../store";

/** Runs `step` now, then again while the button is held (after a pause, so a tap is one step). */
function useRepeat(step: () => void) {
  const timer = useRef<number | null>(null);
  const stop = useCallback(() => {
    if (timer.current) window.clearInterval(timer.current);
    timer.current = null;
  }, []);
  useEffect(() => stop, [stop]);
  return {
    onPointerDown: () => {
      if (timer.current) return;
      step();
      timer.current = window.setInterval(step, 110);
    },
    onPointerUp: stop,
    onPointerLeave: stop,
    onPointerCancel: stop,
  };
}

export function EdgeDock() {
  const undo = useRepeat(() => useStore.getState().undo());
  const redo = useRepeat(() => useStore.getState().redo());
  const undoSteps = useStore((s) => s.past.length);
  const redoSteps = useStore((s) => s.future.length);
  return (
    <div className="medge" role="toolbar" aria-label="Zoom and history">
      <button className="mdock" onClick={() => zoomBy(KEY_ZOOM)} aria-label="Zoom in" title="Zoom in">
        +
      </button>
      <button className="mdock mdock-label" onClick={() => fit("hoop")} aria-label="Fit the hoop" title="Fit the hoop — the whole frame on screen">
        Fit
      </button>
      <button className="mdock" onClick={() => zoomBy(1 / KEY_ZOOM)} aria-label="Zoom out" title="Zoom out">
        −
      </button>
      <span className="mdock-sep" />
      <button className="mdock" {...undo} disabled={!undoSteps} aria-label="Undo" title="Undo — hold to undo several steps">
        <Undo2 size={18} />
      </button>
      <button className="mdock" {...redo} disabled={!redoSteps} aria-label="Redo" title="Redo — hold to redo several steps">
        <Redo2 size={18} />
      </button>
    </div>
  );
}
