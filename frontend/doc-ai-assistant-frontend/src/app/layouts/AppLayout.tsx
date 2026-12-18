import { useEffect, useRef, useState } from "react";
import { Outlet } from "react-router-dom";
import { useAuth } from "../../modules/auth/hooks/useAuth";
import { SourcesSidebar } from "../../modules/documents/components/SourcesSidebar";
import { DocumentsProvider } from "../../modules/documents/context/DocumentsProvider";
import { useDocumentsContext } from "../../modules/documents/hooks/useDocumentsContext";
import type { DocumentServicePort } from "../../modules/documents/services/documentService";
import { Button } from "../../shared/components/Button";
import {
  BrandMarkIcon,
  LogOutIcon,
  PanelLeftIcon,
} from "../../shared/components/Icons";

export interface AppLayoutProps {
  documentServiceOverride?: DocumentServicePort;
}

function getUserInitials(fullName: string): string {
  const parts = fullName.split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return "U";
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function AppShell() {
  const { user, logout } = useAuth();
  const { selectedDocumentIds, readyDocuments } = useDocumentsContext();
  const [mobileSourcesOpen, setMobileSourcesOpen] = useState(false);
  const [desktopSourcesCollapsed, setDesktopSourcesCollapsed] = useState(false);
  const mobileSourcesTriggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!mobileSourcesOpen) {
      return undefined;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileSourcesOpen(false);
        mobileSourcesTriggerRef.current?.focus();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileSourcesOpen]);

  const closeMobileSources = () => {
    setMobileSourcesOpen(false);
    mobileSourcesTriggerRef.current?.focus();
  };

  return (
    <div className="bg-canvas grid h-dvh w-full grid-rows-[auto_1fr] overflow-hidden">
      <header className="flex min-h-14 items-center justify-between gap-3 px-3 py-2 sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <Button
            ref={mobileSourcesTriggerRef}
            variant="secondary"
            size="sm"
            className="lg:hidden"
            aria-expanded={mobileSourcesOpen}
            aria-label="Abrir panel de fuentes"
            onClick={() => setMobileSourcesOpen((prev) => !prev)}
          >
            <PanelLeftIcon className="text-accent h-4 w-4" />
            <span>Fuentes</span>
            {readyDocuments.length > 0 && (
              <span className="bg-accent-soft text-accent rounded px-1.5 py-0.5 text-xs font-semibold">
                {selectedDocumentIds.length}
              </span>
            )}
          </Button>

          <div className="flex min-w-0 items-center gap-2.5">
            <span className="bg-accent flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white">
              <BrandMarkIcon className="h-4 w-4" />
            </span>
            <h1 className="text-ink truncate text-base font-semibold tracking-tight">
              Cuaderno Documental
            </h1>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
          {user && (
            <div className="flex items-center gap-2.5">
              <div className="hidden text-right sm:block">
                <p className="text-ink text-xs font-semibold">
                  {user.full_name}
                </p>
                <p className="text-ink-muted text-xs">{user.email}</p>
              </div>
              <span
                aria-hidden="true"
                className="border-accent-border bg-accent-soft text-accent flex h-8 w-8 items-center justify-center rounded-full border text-xs font-semibold"
              >
                {getUserInitials(user.full_name)}
              </span>
            </div>
          )}

          <Button
            variant="secondary"
            size="sm"
            onClick={logout}
            aria-label="Cerrar sesión"
          >
            <LogOutIcon className="text-ink-muted h-4 w-4" />
            <span className="hidden sm:inline">Cerrar sesión</span>
          </Button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 gap-3 overflow-hidden px-2.5 pb-2.5 sm:px-4 sm:pb-4">
        <div
          className={`hidden min-h-0 shrink-0 transition-[width] duration-150 lg:block ${
            desktopSourcesCollapsed ? "w-14" : "w-76 xl:w-82"
          }`}
        >
          <SourcesSidebar
            isCollapsed={desktopSourcesCollapsed}
            onToggleCollapse={() => setDesktopSourcesCollapsed((prev) => !prev)}
          />
        </div>

        {mobileSourcesOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Biblioteca de fuentes PDF"
            className="bg-ink/40 fixed inset-0 z-40 flex p-2.5 lg:hidden"
            onClick={closeMobileSources}
          >
            <div
              className="h-full w-84 max-w-[90vw]"
              onClick={(event) => event.stopPropagation()}
            >
              <SourcesSidebar onCloseMobile={closeMobileSources} />
            </div>
          </div>
        )}

        <main className="min-h-0 min-w-0 flex-1 overflow-hidden">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export function AppLayout({ documentServiceOverride }: AppLayoutProps = {}) {
  return (
    <DocumentsProvider service={documentServiceOverride}>
      <AppShell />
    </DocumentsProvider>
  );
}
