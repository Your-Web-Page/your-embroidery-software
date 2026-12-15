// The last line of defence: an error while drawing the interface shows this
// instead of a blank window, with a way back that doesn't lose the design
// (or, if the design itself is what breaks it, a way to start afresh).

import { Component, type ErrorInfo, type ReactNode } from "react";
import { discardAutosave, useStore } from "../store";
import { Btn } from "./ui";

export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Yes:", error, info.componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const retry = () => this.setState({ error: null });
    const undo = () => {
      useStore.getState().undo();
      retry();
    };
    const fresh = () => {
      // the reload would write the broken design back: the autosave stays off until then
      discardAutosave();
      location.reload();
    };
    return (
      <div
        className="mx-auto mt-[15vh] max-w-[calc(var(--sp-unit)*130)] rounded-[var(--r-lg)] border border-[var(--border)] bg-[var(--bg-2)] p-[var(--sp-6)] text-[var(--text)] [&_h2]:mb-[var(--sp-2)] [&_h2]:mt-0 [&_h2]:text-[length:var(--fs-xl)] [&_pre]:max-h-[calc(var(--sp-unit)*30)] [&_pre]:overflow-auto [&_pre]:whitespace-pre-wrap [&_pre]:rounded-[var(--r-md)] [&_pre]:bg-[var(--bg-3)] [&_pre]:p-[var(--sp-2)] [&_pre]:text-[length:var(--fs-sm)] [&_pre]:text-[var(--muted)]"
        role="alert"
      >
        <h2>Something went wrong</h2>
        <p>The editor ran into an error. Your design is still here: undo the last step, or try again.</p>
        <pre>{error.message}</pre>
        <div className="mt-[var(--sp-4)] flex gap-[var(--sp-2)]">
          <Btn variant="primary" onClick={undo}>
            Undo and continue
          </Btn>
          <Btn onClick={retry}>Try again</Btn>
          <Btn variant="subtle" onClick={fresh} title="Discards the autosaved copy of this design and reloads with an empty one — unsaved changes are lost">
            Start afresh
          </Btn>
        </div>
      </div>
    );
  }
}
