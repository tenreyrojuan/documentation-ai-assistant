import type { DocumentStatus } from "../types/document.types";

const STATUS_META: Record<
  DocumentStatus,
  { label: string; classes: string; dotClasses: string }
> = {
  PENDING: {
    label: "En cola",
    classes: "bg-amber-50 text-amber-700 ring-amber-200",
    dotClasses: "bg-amber-500 animate-pulse",
  },
  PROCESSING: {
    label: "Procesando",
    classes: "bg-sky-50 text-sky-700 ring-sky-200",
    dotClasses: "bg-sky-500 animate-ping",
  },
  READY: {
    label: "Listo",
    classes: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    dotClasses: "bg-emerald-500",
  },
  FAILED: {
    label: "Error",
    classes: "bg-rose-50 text-rose-700 ring-rose-200",
    dotClasses: "bg-rose-500",
  },
};

export interface StatusBadgeProps {
  status: DocumentStatus;
}

export function StatusBadge({ status }: StatusBadgeProps) {
  const meta = STATUS_META[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${meta.classes}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClasses}`} />
      {meta.label}
    </span>
  );
}
