import { Button } from "./Button";

export interface ErrorBannerProps {
  message: string;
  onRetry?: () => void;
  onDismiss?: () => void;
}

export function ErrorBanner({ message, onRetry, onDismiss }: ErrorBannerProps) {
  return (
    <div
      role="alert"
      className="flex items-start justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800"
    >
      <p className="leading-snug">{message}</p>
      <div className="flex shrink-0 items-center gap-1.5">
        {onRetry && (
          <Button variant="ghost" size="sm" onClick={onRetry}>
            Reintentar
          </Button>
        )}
        {onDismiss && (
          <button
            type="button"
            aria-label="Cerrar mensaje de error"
            onClick={onDismiss}
            className="cursor-pointer rounded p-1 text-rose-600 hover:bg-rose-100"
          >
            ✕
          </button>
        )}
      </div>
    </div>
  );
}
