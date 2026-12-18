import type { Citation } from "../types/chat.types";

export interface CitationChipProps {
  citation: Citation;
  onSelect: (citation: Citation) => void;
}

export function CitationChip({ citation, onSelect }: CitationChipProps) {
  return (
    <button
      type="button"
      onClick={() => onSelect(citation)}
      title={`Inspeccionar fragmento de ${citation.filename} (pág. ${citation.page_number})`}
      className="border-border bg-surface-subtle text-ink hover:border-accent-border hover:bg-accent-soft inline-flex min-h-8 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors duration-150"
    >
      <span className="bg-accent rounded-md px-1.5 py-0.5 text-xs font-semibold text-white">
        [{citation.citation_index}]
      </span>
      <span className="max-w-44 truncate">{citation.filename}</span>
      <span className="text-ink-muted">pág. {citation.page_number}</span>
    </button>
  );
}
