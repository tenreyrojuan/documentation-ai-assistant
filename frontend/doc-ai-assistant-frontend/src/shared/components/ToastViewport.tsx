import type { ToastTone } from "../context/toastContextDef";
import { useToast } from "../hooks/useToast";
import { CloseIcon } from "./Icons";

const TONE_CLASSES: Record<ToastTone, string> = {
  success: "border-success-border bg-success-soft text-success",
  error: "border-danger-border bg-danger-soft text-danger",
  info: "border-accent-border bg-surface text-ink",
};

export function ToastViewport() {
  const { toasts, dismissToast } = useToast();

  if (toasts.length === 0) {
    return null;
  }

  return (
    <div
      aria-live="polite"
      className="fixed right-4 bottom-4 z-50 flex w-84 max-w-[calc(100vw-2rem)] flex-col gap-2"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="status"
          className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium shadow-md ${TONE_CLASSES[toast.tone]}`}
        >
          <span className="leading-snug">{toast.message}</span>
          <button
            type="button"
            aria-label="Cerrar notificación"
            onClick={() => dismissToast(toast.id)}
            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md opacity-75 transition-opacity duration-150 hover:opacity-100"
          >
            <CloseIcon className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
