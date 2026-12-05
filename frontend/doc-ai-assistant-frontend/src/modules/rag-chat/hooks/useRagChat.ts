import { useCallback, useEffect, useRef, useState } from "react";
import { AppRequestError } from "../../../shared/api/errors";
import { hasNonWhitespaceText } from "../../../shared/utils/formatters";
import { chatService, type ChatServicePort } from "../services/chatService";
import type { ChatMessage, ChatSession, Citation } from "../types/chat.types";

function toErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof AppRequestError) {
    return error.detail;
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

export interface UseRagChatResult {
  sessions: ChatSession[];
  activeSessionId: string | null;
  messages: ChatMessage[];
  isLoadingSessions: boolean;
  isLoadingMessages: boolean;
  isStreaming: boolean;
  streamingContent: string;
  streamingCitations: Citation[];
  error: string | null;
  activeCitation: Citation | null;
  selectSession: (sessionId: string) => Promise<void>;
  createNewSession: () => Promise<string | null>;
  deleteSession: (sessionId: string) => Promise<void>;
  sendMessage: (
    question: string,
    selectedDocumentIds: string[]
  ) => Promise<void>;
  cancelStream: () => void;
  inspectCitation: (citation: Citation | null) => void;
  dismissError: () => void;
}

export function useRagChat(
  service: ChatServicePort = chatService
): UseRagChatResult {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoadingSessions, setIsLoadingSessions] = useState<boolean>(true);
  const [isLoadingMessages, setIsLoadingMessages] = useState<boolean>(false);
  const [isStreaming, setIsStreaming] = useState<boolean>(false);
  const [streamingContent, setStreamingContent] = useState<string>("");
  const [streamingCitations, setStreamingCitations] = useState<Citation[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [activeCitation, setActiveCitation] = useState<Citation | null>(null);

  const streamAbortRef = useRef<AbortController | null>(null);

  const cancelStream = useCallback(() => {
    if (streamAbortRef.current) {
      streamAbortRef.current.abort();
      streamAbortRef.current = null;
    }
    setIsStreaming(false);
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    service
      .listSessions(controller.signal)
      .then(async (loadedSessions) => {
        setSessions(loadedSessions);
        setIsLoadingSessions(false);
        if (loadedSessions.length > 0) {
          const firstId = loadedSessions[0].id;
          setActiveSessionId(firstId);
          setIsLoadingMessages(true);
          try {
            const detail = await service.getSessionDetail(
              firstId,
              controller.signal
            );
            setMessages(detail.messages);
          } finally {
            setIsLoadingMessages(false);
          }
        }
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setError(
          toErrorMessage(err, "No se pudo cargar el historial de sesiones.")
        );
        setIsLoadingSessions(false);
      });

    return () => {
      controller.abort();
      if (streamAbortRef.current) {
        streamAbortRef.current.abort();
      }
    };
  }, [service]);

  const selectSession = useCallback(
    async (sessionId: string) => {
      if (sessionId === activeSessionId) {
        return;
      }
      cancelStream();
      setActiveSessionId(sessionId);
      setIsLoadingMessages(true);
      setError(null);
      try {
        const detail = await service.getSessionDetail(sessionId);
        setMessages(detail.messages);
      } catch (err) {
        setError(toErrorMessage(err, "No se pudieron recuperar los mensajes."));
      } finally {
        setIsLoadingMessages(false);
      }
    },
    [activeSessionId, cancelStream, service]
  );

  const createNewSession = useCallback(async (): Promise<string | null> => {
    cancelStream();
    setError(null);
    try {
      const created = await service.createSession();
      setSessions((prev) => [created, ...prev]);
      setActiveSessionId(created.id);
      setMessages([]);
      setStreamingContent("");
      setStreamingCitations([]);
      return created.id;
    } catch (err) {
      setError(toErrorMessage(err, "No se pudo crear una nueva conversación."));
      return null;
    }
  }, [cancelStream, service]);

  const deleteSession = useCallback(
    async (sessionId: string) => {
      cancelStream();
      try {
        await service.deleteSession(sessionId);
        const remaining = sessions.filter((item) => item.id !== sessionId);
        setSessions(remaining);
        if (activeSessionId === sessionId) {
          if (remaining.length > 0) {
            const nextId = remaining[0].id;
            setActiveSessionId(nextId);
            const detail = await service.getSessionDetail(nextId);
            setMessages(detail.messages);
          } else {
            setActiveSessionId(null);
            setMessages([]);
          }
        }
      } catch (err) {
        setError(toErrorMessage(err, "No se pudo eliminar la sesión de chat."));
      }
    },
    [activeSessionId, cancelStream, service, sessions]
  );

  const sendMessage = useCallback(
    async (question: string, selectedDocumentIds: string[]) => {
      if (!hasNonWhitespaceText(question) || isStreaming) {
        return;
      }

      setError(null);
      let targetSessionId = activeSessionId;

      if (!targetSessionId) {
        try {
          const created = await service.createSession();
          setSessions((prev) => [created, ...prev]);
          setActiveSessionId(created.id);
          targetSessionId = created.id;
        } catch (err) {
          setError(
            toErrorMessage(err, "No se pudo iniciar la sesión de chat.")
          );
          return;
        }
      }

      const optimisticUserMessage: ChatMessage = {
        id: `local-user-${Date.now()}`,
        session_id: targetSessionId,
        role: "USER",
        content: question,
        selected_document_ids: selectedDocumentIds,
        citations: [],
        created_at: new Date().toISOString(),
      };

      setMessages((prev) => [...prev, optimisticUserMessage]);
      setIsStreaming(true);
      setStreamingContent("");
      setStreamingCitations([]);

      const controller = new AbortController();
      streamAbortRef.current = controller;

      let accumulatedText = "";
      let latestCitations: Citation[] = [];

      try {
        await service.streamMessage(
          targetSessionId,
          {
            question,
            document_ids: selectedDocumentIds,
          },
          {
            signal: controller.signal,
            onEvent: (event) => {
              if (event.type === "citations") {
                latestCitations = event.citations;
                setStreamingCitations(event.citations);
              } else if (event.type === "token") {
                accumulatedText += event.content;
                setStreamingContent(accumulatedText);
              } else if (event.type === "done") {
                const assistantMessage: ChatMessage = {
                  id: event.message_id,
                  session_id: targetSessionId,
                  role: "ASSISTANT",
                  content: accumulatedText,
                  selected_document_ids: null,
                  citations: latestCitations,
                  created_at: new Date().toISOString(),
                };
                setMessages((prev) => [...prev, assistantMessage]);
                setSessions((prev) =>
                  prev.map((sessionItem) =>
                    sessionItem.id === targetSessionId
                      ? {
                          ...sessionItem,
                          title: event.session_title,
                          updated_at: new Date().toISOString(),
                        }
                      : sessionItem
                  )
                );
                setStreamingContent("");
                setStreamingCitations([]);
              } else if (event.type === "error") {
                setError(event.detail);
              }
            },
          }
        );
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          if (hasNonWhitespaceText(accumulatedText)) {
            const cancelledAssistantMessage: ChatMessage = {
              id: `cancelled-${Date.now()}`,
              session_id: targetSessionId,
              role: "ASSISTANT",
              content: `${accumulatedText} [Generación cancelada]`,
              selected_document_ids: null,
              citations: latestCitations,
              created_at: new Date().toISOString(),
            };
            setMessages((prev) => [...prev, cancelledAssistantMessage]);
          }
          setStreamingContent("");
          setStreamingCitations([]);
          return;
        }
        setError(
          toErrorMessage(
            err,
            "Ocurrió un error al recibir la respuesta del asistente."
          )
        );
      } finally {
        streamAbortRef.current = null;
        setIsStreaming(false);
      }
    },
    [activeSessionId, isStreaming, service]
  );

  const inspectCitation = useCallback((citation: Citation | null) => {
    setActiveCitation(citation);
  }, []);

  const dismissError = useCallback(() => {
    setError(null);
  }, []);

  return {
    sessions,
    activeSessionId,
    messages,
    isLoadingSessions,
    isLoadingMessages,
    isStreaming,
    streamingContent,
    streamingCitations,
    error,
    activeCitation,
    selectSession,
    createNewSession,
    deleteSession,
    sendMessage,
    cancelStream,
    inspectCitation,
    dismissError,
  };
}
