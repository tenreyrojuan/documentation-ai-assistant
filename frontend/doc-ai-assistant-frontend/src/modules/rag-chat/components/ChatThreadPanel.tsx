import { useEffect, useRef } from "react";
import { EmptyStateCard } from "../../../shared/components/EmptyStateCard";
import { ErrorBanner } from "../../../shared/components/ErrorBanner";
import {
  ChatHistoryIcon,
  DocumentIcon,
} from "../../../shared/components/Icons";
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

  const showNoSourcesWarning =
    messages.length > 0 &&
    readyDocumentsCount > 0 &&
    selectedDocumentsCount === 0;

  return (
    <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-8">
      <div className="mx-auto max-w-[74ch] space-y-6">
        {error && (
          <ErrorBanner
            tone="error"
            title="No se pudo completar la consulta"
            message={error}
            onDismiss={onDismissError}
          />
        )}

        {showNoSourcesWarning && (
          <ErrorBanner
            tone="warning"
            title="Sin fuentes seleccionadas"
            message="Marcá al menos un documento disponible en el panel de fuentes para enviar una nueva consulta."
          />
        )}

        {isLoadingMessages ? (
          <div className="space-y-4" aria-label="Cargando conversación">
            <SkeletonBlock className="ml-auto h-14 w-2/3" />
            <SkeletonBlock className="h-32 w-full" />
            <SkeletonBlock className="h-24 w-4/5" />
          </div>
        ) : messages.length === 0 && !isStreaming ? (
          <div className="py-10 sm:py-16">
            {readyDocumentsCount === 0 ? (
              <EmptyStateCard
                icon={<DocumentIcon className="h-5 w-5" />}
                title="Subí un documento PDF para comenzar"
                description="Cuando al menos un documento esté listo en el panel de fuentes, vas a poder hacer preguntas y revisar cada respuesta con citas exactas por archivo y página."
              />
            ) : selectedDocumentsCount === 0 ? (
              <EmptyStateCard
                icon={<DocumentIcon className="h-5 w-5" />}
                title="Ninguna fuente seleccionada"
                description="Activá al menos un documento PDF en el panel de fuentes para habilitar el envío de consultas."
              />
            ) : (
              <EmptyStateCard
                icon={<ChatHistoryIcon className="h-5 w-5" />}
                title="Consultá tu documentación"
                description={
                  selectedDocumentsCount === 1
                    ? "Tenés 1 documento activo. Escribí tu pregunta abajo para obtener una respuesta con citas directas a su página."
                    : `Tenés ${selectedDocumentsCount} documentos activos. Escribí tu pregunta abajo para obtener una respuesta respaldada con citas de archivo y página.`
                }
              />
            )}
          </div>
        ) : (
          <div className="space-y-7">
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
          </div>
        )}

        <div ref={bottomAnchorRef} />
      </div>
    </div>
  );
}
