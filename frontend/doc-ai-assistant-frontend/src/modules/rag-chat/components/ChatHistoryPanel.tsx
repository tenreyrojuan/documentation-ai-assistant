import { Button } from "../../../shared/components/Button";
import {
  ChatHistoryIcon,
  CloseIcon,
  PanelRightIcon,
  PlusIcon,
  TrashIcon,
} from "../../../shared/components/Icons";
import { SkeletonBlock } from "../../../shared/components/SkeletonBlock";
import { formatShortDate } from "../../../shared/utils/formatters";
import type { ChatSession } from "../types/chat.types";

export interface ChatHistoryPanelProps {
  sessions: ChatSession[];
  activeSessionId: string | null;
  isLoadingSessions: boolean;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  onCloseMobile?: () => void;
  onSelectSession: (sessionId: string) => void;
  onStartNewConversation: () => void;
  onRequestDeleteSession: (session: ChatSession) => void;
}

export function ChatHistoryPanel({
  sessions,
  activeSessionId,
  isLoadingSessions,
  isCollapsed = false,
  onToggleCollapse,
  onCloseMobile,
  onSelectSession,
  onStartNewConversation,
  onRequestDeleteSession,
}: ChatHistoryPanelProps) {
  if (isCollapsed && onToggleCollapse) {
    return (
      <aside
        aria-label="Panel de conversaciones contraído"
        className="border-border bg-surface flex h-full flex-col items-center gap-2.5 rounded-2xl border py-3"
      >
        <Button
          variant="ghost"
          size="icon"
          onClick={onToggleCollapse}
          aria-expanded={false}
          aria-label="Expandir panel de conversaciones"
          title="Expandir conversaciones"
        >
          <PanelRightIcon className="h-4 w-4" />
        </Button>

        <Button
          variant="secondary"
          size="icon"
          onClick={onStartNewConversation}
          aria-label="Nueva conversación"
          title="Nueva conversación"
        >
          <PlusIcon className="text-accent h-4 w-4" />
        </Button>

        <div className="text-ink-muted flex flex-col items-center gap-1 pt-2">
          <ChatHistoryIcon className="h-4 w-4" />
          <span
            className="text-ink text-xs font-semibold"
            title={`${sessions.length} conversaciones guardadas`}
          >
            {sessions.length}
          </span>
        </div>
      </aside>
    );
  }

  return (
    <aside
      aria-label="Historial de conversaciones"
      className="border-border bg-surface flex h-full flex-col overflow-hidden rounded-2xl border"
    >
      <div className="border-border flex items-center justify-between border-b px-4 py-3">
        <div className="flex items-center gap-2">
          <h2 className="text-ink text-sm font-semibold">Conversaciones</h2>
          {sessions.length > 0 && (
            <span className="bg-surface-subtle text-ink-secondary rounded-md px-2 py-0.5 text-xs font-semibold">
              {sessions.length}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          {onToggleCollapse && (
            <Button
              variant="ghost"
              size="icon"
              onClick={onToggleCollapse}
              aria-expanded={true}
              aria-label="Contraer panel de conversaciones"
              title="Contraer conversaciones"
            >
              <PanelRightIcon className="h-4 w-4" />
            </Button>
          )}
          {onCloseMobile && (
            <Button
              variant="ghost"
              size="icon"
              onClick={onCloseMobile}
              aria-label="Cerrar panel de conversaciones"
            >
              <CloseIcon className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>

      <div className="border-border border-b p-3.5">
        <Button
          variant="secondary"
          size="md"
          className="w-full justify-start"
          onClick={() => {
            onStartNewConversation();
            onCloseMobile?.();
          }}
        >
          <PlusIcon className="text-accent h-4 w-4" />
          <span>Nueva conversación</span>
        </Button>
      </div>

      <nav
        aria-label="Lista de conversaciones"
        className="flex-1 overflow-y-auto p-3"
      >
        {isLoadingSessions ? (
          <div className="space-y-2" aria-label="Cargando conversaciones">
            <SkeletonBlock className="h-14 w-full" />
            <SkeletonBlock className="h-14 w-full" />
            <SkeletonBlock className="h-14 w-full" />
          </div>
        ) : sessions.length === 0 ? (
          <div className="border-border bg-surface-subtle rounded-xl border border-dashed p-5 text-center">
            <p className="text-ink text-sm font-medium">
              Aún no hay conversaciones
            </p>
            <p className="text-ink-muted mt-1 text-xs leading-relaxed">
              Enviá tu primera pregunta sobre tus documentos y se guardará aquí
              automáticamente.
            </p>
          </div>
        ) : (
          <ul className="space-y-1.5">
            {sessions.map((session) => {
              const isActive = session.id === activeSessionId;
              return (
                <li
                  key={session.id}
                  className={`group flex items-center gap-1 rounded-xl border transition-colors duration-150 ${
                    isActive
                      ? "border-accent-border bg-accent-soft/70"
                      : "hover:border-border hover:bg-surface-hover border-transparent"
                  }`}
                >
                  <button
                    type="button"
                    aria-current={isActive ? "page" : undefined}
                    onClick={() => {
                      onSelectSession(session.id);
                      onCloseMobile?.();
                    }}
                    className="flex min-h-11 min-w-0 flex-1 items-start gap-2.5 rounded-xl px-3 py-2.5 text-left"
                  >
                    <ChatHistoryIcon
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        isActive
                          ? "text-accent"
                          : "text-ink-muted group-hover:text-ink-secondary"
                      }`}
                    />
                    <span className="min-w-0 flex-1">
                      <span
                        title={session.title}
                        className={`block truncate text-sm ${
                          isActive
                            ? "text-ink font-semibold"
                            : "text-ink-secondary group-hover:text-ink font-medium"
                        }`}
                      >
                        {session.title}
                      </span>
                      <span className="text-ink-muted mt-0.5 block text-xs">
                        {formatShortDate(session.updated_at)}
                      </span>
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onRequestDeleteSession(session)}
                    aria-label={`Eliminar conversación ${session.title}`}
                    title="Eliminar conversación"
                    className="text-ink-muted hover:bg-danger-soft hover:text-danger mr-1.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors duration-150"
                  >
                    <TrashIcon className="h-4 w-4" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </nav>
    </aside>
  );
}
