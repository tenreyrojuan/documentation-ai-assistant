import { axiosClient } from "../../../shared/api/axiosClient";
import type {
  DocumentItem,
  DocumentListResponse,
} from "../types/document.types";

export interface UploadDocumentOptions {
  signal?: AbortSignal;
  onProgress?: (percent: number) => void;
}

export interface DocumentServicePort {
  listDocuments(signal?: AbortSignal): Promise<DocumentItem[]>;
  uploadDocument(
    file: File,
    options?: UploadDocumentOptions
  ): Promise<DocumentItem>;
  deleteDocument(documentId: string): Promise<void>;
}

export const documentService: DocumentServicePort = {
  async listDocuments(signal?: AbortSignal): Promise<DocumentItem[]> {
    const response = await axiosClient.get<DocumentListResponse>(
      "/api/v1/documents",
      { signal }
    );
    return response.data.items;
  },

  async uploadDocument(
    file: File,
    options?: UploadDocumentOptions
  ): Promise<DocumentItem> {
    const formData = new FormData();
    formData.append("file", file);

    const response = await axiosClient.post<DocumentItem>(
      "/api/v1/documents",
      formData,
      {
        signal: options?.signal,
        timeout: 180_000,
        headers: { "Content-Type": "multipart/form-data" },
        onUploadProgress: (progressEvent) => {
          if (progressEvent.total && options?.onProgress) {
            const percent = Math.round(
              (progressEvent.loaded * 100) / progressEvent.total
            );
            options.onProgress(percent);
          }
        },
      }
    );
    return response.data;
  },

  async deleteDocument(documentId: string): Promise<void> {
    await axiosClient.delete(`/api/v1/documents/${documentId}`);
  },
};
