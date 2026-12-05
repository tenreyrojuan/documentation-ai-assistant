import { useState } from "react";
import { Outlet } from "react-router-dom";
import { useAuth } from "../../modules/auth/hooks/useAuth";
import { SourcesSidebar } from "../../modules/documents/components/SourcesSidebar";
import { DocumentsProvider } from "../../modules/documents/context/DocumentsProvider";
import type { DocumentServicePort } from "../../modules/documents/services/documentService";
import { Button } from "../../shared/components/Button";

export interface AppLayoutProps {
  documentServiceOverride?: DocumentServicePort;
}

export function AppLayout({ documentServiceOverride }: AppLayoutProps = {}) {
  const { user, logout } = useAuth();
  const [mobileSourcesOpen, setMobileSourcesOpen] = useState(false);

  return (
    <DocumentsProvider service={documentServiceOverride}>
      <div className="grid h-dvh w-full grid-rows-[auto_1fr] overflow-hidden bg-white">
        <header className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-4 py-2.5 text-white sm:px-6">
          <div className="flex items-center gap-3">
            <Button
              variant="secondary"
              size="sm"
              className="lg:hidden"
              onClick={() => setMobileSourcesOpen((prev) => !prev)}
            >
              Fuentes PDF
            </Button>
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-500 text-xs font-bold text-white">
                AI
              </span>
              <span className="text-sm font-semibold tracking-tight">
                Notebook RAG
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {user && (
              <div className="hidden text-right sm:block">
                <p className="text-xs font-semibold text-white">
                  {user.full_name}
                </p>
                <p className="text-[11px] text-slate-400">{user.email}</p>
              </div>
            )}
            <Button variant="secondary" size="sm" onClick={logout}>
              Cerrar sesión
            </Button>
          </div>
        </header>

        <div className="grid min-h-0 grid-cols-1 overflow-hidden lg:grid-cols-[360px_1fr]">
          <div className="hidden min-h-0 overflow-hidden lg:block">
            <SourcesSidebar />
          </div>

          {mobileSourcesOpen && (
            <div
              className="fixed inset-0 z-40 flex bg-slate-900/40 lg:hidden"
              onClick={() => setMobileSourcesOpen(false)}
            >
              <div
                className="h-full w-80 max-w-[85vw] bg-white shadow-xl"
                onClick={(event) => event.stopPropagation()}
              >
                <SourcesSidebar />
              </div>
            </div>
          )}

          <main className="min-h-0 overflow-hidden">
            <Outlet />
          </main>
        </div>
      </div>
    </DocumentsProvider>
  );
}
