// A side panel that fails to draw says why in its own place: the rest of the
// editor (the design, the canvas, saving) keeps working.

import { Component, type ErrorInfo, type ReactNode } from "react";

export class PanelBoundary extends Component<{ children: ReactNode; label: string }, { error: Error | null }> {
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
    return (
      <div className="text-[length:var(--fs-sm)] leading-normal text-[var(--muted)]" role="alert" style={{ padding: "var(--sp-3-5)"}}>
        The {this.props.label} could not be drawn: {error.message}. Your design is safe — undo the last change, or open another tab and come back.
      </div>
    );
  }
}
