import { Button } from "../../../shared/components/Button";
import { SkeletonBlock } from "../../../shared/components/SkeletonBlock";
import type { ChatSession } from "../types/chat.types";

export interface ChatSessionBarProps {
  sessions: ChatSession[];
  activeSessionId: string | null;
  isLoadingSessions: boolean;
  onSelectSession: (sessionId: string) => void;
  onCreateSession: () => void;
  onDeleteSession: (sessionId: string) => void;
}

export function ChatSessionBar({
  sessions,
  activeSessionId,
  isLoadingSessions,
  onSelectSession,
  onCreateSession,
  onDeleteSession,
}: ChatSessionBarProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2.5 sm:px-6">
      <div className="flex items-center gap-2">
        {isLoadingSessions ? (
          <SkeletonBlock className="h-8 w-48" label="Cargando sesiones" />
        ) : sessions.length > 0 ? (
          <div className="flex items-center gap-2">
            <label htmlFor="session-selector" className="sr-only">
              Sesión activa
            </label>
            <select
              id="session-selector"
              value={activeSessionId ?? ""}
              onChange={(event) => onSelectSession(event.target.value)}
              className="max-w-xs truncate rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
            >
              {sessions.map((session) => (
                <option key={session.id} value={session.id}>
                  {session.title}
                </option>
              ))}
            </select>

            {activeSessionId && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onDeleteSession(activeSessionId)}
                aria-label="Eliminar conversación actual"
              >
                Borrar chat
              </Button>
            )}
          </div>
        ) : (
          <span className="text-sm font-medium text-slate-600">
            Nueva sesión de consulta
          </span>
        )}
      </div>

      <Button variant="primary" size="sm" onClick={onCreateSession}>
        + Nueva conversación
      </Button>
    </div>
  );
}
