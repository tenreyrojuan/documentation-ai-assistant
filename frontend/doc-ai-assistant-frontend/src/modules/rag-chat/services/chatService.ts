import { axiosClient } from "../../../shared/api/axiosClient";
import { AppRequestError } from "../../../shared/api/errors";
import type {
  ChatSession,
  ChatSessionDetailResponse,
  ChatSessionListResponse,
  ChatStreamEvent,
  CreateChatSessionRequest,
  SendChatMessageRequest,
} from "../types/chat.types";
import { parseChatStreamEvent } from "./streamParser";

export interface StreamMessageHandlers {
  onEvent: (event: ChatStreamEvent) => void;
  signal?: AbortSignal;
}

export interface ChatServicePort {
  listSessions(signal?: AbortSignal): Promise<ChatSession[]>;
  createSession(payload?: CreateChatSessionRequest): Promise<ChatSession>;
  getSessionDetail(
    sessionId: string,
    signal?: AbortSignal
  ): Promise<ChatSessionDetailResponse>;
  deleteSession(sessionId: string): Promise<void>;
  streamMessage(
    sessionId: string,
    payload: SendChatMessageRequest,
    handlers: StreamMessageHandlers
  ): Promise<void>;
}

function isReadableByteStream(
  value: unknown
): value is ReadableStream<Uint8Array> {
  return (
    typeof value === "object" &&
    value !== null &&
    "getReader" in value &&
    typeof (value as ReadableStream<Uint8Array>).getReader === "function"
  );
}

export const chatService: ChatServicePort = {
  async listSessions(signal?: AbortSignal): Promise<ChatSession[]> {
    const response = await axiosClient.get<ChatSessionListResponse>(
      "/api/v1/chat/sessions",
      { signal }
    );
    return response.data.items;
  },

  async createSession(
    payload?: CreateChatSessionRequest
  ): Promise<ChatSession> {
    const response = await axiosClient.post<ChatSession>(
      "/api/v1/chat/sessions",
      payload ?? {}
    );
    return response.data;
  },

  async getSessionDetail(
    sessionId: string,
    signal?: AbortSignal
  ): Promise<ChatSessionDetailResponse> {
    const response = await axiosClient.get<ChatSessionDetailResponse>(
      `/api/v1/chat/sessions/${sessionId}`,
      { signal }
    );
    return response.data;
  },

  async deleteSession(sessionId: string): Promise<void> {
    await axiosClient.delete(`/api/v1/chat/sessions/${sessionId}`);
  },

  async streamMessage(
    sessionId: string,
    payload: SendChatMessageRequest,
    { onEvent, signal }: StreamMessageHandlers
  ): Promise<void> {
    const response = await axiosClient.post<unknown>(
      `/api/v1/chat/sessions/${sessionId}/messages/stream`,
      payload,
      {
        adapter: "fetch",
        responseType: "stream",
        timeout: 0,
        signal,
      }
    );

    if (!isReadableByteStream(response.data)) {
      throw new AppRequestError(
        500,
        "STREAM_UNAVAILABLE",
        "No pudimos recibir la respuesta en tiempo real. Intentá nuevamente."
      );
    }

    const reader = response.data.getReader();
    const decoder = new TextDecoder("utf-8");
    let buffer = "";

    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) {
          break;
        }
        buffer += decoder.decode(value, { stream: true });

        let boundaryIndex = buffer.indexOf("\n\n");
        while (boundaryIndex !== -1) {
          const rawBlock = buffer.slice(0, boundaryIndex);
          buffer = buffer.slice(boundaryIndex + 2);

          for (const line of rawBlock.split("\n")) {
            if (line.startsWith("data: ")) {
              const event = parseChatStreamEvent(line.slice(6));
              onEvent(event);
            }
          }
          boundaryIndex = buffer.indexOf("\n\n");
        }
      }
    } finally {
      reader.releaseLock();
    }
  },
};
