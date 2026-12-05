import { Button } from "../../../shared/components/Button";
import type { Citation } from "../types/chat.types";

export interface CitationInspectorModalProps {
  citation: Citation | null;
  onClose: () => void;
}

export function CitationInspectorModal({
  citation,
  onClose,
}: CitationInspectorModalProps) {
  if (!citation) {
    return null;
  }

  const similarityPct = Math.round(citation.similarity_score * 100);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="citation-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <span className="inline-block rounded bg-indigo-600 px-2 py-0.5 text-xs font-bold text-white">
              Cita [{citation.citation_index}]
            </span>
            <h2
              id="citation-modal-title"
              className="mt-2 text-base font-semibold text-slate-900"
            >
              {citation.filename}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Página exacta: <strong>{citation.page_number}</strong> · Similitud
              vectorial: <strong>{similarityPct}%</strong>
            </p>
          </div>
          <Button variant="ghost" size="sm" onClick={onClose}>
            Cerrar
          </Button>
        </div>

        <div className="mt-4">
          <p className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">
            Fragmento original extraído del PDF
          </p>
          <blockquote className="max-h-80 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm leading-relaxed whitespace-pre-wrap text-slate-800">
            {citation.excerpt}
          </blockquote>
        </div>
      </div>
    </div>
  );
}
