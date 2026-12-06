// Press-and-hold to repeat: the step runs once on the press, then again while
// the finger or pen stays down (after a pause, so a tap is one step). A keyboard
// or assistive activation is a click with no press before it, so it runs once.
import { useCallback, useEffect, useRef } from "react";

export function useHold(step: () => void, every = 110) {
  const timer = useRef<number | null>(null);
  const pressed = useRef(0);
  const stop = useCallback(() => {
    if (timer.current) window.clearInterval(timer.current);
    timer.current = null;
  }, []);
  useEffect(() => stop, [stop]);
  return {
    onPointerDown: () => {
      if (timer.current) return;
      pressed.current = Date.now();
      step();
      timer.current = window.setInterval(step, every);
    },
    onPointerUp: stop,
    onPointerLeave: stop,
    onPointerCancel: stop,
    onClick: () => {
      // the click that follows a press has already done its step
      if (Date.now() - pressed.current < 700) return;
      step();
    },
  };
}
