import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AppRequestError } from "../../../shared/api/errors";
import { useToast } from "../../../shared/hooks/useToast";
import {
  documentService,
  type DocumentServicePort,
} from "../services/documentService";
import type { DocumentItem } from "../types/document.types";
import {
  DocumentsContext,
  type DocumentsContextValue,
} from "./documentsContextDef";

const MAX_PDF_BYTES = 20 * 1024 * 1024;
const POLL_INTERVAL_MS = 2000;

function toUserErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof AppRequestError) {
    return error.detail;
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

export interface DocumentsProviderProps {
  children: ReactNode;
  service?: DocumentServicePort;
}

export function DocumentsProvider({
  children,
  service = documentService,
}: DocumentsProviderProps) {
  const { notify } = useToast();
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [selectedDocumentIds, setSelectedDocumentIds] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const knownReadyIdsRef = useRef<Set<string>>(new Set());

  const syncSelectionWithDocuments = useCallback((items: DocumentItem[]) => {
    const currentReadyIds = items
      .filter((doc) => doc.status === "READY")
      .map((doc) => doc.id);
    const currentReadySet = new Set(currentReadyIds);

    const newlyReadyIds = currentReadyIds.filter(
      (id) => !knownReadyIdsRef.current.has(id)
    );
    knownReadyIdsRef.current = currentReadySet;

    setSelectedDocumentIds((prev) => {
      const stillValid = prev.filter((id) => currentReadySet.has(id));
      if (newlyReadyIds.length === 0 && stillValid.length === prev.length) {
        return prev;
      }
      return Array.from(new Set([...stillValid, ...newlyReadyIds]));
    });
  }, []);

  const reloadDocuments = useCallback(async () => {
    try {
      const items = await service.listDocuments();
      setDocuments(items);
      syncSelectionWithDocuments(items);
      setError(null);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      setError(
        toUserErrorMessage(err, "No se pudieron cargar los documentos.")
      );
    } finally {
      setIsLoading(false);
    }
  }, [service, syncSelectionWithDocuments]);

  useEffect(() => {
    const controller = new AbortController();
    service
      .listDocuments(controller.signal)
      .then((items) => {
        setDocuments(items);
        syncSelectionWithDocuments(items);
        setError(null);
        setIsLoading(false);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setError(
          toUserErrorMessage(err, "No se pudieron cargar los documentos.")
        );
        setIsLoading(false);
      });

    return () => {
      controller.abort();
    };
  }, [service, syncSelectionWithDocuments]);

  const hasPendingIngestion = useMemo(
    () =>
      documents.some(
        (doc) => doc.status === "PENDING" || doc.status === "PROCESSING"
      ),
    [documents]
  );

  useEffect(() => {
    if (!hasPendingIngestion) {
      return undefined;
    }

    const controller = new AbortController();
    const intervalId = window.setInterval(() => {
      void service
        .listDocuments(controller.signal)
        .then((items) => {
          setDocuments(items);
          syncSelectionWithDocuments(items);
          setError(null);
        })
        .catch((err: unknown) => {
          if (err instanceof DOMException && err.name === "AbortError") {
            return;
          }
          setError(
            toUserErrorMessage(
              err,
              "No se pudo actualizar el estado de procesamiento de los documentos."
            )
          );
        });
    }, POLL_INTERVAL_MS);

    return () => {
      controller.abort();
      window.clearInterval(intervalId);
    };
  }, [hasPendingIngestion, service, syncSelectionWithDocuments]);

  const uploadPdf = useCallback(
    async (file: File) => {
      setUploadError(null);

      const lowerName = file.name.toLowerCase();
      if (!lowerName.endsWith(".pdf") || file.type !== "application/pdf") {
        setUploadError("Solo se permiten archivos PDF válidos (.pdf).");
        return;
      }
      if (file.size > MAX_PDF_BYTES) {
        setUploadError("El archivo supera el límite máximo de 20 MB.");
        return;
      }
      if (file.size === 0) {
        setUploadError("El archivo PDF seleccionado está vacío.");
        return;
      }

      setIsUploading(true);
      setUploadProgress(0);
      try {
        const created = await service.uploadDocument(file, {
          onProgress: (percent) => setUploadProgress(percent),
        });
        setDocuments((prev) => [created, ...prev]);
        notify("info", `'${created.filename}' en cola de procesamiento.`);
      } catch (err) {
        setUploadError(
          toUserErrorMessage(err, "Error al subir el documento PDF.")
        );
      } finally {
        setIsUploading(false);
        setUploadProgress(null);
      }
    },
    [notify, service]
  );

  const removeDocument = useCallback(
    async (documentId: string) => {
      try {
        await service.deleteDocument(documentId);
        knownReadyIdsRef.current.delete(documentId);
        setDocuments((prev) => prev.filter((doc) => doc.id !== documentId));
        setSelectedDocumentIds((prev) =>
          prev.filter((id) => id !== documentId)
        );
        notify("success", "Documento y vectores eliminados.");
      } catch (err) {
        setError(toUserErrorMessage(err, "No se pudo eliminar el documento."));
      }
    },
    [notify, service]
  );

  const toggleDocumentSelection = useCallback((documentId: string) => {
    setSelectedDocumentIds((prev) =>
      prev.includes(documentId)
        ? prev.filter((id) => id !== documentId)
        : [...prev, documentId]
    );
  }, []);

  const readyDocuments = useMemo(
    () => documents.filter((doc) => doc.status === "READY"),
    [documents]
  );

  const selectAllReady = useCallback(() => {
    setSelectedDocumentIds(readyDocuments.map((doc) => doc.id));
  }, [readyDocuments]);

  const clearSelection = useCallback(() => {
    setSelectedDocumentIds([]);
  }, []);

  const dismissErrors = useCallback(() => {
    setError(null);
    setUploadError(null);
  }, []);

  const value = useMemo<DocumentsContextValue>(
    () => ({
      documents,
      readyDocuments,
      selectedDocumentIds,
      isLoading,
      isUploading,
      uploadProgress,
      error,
      uploadError,
      reloadDocuments,
      uploadPdf,
      removeDocument,
      toggleDocumentSelection,
      selectAllReady,
      clearSelection,
      dismissErrors,
    }),
    [
      clearSelection,
      dismissErrors,
      documents,
      error,
      isLoading,
      isUploading,
      readyDocuments,
      reloadDocuments,
      removeDocument,
      selectAllReady,
      selectedDocumentIds,
      toggleDocumentSelection,
      uploadError,
      uploadPdf,
      uploadProgress,
    ]
  );

  return (
    <DocumentsContext.Provider value={value}>
      {children}
    </DocumentsContext.Provider>
  );
}
