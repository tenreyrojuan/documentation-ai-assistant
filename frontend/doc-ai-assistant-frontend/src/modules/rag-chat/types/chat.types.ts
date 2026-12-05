export type MessageRole = "USER" | "ASSISTANT";

export interface Citation {
  citation_index: number;
  document_id: string;
  filename: string;
  page_number: number;
  excerpt: string;
  similarity_score: number;
}

export interface CreateChatSessionRequest {
  title?: string | null;
}

export interface ChatSession {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface ChatSessionListResponse {
  items: ChatSession[];
}

export interface ChatMessage {
  id: string;
  session_id: string;
  role: MessageRole;
  content: string;
  selected_document_ids: string[] | null;
  citations: Citation[];
  created_at: string;
}

export interface ChatSessionDetailResponse {
  session: ChatSession;
  messages: ChatMessage[];
}

export interface SendChatMessageRequest {
  question: string;
  document_ids?: string[] | null;
}

export type ChatStreamEvent =
  | { type: "citations"; citations: Citation[] }
  | { type: "token"; content: string }
  | { type: "done"; message_id: string; session_title: string }
  | { type: "error"; code: string; detail: string };
