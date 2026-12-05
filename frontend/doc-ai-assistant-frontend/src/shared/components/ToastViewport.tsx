import type { ToastTone } from "../context/toastContextDef";
import { useToast } from "../hooks/useToast";

const TONE_CLASSES: Record<ToastTone, string> = {
  success: "border-emerald-200 bg-emerald-50 text-emerald-900",
  error: "border-rose-200 bg-rose-50 text-rose-900",
  info: "border-indigo-200 bg-indigo-50 text-indigo-900",
};

export function ToastViewport() {
  const { toasts, dismissToast } = useToast();

  if (toasts.length === 0) {
    return null;
  }

  return (
    <div
      aria-live="polite"
      className="fixed right-4 bottom-4 z-50 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="status"
          className={`flex items-start justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium shadow-md ${TONE_CLASSES[toast.tone]}`}
        >
          <span>{toast.message}</span>
          <button
            type="button"
            aria-label="Cerrar notificación"
            onClick={() => dismissToast(toast.id)}
            className="cursor-pointer opacity-70 hover:opacity-100"
          >
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}
