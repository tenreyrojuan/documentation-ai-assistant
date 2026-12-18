import type { DocumentStatus } from "../types/document.types";

const STATUS_META: Record<
  DocumentStatus,
  { label: string; classes: string; dotClasses: string }
> = {
  PENDING: {
    label: "En cola",
    classes: "bg-warning-soft text-warning border-warning-border",
    dotClasses: "bg-warning",
  },
  PROCESSING: {
    label: "Procesando",
    classes: "bg-accent-soft text-accent border-accent-border",
    dotClasses: "bg-accent",
  },
  READY: {
    label: "Listo",
    classes: "bg-success-soft text-success border-success-border",
    dotClasses: "bg-success",
  },
  FAILED: {
    label: "Error",
    classes: "bg-danger-soft text-danger border-danger-border",
    dotClasses: "bg-danger",
  },
};

export interface StatusBadgeProps {
  status: DocumentStatus;
}

export function StatusBadge({ status }: StatusBadgeProps) {
  const meta = STATUS_META[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium ${meta.classes}`}
    >
      <span
        aria-hidden="true"
        className={`h-1.5 w-1.5 rounded-full ${meta.dotClasses}`}
      />
      {meta.label}
    </span>
  );
}
