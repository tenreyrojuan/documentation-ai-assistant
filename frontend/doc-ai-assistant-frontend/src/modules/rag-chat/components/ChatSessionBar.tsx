import type { Ref } from "react";
import { Button } from "../../../shared/components/Button";
import {
  ChatHistoryIcon,
  PlusIcon,
  TrashIcon,
} from "../../../shared/components/Icons";
import { SkeletonBlock } from "../../../shared/components/SkeletonBlock";
import type { ChatSession } from "../types/chat.types";

export interface ChatSessionBarProps {
  activeSession: ChatSession | null;
  sessionsCount: number;
  isLoadingSessions: boolean;
  isMobileHistoryOpen: boolean;
  mobileHistoryTriggerRef?: Ref<HTMLButtonElement>;
  onOpenMobileHistory: () => void;
  onStartNewConversation: () => void;
  onRequestDeleteActive: (session: ChatSession) => void;
}

export function ChatSessionBar({
  activeSession,
  sessionsCount,
  isLoadingSessions,
  isMobileHistoryOpen,
  mobileHistoryTriggerRef,
  onOpenMobileHistory,
  onStartNewConversation,
  onRequestDeleteActive,
}: ChatSessionBarProps) {
  return (
    <div className="border-border flex flex-wrap items-center justify-between gap-2.5 border-b px-4 py-3 sm:px-6">
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        {isLoadingSessions ? (
          <SkeletonBlock className="h-6 w-48" label="Cargando conversación" />
        ) : (
          <h2
            title={activeSession?.title ?? "Nueva conversación"}
            className="text-ink truncate text-sm font-semibold sm:text-base"
          >
            {activeSession ? activeSession.title : "Nueva conversación"}
          </h2>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <Button
          ref={mobileHistoryTriggerRef}
          variant="secondary"
          size="sm"
          className="xl:hidden"
          aria-expanded={isMobileHistoryOpen}
          aria-label="Abrir historial de conversaciones"
          onClick={onOpenMobileHistory}
        >
          <ChatHistoryIcon className="text-ink-secondary h-4 w-4" />
          <span className="hidden sm:inline">Conversaciones</span>
          {sessionsCount > 0 && (
            <span className="bg-surface-subtle text-ink-secondary rounded px-1.5 py-0.5 text-xs font-semibold">
              {sessionsCount}
            </span>
          )}
        </Button>

        <Button
          variant="secondary"
          size="sm"
          onClick={onStartNewConversation}
          aria-label="Iniciar nueva conversación"
        >
          <PlusIcon className="text-accent h-4 w-4" />
          <span>Nueva conversación</span>
        </Button>

        {activeSession && (
          <Button
            variant="dangerGhost"
            size="sm"
            onClick={() => onRequestDeleteActive(activeSession)}
            aria-label="Eliminar conversación actual"
            title="Eliminar conversación actual"
          >
            <TrashIcon className="h-4 w-4" />
            <span className="hidden sm:inline">Eliminar</span>
          </Button>
        )}
      </div>
    </div>
  );
}
