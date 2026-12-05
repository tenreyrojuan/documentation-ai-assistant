import { useDocumentsContext } from "../../documents/hooks/useDocumentsContext";
import { ChatComposerForm } from "../components/ChatComposerForm";
import { ChatSessionBar } from "../components/ChatSessionBar";
import { ChatThreadPanel } from "../components/ChatThreadPanel";
import { CitationInspectorModal } from "../components/CitationInspectorModal";
import { useRagChat } from "../hooks/useRagChat";
import type { ChatServicePort } from "../services/chatService";

export interface ChatWorkspacePageProps {
  chatServiceOverride?: ChatServicePort;
}

export function ChatWorkspacePage({
  chatServiceOverride,
}: ChatWorkspacePageProps = {}) {
  const { readyDocuments, selectedDocumentIds } = useDocumentsContext();
  const chatState = useRagChat(chatServiceOverride);

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <ChatSessionBar
        sessions={chatState.sessions}
        activeSessionId={chatState.activeSessionId}
        isLoadingSessions={chatState.isLoadingSessions}
        onSelectSession={(id) => {
          void chatState.selectSession(id);
        }}
        onCreateSession={() => {
          void chatState.createNewSession();
        }}
        onDeleteSession={(id) => {
          void chatState.deleteSession(id);
        }}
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
        onSend={(question) =>
          chatState.sendMessage(question, selectedDocumentIds)
        }
        onCancelStream={chatState.cancelStream}
      />

      <CitationInspectorModal
        citation={chatState.activeCitation}
        onClose={() => chatState.inspectCitation(null)}
      />
    </div>
  );
}
