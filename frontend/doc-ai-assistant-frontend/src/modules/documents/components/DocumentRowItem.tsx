import {
  formatFileSize,
  formatShortDate,
} from "../../../shared/utils/formatters";
import type { DocumentItem } from "../types/document.types";
import { StatusBadge } from "./StatusBadge";

export interface DocumentRowItemProps {
  document: DocumentItem;
  isSelected: boolean;
  onToggleSelect: (documentId: string) => void;
  onDelete: (documentId: string) => void;
}

export function DocumentRowItem({
  document,
  isSelected,
  onToggleSelect,
  onDelete,
}: DocumentRowItemProps) {
  const isSelectable = document.status === "READY";

  return (
    <li className="group rounded-xl border border-slate-200 bg-white p-3 shadow-2xs transition-colors hover:border-slate-300">
      <div className="flex items-start gap-2.5">
        <input
          type="checkbox"
          checked={isSelectable && isSelected}
          disabled={!isSelectable}
          onChange={() => onToggleSelect(document.id)}
          aria-label={`Incluir ${document.filename} en las consultas`}
          className="mt-1 h-4 w-4 cursor-pointer rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p
              title={document.filename}
              className="truncate text-sm font-medium text-slate-900"
            >
              {document.filename}
            </p>
            <button
              type="button"
              onClick={() => onDelete(document.id)}
              aria-label={`Eliminar ${document.filename}`}
              className="shrink-0 cursor-pointer rounded p-1 text-xs text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
            >
              Eliminar
            </button>
          </div>

          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
            <StatusBadge status={document.status} />
            {document.page_count !== null && (
              <span>{document.page_count} págs.</span>
            )}
            <span>{formatFileSize(document.file_size_bytes)}</span>
            <span>{formatShortDate(document.created_at)}</span>
          </div>

          {document.status === "FAILED" && document.error_message && (
            <p className="mt-2 rounded-md bg-rose-50 px-2 py-1 text-xs text-rose-700">
              {document.error_message}
            </p>
          )}
        </div>
      </div>
    </li>
  );
}
