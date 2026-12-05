import { createContext } from "react";
import type { DocumentItem } from "../types/document.types";

export interface DocumentsContextValue {
  documents: DocumentItem[];
  readyDocuments: DocumentItem[];
  selectedDocumentIds: string[];
  isLoading: boolean;
  isUploading: boolean;
  uploadProgress: number | null;
  error: string | null;
  uploadError: string | null;
  reloadDocuments: () => Promise<void>;
  uploadPdf: (file: File) => Promise<void>;
  removeDocument: (documentId: string) => Promise<void>;
  toggleDocumentSelection: (documentId: string) => void;
  selectAllReady: () => void;
  clearSelection: () => void;
  dismissErrors: () => void;
}

export const DocumentsContext = createContext<DocumentsContextValue | null>(
  null
);
