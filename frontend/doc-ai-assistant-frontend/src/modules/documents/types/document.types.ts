export type DocumentStatus = "PENDING" | "PROCESSING" | "READY" | "FAILED";

export interface DocumentItem {
  id: string;
  filename: string;
  file_size_bytes: number;
  page_count: number | null;
  status: DocumentStatus;
  error_message: string | null;
  created_at: string;
  updated_at: string;
}

export interface DocumentListResponse {
  items: DocumentItem[];
}

export interface DocumentPageItem {
  page_number: number;
  markdown_content: string;
  char_count: number;
}

export interface DocumentMarkdownResponse {
  document_id: string;
  filename: string;
  page_count: number | null;
  pages: DocumentPageItem[];
  full_markdown: string;
}
