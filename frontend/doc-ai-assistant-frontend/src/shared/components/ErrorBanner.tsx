import { Button } from "./Button";
import { AlertCircleIcon, AlertTriangleIcon, CloseIcon } from "./Icons";

export type BannerTone = "error" | "warning";

export interface ErrorBannerProps {
  message: string;
  title?: string;
  tone?: BannerTone;
  onRetry?: () => void;
  onDismiss?: () => void;
}

const TONE_STYLES: Record<
  BannerTone,
  { container: string; icon: string; closeButton: string }
> = {
  error: {
    container: "border-danger-border bg-danger-soft text-danger",
    icon: "text-danger",
    closeButton: "text-danger hover:bg-danger/10",
  },
  warning: {
    container: "border-warning-border bg-warning-soft text-warning",
    icon: "text-warning",
    closeButton: "text-warning hover:bg-warning/10",
  },
};

export function ErrorBanner({
  message,
  title,
  tone = "error",
  onRetry,
  onDismiss,
}: ErrorBannerProps) {
  const styles = TONE_STYLES[tone];

  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`flex items-start justify-between gap-3 rounded-xl border px-3.5 py-3 text-sm ${styles.container}`}
    >
      <div className="flex min-w-0 items-start gap-2.5">
        {tone === "error" ? (
          <AlertCircleIcon
            className={`mt-0.5 h-4 w-4 shrink-0 ${styles.icon}`}
          />
        ) : (
          <AlertTriangleIcon
            className={`mt-0.5 h-4 w-4 shrink-0 ${styles.icon}`}
          />
        )}
        <div className="min-w-0 space-y-0.5">
          {title && <p className="leading-snug font-semibold">{title}</p>}
          <p className="leading-snug">{message}</p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        {onRetry && (
          <Button variant="secondary" size="sm" onClick={onRetry}>
            Reintentar
          </Button>
        )}
        {onDismiss && (
          <button
            type="button"
            aria-label={
              tone === "error"
                ? "Cerrar mensaje de error"
                : "Cerrar advertencia"
            }
            onClick={onDismiss}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors duration-150 ${styles.closeButton}`}
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}
