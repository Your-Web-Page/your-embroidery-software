// The last line of defence: an error while drawing the interface shows this
// instead of a blank window, with a way back that doesn't lose the design
// (or, if the design itself is what breaks it, a way to start afresh).

import { Alert, Button, Card } from "@heroui/react";
import { Component, type ErrorInfo, type ReactNode } from "react";
import { discardAutosave, useStore } from "../store";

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
      discardAutosave();
      location.reload();
    };
    return (
      <div className="mx-auto mt-[15vh] max-w-lg px-4" role="alert">
        <Card>
          <Card.Header>
            <Card.Title>Something went wrong</Card.Title>
            <Card.Description>
              The editor ran into an error. Your design is still here: undo the last step, or try again.
            </Card.Description>
          </Card.Header>
          <Card.Content>
            <Alert status="danger">
              <Alert.Indicator />
              <Alert.Content>
                <Alert.Description className="max-h-32 overflow-auto whitespace-pre-wrap font-mono text-xs">
                  {error.message}
                </Alert.Description>
              </Alert.Content>
            </Alert>
          </Card.Content>
          <Card.Footer className="flex flex-wrap gap-2">
            <Button variant="primary" onPress={undo}>
              Undo and continue
            </Button>
            <Button variant="secondary" onPress={retry}>
              Try again
            </Button>
            <Button
              variant="ghost"
              onPress={fresh}
              data-tip="Discards the autosaved copy of this design and reloads with an empty one — unsaved changes are lost"
            >
              Start afresh
            </Button>
          </Card.Footer>
        </Card>
      </div>
    );
  }
}
