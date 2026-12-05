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
  const isUser = message.role === "USER";

  return (
    <article
      className={`flex w-full ${isUser ? "justify-end" : "justify-start"}`}
    >
      <div
        className={`max-w-3xl rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-2xs ${
          isUser
            ? "bg-indigo-600 text-white"
            : "border border-slate-200 bg-white text-slate-800"
        }`}
      >
        <div className="mb-1 text-[11px] font-semibold tracking-wide uppercase opacity-70">
          {isUser ? "Vos" : "Asistente RAG"}
        </div>

        <p className="whitespace-pre-wrap">
          {message.content}
          {isStreaming && (
            <span
              aria-label="Generando respuesta"
              className="ml-1 inline-block h-4 w-1.5 animate-pulse bg-indigo-600 align-middle"
            />
          )}
        </p>

        {!isUser && message.citations.length > 0 && (
          <div className="mt-3 border-t border-slate-100 pt-2.5">
            <p className="mb-1.5 text-[11px] font-semibold text-slate-500">
              Fuentes verificadas (clic para inspeccionar fragmento):
            </p>
            <div className="flex flex-wrap gap-1.5">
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
      </div>
    </article>
  );
}
