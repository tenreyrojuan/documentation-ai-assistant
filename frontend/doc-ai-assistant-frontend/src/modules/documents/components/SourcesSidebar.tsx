import { useMemo, useState } from "react";
import { Button } from "../../../shared/components/Button";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog";
import { EmptyStateCard } from "../../../shared/components/EmptyStateCard";
import { ErrorBanner } from "../../../shared/components/ErrorBanner";
import {
  CloseIcon,
  DocumentIcon,
  PanelLeftIcon,
  SearchIcon,
} from "../../../shared/components/Icons";
import { SkeletonBlock } from "../../../shared/components/SkeletonBlock";
import { useDocumentsContext } from "../hooks/useDocumentsContext";
import type { DocumentItem } from "../types/document.types";
import { DocumentRowItem } from "./DocumentRowItem";
import { PdfUploadDropzone } from "./PdfUploadDropzone";

export interface SourcesSidebarProps {
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  onCloseMobile?: () => void;
}

export function SourcesSidebar({
  isCollapsed = false,
  onToggleCollapse,
  onCloseMobile,
}: SourcesSidebarProps = {}) {
  const {
    documents,
    readyDocuments,
    selectedDocumentIds,
    isLoading,
    isUploading,
    uploadProgress,
    error,
    uploadError,
    uploadPdf,
    removeDocument,
    toggleDocumentSelection,
    selectAllReady,
    clearSelection,
    reloadDocuments,
    dismissErrors,
  } = useDocumentsContext();

  const [filterQuery, setFilterQuery] = useState("");
  const [pendingDeleteDoc, setPendingDeleteDoc] = useState<DocumentItem | null>(
    null
  );
  const [isDeleting, setIsDeleting] = useState(false);

  const readyCount = readyDocuments.length;
  const allReadySelected =
    readyCount > 0 && selectedDocumentIds.length === readyCount;
  const pendingCount = useMemo(
    () =>
      documents.filter(
        (doc) => doc.status === "PENDING" || doc.status === "PROCESSING"
      ).length,
    [documents]
  );

  const filteredDocuments = useMemo(() => {
    const normalized = filterQuery.toLowerCase();
    if (!normalized) {
      return documents;
    }
    return documents.filter((doc) =>
      doc.filename.toLowerCase().includes(normalized)
    );
  }, [documents, filterQuery]);

  const handleConfirmDelete = async () => {
    if (!pendingDeleteDoc) {
      return;
    }
    setIsDeleting(true);
    try {
      await removeDocument(pendingDeleteDoc.id);
      setPendingDeleteDoc(null);
    } finally {
      setIsDeleting(false);
    }
  };

  if (isCollapsed && onToggleCollapse) {
    return (
      <aside
        aria-label="Panel de fuentes contraído"
        className="border-border bg-surface flex h-full flex-col items-center gap-3 rounded-2xl border py-3"
      >
        <Button
          variant="ghost"
          size="icon"
          onClick={onToggleCollapse}
          aria-expanded={false}
          aria-label="Expandir panel de fuentes"
          title="Expandir fuentes"
        >
          <PanelLeftIcon className="h-4 w-4" />
        </Button>

        <div className="text-ink-muted flex flex-col items-center gap-1 pt-2">
          <DocumentIcon className="text-accent h-4 w-4" />
          <span
            className="text-ink text-xs font-semibold"
            title={`${selectedDocumentIds.length} fuentes activas de ${readyCount} disponibles`}
          >
            {selectedDocumentIds.length}
          </span>
        </div>
      </aside>
    );
  }

  return (
    <aside
      aria-label="Biblioteca de fuentes PDF"
      className="border-border bg-surface flex h-full flex-col overflow-hidden rounded-2xl border"
    >
      <div className="border-border flex items-center justify-between border-b px-4 py-3">
        <div className="flex items-center gap-2">
          <h2 className="text-ink text-sm font-semibold">Fuentes</h2>
          {readyCount > 0 && (
            <span className="bg-accent-soft text-accent rounded-md px-2 py-0.5 text-xs font-semibold">
              {selectedDocumentIds.length}/{readyCount}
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
              aria-label="Contraer panel de fuentes"
              title="Contraer fuentes"
            >
              <PanelLeftIcon className="h-4 w-4" />
            </Button>
          )}
          {onCloseMobile && (
            <Button
              variant="ghost"
              size="icon"
              onClick={onCloseMobile}
              aria-label="Cerrar panel de fuentes"
            >
              <CloseIcon className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>

      <div className="border-border space-y-3 border-b p-4">
        <PdfUploadDropzone
          isUploading={isUploading}
          uploadProgress={uploadProgress}
          onSelectFile={uploadPdf}
        />

        {uploadError && (
          <ErrorBanner message={uploadError} onDismiss={dismissErrors} />
        )}

        {documents.length > 0 && (
          <div className="relative">
            <label htmlFor="filter-sources-input" className="sr-only">
              Filtrar documentos por nombre
            </label>
            <SearchIcon className="text-ink-muted pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2" />
            <input
              id="filter-sources-input"
              type="search"
              value={filterQuery}
              onChange={(event) => setFilterQuery(event.target.value)}
              placeholder="Buscar en tus fuentes..."
              className="border-border bg-surface-subtle text-ink placeholder:text-ink-muted focus:border-accent focus:bg-surface focus:ring-accent/20 min-h-10 w-full rounded-xl border py-2 pr-3 pl-9 text-sm focus:ring-2 focus:outline-none"
            />
          </div>
        )}
      </div>

      {readyCount > 0 && (
        <div className="border-border flex items-center justify-between border-b px-4 py-2.5 text-xs">
          <label
            htmlFor="select-all-sources"
            className="text-ink-secondary font-medium"
          >
            Seleccionar todas las fuentes
          </label>
          <input
            id="select-all-sources"
            type="checkbox"
            checked={allReadySelected}
            onChange={allReadySelected ? clearSelection : selectAllReady}
            aria-label={
              allReadySelected
                ? "Deseleccionar todas las fuentes"
                : "Seleccionar todas las fuentes"
            }
            className="border-border-strong accent-accent h-4 w-4 rounded"
          />
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-3.5">
        {error && (
          <div className="mb-3">
            <ErrorBanner
              message={error}
              onRetry={() => {
                void reloadDocuments();
              }}
              onDismiss={dismissErrors}
            />
          </div>
        )}

        {pendingCount > 0 && (
          <div className="mb-3">
            <ErrorBanner
              tone="warning"
              message={
                pendingCount === 1
                  ? "Hay 1 documento en preparación. Se habilitará automáticamente al finalizar."
                  : `Hay ${pendingCount} documentos en preparación. Se habilitarán automáticamente al finalizar.`
              }
            />
          </div>
        )}

        {isLoading ? (
          <div className="space-y-2.5" aria-label="Cargando documentos">
            <SkeletonBlock className="h-16 w-full" />
            <SkeletonBlock className="h-16 w-full" />
            <SkeletonBlock className="h-16 w-full" />
          </div>
        ) : documents.length === 0 ? (
          <EmptyStateCard
            title="Sin documentos cargados"
            description="Subí uno o más archivos PDF (hasta 4.5 MB) para consultarlos y verificar cada respuesta con sus citas."
          />
        ) : filteredDocuments.length === 0 ? (
          <div className="border-border bg-surface-subtle rounded-xl border border-dashed p-5 text-center">
            <p className="text-ink text-sm font-medium">
              Sin coincidencias para &ldquo;{filterQuery}&rdquo;
            </p>
            <Button
              variant="ghost"
              size="sm"
              className="mt-2"
              onClick={() => setFilterQuery("")}
            >
              Limpiar búsqueda
            </Button>
          </div>
        ) : (
          <ul className="space-y-2">
            {filteredDocuments.map((doc) => (
              <DocumentRowItem
                key={doc.id}
                document={doc}
                isSelected={selectedDocumentIds.includes(doc.id)}
                onToggleSelect={toggleDocumentSelection}
                onRequestDelete={setPendingDeleteDoc}
              />
            ))}
          </ul>
        )}
      </div>

      <ConfirmDialog
        isOpen={pendingDeleteDoc !== null}
        title="Eliminar documento"
        description={
          pendingDeleteDoc
            ? `Se eliminará "${pendingDeleteDoc.filename}" de tu biblioteca y dejará de estar disponible para nuevas consultas.`
            : ""
        }
        confirmLabel="Eliminar documento"
        isConfirming={isDeleting}
        onConfirm={() => {
          void handleConfirmDelete();
        }}
        onCancel={() => {
          if (!isDeleting) {
            setPendingDeleteDoc(null);
          }
        }}
      />
    </aside>
  );
}
