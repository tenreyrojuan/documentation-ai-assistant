import { useEffect, useRef } from "react";
import { EmptyStateCard } from "../../../shared/components/EmptyStateCard";
import { ErrorBanner } from "../../../shared/components/ErrorBanner";
import { SkeletonBlock } from "../../../shared/components/SkeletonBlock";
import type { ChatMessage, Citation } from "../types/chat.types";
import { MessageBubble } from "./MessageBubble";

export interface ChatThreadPanelProps {
  messages: ChatMessage[];
  readyDocumentsCount: number;
  selectedDocumentsCount: number;
  isLoadingMessages: boolean;
  isStreaming: boolean;
  streamingContent: string;
  streamingCitations: Citation[];
  error: string | null;
  onSelectCitation: (citation: Citation) => void;
  onDismissError: () => void;
}

export function ChatThreadPanel({
  messages,
  readyDocumentsCount,
  selectedDocumentsCount,
  isLoadingMessages,
  isStreaming,
  streamingContent,
  streamingCitations,
  error,
  onSelectCitation,
  onDismissError,
}: ChatThreadPanelProps) {
  const bottomAnchorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomAnchorRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, streamingContent]);

  const liveAssistantMessage: ChatMessage | null = isStreaming
    ? {
        id: "streaming-assistant-preview",
        session_id: "active",
        role: "ASSISTANT",
        content: streamingContent || "Buscando fragmentos relevantes...",
        selected_document_ids: null,
        citations: streamingCitations,
        created_at: new Date().toISOString(),
      }
    : null;

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50/50 px-4 py-6 sm:px-8">
      <div className="mx-auto max-w-4xl space-y-4">
        {error && <ErrorBanner message={error} onDismiss={onDismissError} />}

        {isLoadingMessages ? (
          <div className="space-y-4" aria-label="Cargando conversación">
            <SkeletonBlock className="ml-auto h-14 w-2/3" />
            <SkeletonBlock className="h-28 w-3/4" />
          </div>
        ) : messages.length === 0 && !isStreaming ? (
          <div className="py-12">
            {readyDocumentsCount === 0 ? (
              <EmptyStateCard
                title="Subí un documento PDF para comenzar"
                description="Una vez que al menos un documento esté en estado Listo, podrás hacer preguntas en lenguaje natural y recibir respuestas con citas exactas."
              />
            ) : selectedDocumentsCount === 0 ? (
              <EmptyStateCard
                title="Ninguna fuente seleccionada"
                description="Marcá al menos un documento PDF listo en el panel izquierdo para habilitar las consultas acotadas."
              />
            ) : (
              <EmptyStateCard
                title="Hacé tu primera consulta sobre la documentación"
                description={`Consultando sobre ${selectedDocumentsCount} fuente(s) activa(s). Las respuestas se basan estrictamente en los PDFs seleccionados e incluyen citas clicables por archivo y página.`}
              />
            )}
          </div>
        ) : (
          <>
            {messages.map((message) => (
              <MessageBubble
                key={message.id}
                message={message}
                onSelectCitation={onSelectCitation}
              />
            ))}
            {liveAssistantMessage && (
              <MessageBubble
                message={liveAssistantMessage}
                isStreaming={true}
                onSelectCitation={onSelectCitation}
              />
            )}
          </>
        )}

        <div ref={bottomAnchorRef} />
      </div>
    </div>
  );
}
