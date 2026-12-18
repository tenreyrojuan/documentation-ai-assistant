import { DocumentIcon, TrashIcon } from "../../../shared/components/Icons";
import { sanitizeDocumentFailureMessage } from "../../../shared/utils/errorMessages";
import { formatFileSize } from "../../../shared/utils/formatters";
import type { DocumentItem } from "../types/document.types";
import { StatusBadge } from "./StatusBadge";

export interface DocumentRowItemProps {
  document: DocumentItem;
  isSelected: boolean;
  onToggleSelect: (documentId: string) => void;
  onRequestDelete: (document: DocumentItem) => void;
}

export function DocumentRowItem({
  document,
  isSelected,
  onToggleSelect,
  onRequestDelete,
}: DocumentRowItemProps) {
  const isSelectable = document.status === "READY";
  const checkboxId = `source-select-${document.id}`;

  return (
    <li
      className={`group rounded-xl border p-3 transition-colors duration-150 ${
        isSelectable && isSelected
          ? "border-accent-border bg-accent-soft/45"
          : "bg-surface-subtle hover:border-border hover:bg-surface-hover border-transparent"
      }`}
    >
      <div className="flex items-start gap-2.5">
        <span
          className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border text-xs font-semibold ${
            document.status === "FAILED"
              ? "border-danger-border bg-danger-soft text-danger"
              : isSelectable && isSelected
                ? "border-accent-border bg-surface text-accent"
                : "border-border bg-surface text-ink-secondary"
          }`}
        >
          <DocumentIcon className="h-4 w-4" />
        </span>

        <div className="min-w-0 flex-1">
          <label
            htmlFor={checkboxId}
            title={document.filename}
            className={`block truncate text-sm font-medium ${
              isSelectable ? "text-ink" : "text-ink-muted"
            }`}
          >
            {document.filename}
          </label>

          <div className="text-ink-muted mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            {document.status !== "READY" && (
              <StatusBadge status={document.status} />
            )}
            {document.page_count !== null && (
              <span>{document.page_count} págs.</span>
            )}
            <span>{formatFileSize(document.file_size_bytes)}</span>
          </div>

          {document.status === "FAILED" && (
            <p
              role="alert"
              className="border-danger-border bg-danger-soft text-danger mt-2 rounded-lg border px-2.5 py-1.5 text-xs leading-snug"
            >
              {sanitizeDocumentFailureMessage(document.error_message)}
            </p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => onRequestDelete(document)}
            aria-label={`Eliminar ${document.filename}`}
            title="Eliminar documento"
            className="text-ink-muted hover:bg-danger-soft hover:text-danger inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors duration-150"
          >
            <TrashIcon className="h-4 w-4" />
          </button>

          <input
            id={checkboxId}
            type="checkbox"
            checked={isSelectable && isSelected}
            disabled={!isSelectable}
            onChange={() => onToggleSelect(document.id)}
            aria-label={`Incluir ${document.filename} en las consultas`}
            className="border-border-strong accent-accent h-4 w-4 rounded disabled:opacity-40"
          />
        </div>
      </div>
    </li>
  );
}
