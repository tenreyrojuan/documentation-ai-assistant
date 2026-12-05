import { Button } from "../../../shared/components/Button";
import { EmptyStateCard } from "../../../shared/components/EmptyStateCard";
import { ErrorBanner } from "../../../shared/components/ErrorBanner";
import { SkeletonBlock } from "../../../shared/components/SkeletonBlock";
import { useDocumentsContext } from "../hooks/useDocumentsContext";
import { DocumentRowItem } from "./DocumentRowItem";
import { PdfUploadDropzone } from "./PdfUploadDropzone";

export function SourcesSidebar() {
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

  const readyCount = readyDocuments.length;
  const allReadySelected =
    readyCount > 0 && selectedDocumentIds.length === readyCount;

  return (
    <aside
      aria-label="Biblioteca de fuentes PDF"
      className="flex h-full flex-col border-r border-slate-200 bg-slate-50"
    >
      <div className="border-b border-slate-200 bg-white px-4 py-3.5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold tracking-tight text-slate-900">
              Biblioteca de fuentes
            </h2>
            <p className="text-xs text-slate-500">Documentos PDF indexados</p>
          </div>
          <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">
            {selectedDocumentIds.length}/{readyCount} activas
          </span>
        </div>

        <div className="mt-3">
          <PdfUploadDropzone
            isUploading={isUploading}
            uploadProgress={uploadProgress}
            onSelectFile={uploadPdf}
          />
        </div>

        {uploadError && (
          <div className="mt-2.5">
            <ErrorBanner message={uploadError} onDismiss={dismissErrors} />
          </div>
        )}
      </div>

      {readyCount > 0 && (
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2 text-xs text-slate-600">
          <span>Filtro de consulta</span>
          <Button
            variant="ghost"
            size="sm"
            onClick={allReadySelected ? clearSelection : selectAllReady}
          >
            {allReadySelected ? "Deseleccionar todas" : "Seleccionar todas"}
          </Button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-4">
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

        {isLoading ? (
          <div className="space-y-2.5" aria-label="Cargando documentos">
            <SkeletonBlock className="h-20 w-full" />
            <SkeletonBlock className="h-20 w-full" />
            <SkeletonBlock className="h-20 w-full" />
          </div>
        ) : documents.length === 0 ? (
          <EmptyStateCard
            title="Sin documentos cargados"
            description="Subí uno o más archivos PDF corporativos (hasta 20 MB) para indexarlos y consultar con citas verificables."
          />
        ) : (
          <ul className="space-y-2.5">
            {documents.map((doc) => (
              <DocumentRowItem
                key={doc.id}
                document={doc}
                isSelected={selectedDocumentIds.includes(doc.id)}
                onToggleSelect={toggleDocumentSelection}
                onDelete={(id) => {
                  void removeDocument(id);
                }}
              />
            ))}
          </ul>
        )}
      </div>
    </aside>
  );
}
