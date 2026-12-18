import { useEffect, useRef, useState } from "react";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog";
import { useDocumentsContext } from "../../documents/hooks/useDocumentsContext";
import { ChatComposerForm } from "../components/ChatComposerForm";
import { ChatHistoryPanel } from "../components/ChatHistoryPanel";
import { ChatSessionBar } from "../components/ChatSessionBar";
import { ChatThreadPanel } from "../components/ChatThreadPanel";
import { CitationInspectorModal } from "../components/CitationInspectorModal";
import { useRagChat } from "../hooks/useRagChat";
import type { ChatServicePort } from "../services/chatService";
import type { ChatSession } from "../types/chat.types";

export interface ChatWorkspacePageProps {
  chatServiceOverride?: ChatServicePort;
}

export function ChatWorkspacePage({
  chatServiceOverride,
}: ChatWorkspacePageProps = {}) {
  const { readyDocuments, selectedDocumentIds } = useDocumentsContext();
  const chatState = useRagChat(chatServiceOverride);

  const [desktopHistoryCollapsed, setDesktopHistoryCollapsed] = useState(false);
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false);
  const [pendingDeleteSession, setPendingDeleteSession] =
    useState<ChatSession | null>(null);

  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const mobileHistoryTriggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!mobileHistoryOpen) {
      return undefined;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileHistoryOpen(false);
        mobileHistoryTriggerRef.current?.focus();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileHistoryOpen]);

  const closeMobileHistory = () => {
    setMobileHistoryOpen(false);
    mobileHistoryTriggerRef.current?.focus();
  };

  const handleStartNewConversation = () => {
    void chatState.startNewConversation().then(() => {
      window.requestAnimationFrame(() => {
        composerRef.current?.focus();
      });
    });
  };

  const handleConfirmDeleteSession = async () => {
    if (!pendingDeleteSession) {
      return;
    }
    const targetId = pendingDeleteSession.id;
    await chatState.deleteSession(targetId);
    setPendingDeleteSession(null);
  };

  return (
    <div className="flex h-full min-h-0 gap-3 overflow-hidden">
      <section
        aria-label="Espacio de conversación"
        className="border-border bg-surface flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border"
      >
        <ChatSessionBar
          activeSession={chatState.activeSession}
          sessionsCount={chatState.sessions.length}
          isLoadingSessions={chatState.isLoadingSessions}
          isMobileHistoryOpen={mobileHistoryOpen}
          mobileHistoryTriggerRef={mobileHistoryTriggerRef}
          onOpenMobileHistory={() => setMobileHistoryOpen(true)}
          onStartNewConversation={handleStartNewConversation}
          onRequestDeleteActive={setPendingDeleteSession}
        />

        <ChatThreadPanel
          messages={chatState.messages}
          readyDocumentsCount={readyDocuments.length}
          selectedDocumentsCount={selectedDocumentIds.length}
          isLoadingMessages={chatState.isLoadingMessages}
          isStreaming={chatState.isStreaming}
          streamingContent={chatState.streamingContent}
          streamingCitations={chatState.streamingCitations}
          error={chatState.error}
          onSelectCitation={chatState.inspectCitation}
          onDismissError={chatState.dismissError}
        />

        <ChatComposerForm
          selectedSourcesCount={selectedDocumentIds.length}
          isStreaming={chatState.isStreaming}
          textareaRef={composerRef}
          onSend={(question) =>
            chatState.sendMessage(question, selectedDocumentIds)
          }
          onCancelStream={chatState.cancelStream}
        />
      </section>

      <div
        className={`hidden min-h-0 shrink-0 transition-[width] duration-150 xl:block ${
          desktopHistoryCollapsed ? "w-14" : "w-72 2xl:w-76"
        }`}
      >
        <ChatHistoryPanel
          sessions={chatState.sessions}
          activeSessionId={chatState.activeSessionId}
          isLoadingSessions={chatState.isLoadingSessions}
          isCollapsed={desktopHistoryCollapsed}
          onToggleCollapse={() => setDesktopHistoryCollapsed((prev) => !prev)}
          onSelectSession={(id) => {
            void chatState.selectSession(id);
          }}
          onStartNewConversation={handleStartNewConversation}
          onRequestDeleteSession={setPendingDeleteSession}
        />
      </div>

      {mobileHistoryOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Historial de conversaciones"
          className="bg-ink/40 fixed inset-0 z-40 flex justify-end p-2.5 xl:hidden"
          onClick={closeMobileHistory}
        >
          <div
            className="h-full w-84 max-w-[90vw]"
            onClick={(event) => event.stopPropagation()}
          >
            <ChatHistoryPanel
              sessions={chatState.sessions}
              activeSessionId={chatState.activeSessionId}
              isLoadingSessions={chatState.isLoadingSessions}
              onCloseMobile={closeMobileHistory}
              onSelectSession={(id) => {
                void chatState.selectSession(id);
              }}
              onStartNewConversation={handleStartNewConversation}
              onRequestDeleteSession={setPendingDeleteSession}
            />
          </div>
        </div>
      )}

      <CitationInspectorModal
        citation={chatState.activeCitation}
        onClose={() => chatState.inspectCitation(null)}
      />

      <ConfirmDialog
        isOpen={pendingDeleteSession !== null}
        title="Eliminar conversación"
        description={
          pendingDeleteSession
            ? `Se eliminará permanentemente "${pendingDeleteSession.title}" junto con todos sus mensajes. Esta acción no se puede deshacer.`
            : ""
        }
        confirmLabel="Eliminar conversación"
        isConfirming={
          pendingDeleteSession !== null &&
          chatState.deletingSessionId === pendingDeleteSession.id
        }
        onConfirm={() => {
          void handleConfirmDeleteSession();
        }}
        onCancel={() => {
          if (chatState.deletingSessionId === null) {
            setPendingDeleteSession(null);
          }
        }}
      />
    </div>
  );
}
