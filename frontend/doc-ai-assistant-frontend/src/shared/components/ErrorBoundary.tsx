import { Component, type ErrorInfo, type ReactNode } from "react";
import { Button } from "./Button";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("Unhandled UI runtime error", {
      message: error.message,
      componentStack: info.componentStack,
    });
  }

  handleReload = (): void => {
    window.location.reload();
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="bg-canvas flex min-h-dvh items-center justify-center p-6">
          <div className="border-border bg-surface w-full max-w-md rounded-2xl border p-7 text-center shadow-sm">
            <h1 className="text-ink text-lg font-semibold">
              Algo salió mal en la pantalla
            </h1>
            <p className="text-ink-muted mt-2 text-sm leading-relaxed">
              Ocurrió un inconveniente inesperado al mostrar la vista. Recargá
              la página para retomar tu trabajo.
            </p>
            <div className="mt-6">
              <Button onClick={this.handleReload}>Recargar página</Button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
