import { useEffect, useRef } from "react";
import { Button } from "../../../shared/components/Button";
import { CloseIcon } from "../../../shared/components/Icons";
import { MarkdownContent } from "../../../shared/components/MarkdownContent";
import type { Citation } from "../types/chat.types";

export interface CitationInspectorModalProps {
  citation: Citation | null;
  onClose: () => void;
}

export function CitationInspectorModal({
  citation,
  onClose,
}: CitationInspectorModalProps) {
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!citation) {
      return undefined;
    }

    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [citation, onClose]);

  if (!citation) {
    return null;
  }

  const relevancePct = Math.round(citation.similarity_score * 100);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="citation-modal-title"
      className="bg-ink/45 fixed inset-0 z-50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="border-border bg-surface flex max-h-[85dvh] w-full max-w-2xl flex-col rounded-2xl border shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="border-border flex items-start justify-between gap-4 border-b px-6 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="bg-accent inline-flex rounded-md px-2 py-0.5 text-xs font-semibold text-white">
                Cita [{citation.citation_index}]
              </span>
              <span className="text-ink-muted text-xs font-medium">
                Página {citation.page_number}
              </span>
              <span className="text-ink-muted text-xs">
                Coincidencia:{" "}
                <strong className="text-ink">{relevancePct}%</strong>
              </span>
            </div>
            <h2
              id="citation-modal-title"
              className="text-ink mt-2 truncate text-base font-semibold"
              title={citation.filename}
            >
              {citation.filename}
            </h2>
          </div>

          <Button
            ref={closeButtonRef}
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Cerrar inspector de cita"
          >
            <CloseIcon className="h-4 w-4" />
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          <p className="text-ink-muted mb-3 text-xs font-semibold">
            Fragmento original del documento
          </p>
          <blockquote className="border-border bg-surface-subtle rounded-xl border p-4">
            <MarkdownContent content={citation.excerpt} />
          </blockquote>
        </div>

        <div className="border-border flex justify-end border-t px-6 py-3">
          <Button variant="secondary" size="sm" onClick={onClose}>
            Cerrar
          </Button>
        </div>
      </div>
    </div>
  );
}
