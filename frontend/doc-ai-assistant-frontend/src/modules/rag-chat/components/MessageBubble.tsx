import { useState } from "react";
import { CheckIcon, CopyIcon } from "../../../shared/components/Icons";
import { MarkdownContent } from "../../../shared/components/MarkdownContent";
import type { ChatMessage, Citation } from "../types/chat.types";
import { CitationChip } from "./CitationChip";

export interface MessageBubbleProps {
  message: ChatMessage;
  isStreaming?: boolean;
  onSelectCitation: (citation: Citation) => void;
}

export function MessageBubble({
  message,
  isStreaming = false,
  onSelectCitation,
}: MessageBubbleProps) {
  const [copied, setCopied] = useState(false);
  const isUser = message.role === "USER";

  const handleCopyMessage = () => {
    if (!navigator.clipboard) {
      return;
    }
    void navigator.clipboard.writeText(message.content).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    });
  };

  if (isUser) {
    return (
      <article aria-label="Tu consulta" className="flex w-full justify-end">
        <div className="border-border bg-surface-subtle text-ink max-w-[85%] rounded-2xl border px-4 py-3 text-base leading-relaxed sm:max-w-[75%]">
          <p className="whitespace-pre-wrap">{message.content}</p>
        </div>
      </article>
    );
  }

  return (
    <article aria-label="Respuesta del asistente" className="w-full py-1">
      <div className="space-y-3">
        <div className="min-w-0">
          <MarkdownContent
            content={message.content}
            citations={message.citations}
            onSelectCitation={onSelectCitation}
          />
          {isStreaming && (
            <span
              role="status"
              aria-label="Generando respuesta"
              className="text-accent mt-2 inline-flex items-center gap-2 text-xs font-medium"
            >
              <span
                aria-hidden="true"
                className="bg-accent h-2 w-2 rounded-full"
              />
              Escribiendo respuesta...
            </span>
          )}
        </div>

        {!isStreaming && message.citations.length > 0 && (
          <div className="border-border/80 border-t pt-3">
            <p className="text-ink-muted mb-2 text-xs font-medium">
              Fuentes citadas (seleccioná una cita para leer el fragmento
              original):
            </p>
            <div className="flex flex-wrap gap-2">
              {message.citations.map((citation) => (
                <CitationChip
                  key={`${message.id}-cit-${citation.citation_index}`}
                  citation={citation}
                  onSelect={onSelectCitation}
                />
              ))}
            </div>
          </div>
        )}

        {!isStreaming && message.content.length > 0 && (
          <div className="flex items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={handleCopyMessage}
              aria-label={copied ? "Respuesta copiada" : "Copiar respuesta"}
              className="text-ink-muted hover:bg-surface-hover hover:text-ink inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium transition-colors duration-150"
            >
              {copied ? (
                <>
                  <CheckIcon className="text-success h-3.5 w-3.5" />
                  <span>Copiado</span>
                </>
              ) : (
                <>
                  <CopyIcon className="h-3.5 w-3.5" />
                  <span>Copiar respuesta</span>
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </article>
  );
}
