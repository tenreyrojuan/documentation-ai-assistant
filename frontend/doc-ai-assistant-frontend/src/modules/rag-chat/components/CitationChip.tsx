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
      className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-indigo-200 bg-indigo-50/80 px-2.5 py-1 text-xs font-medium text-indigo-800 transition-colors hover:border-indigo-300 hover:bg-indigo-100 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
    >
      <span className="rounded bg-indigo-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
        [{citation.citation_index}]
      </span>
      <span className="max-w-44 truncate">{citation.filename}</span>
      <span className="text-indigo-600">· pág. {citation.page_number}</span>
    </button>
  );
}
