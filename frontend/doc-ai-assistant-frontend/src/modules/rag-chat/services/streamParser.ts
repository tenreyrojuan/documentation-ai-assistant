import type { ChatStreamEvent, Citation } from "../types/chat.types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isCitation(value: unknown): value is Citation {
  return (
    isRecord(value) &&
    typeof value.citation_index === "number" &&
    typeof value.document_id === "string" &&
    typeof value.filename === "string" &&
    typeof value.page_number === "number" &&
    typeof value.excerpt === "string" &&
    typeof value.similarity_score === "number"
  );
}

export function parseChatStreamEvent(rawJson: string): ChatStreamEvent {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error("Received malformed JSON frame in SSE stream.");
  }

  if (!isRecord(parsed) || typeof parsed.type !== "string") {
    throw new Error("SSE frame is missing a valid discriminator 'type'.");
  }

  switch (parsed.type) {
    case "citations": {
      if (
        !Array.isArray(parsed.citations) ||
        !parsed.citations.every(isCitation)
      ) {
        throw new Error("Invalid 'citations' payload in SSE stream.");
      }
      return { type: "citations", citations: parsed.citations };
    }
    case "token": {
      if (typeof parsed.content !== "string") {
        throw new Error("Invalid 'token' payload in SSE stream.");
      }
      return { type: "token", content: parsed.content };
    }
    case "done": {
      if (
        typeof parsed.message_id !== "string" ||
        typeof parsed.session_title !== "string"
      ) {
        throw new Error("Invalid 'done' payload in SSE stream.");
      }
      return {
        type: "done",
        message_id: parsed.message_id,
        session_title: parsed.session_title,
      };
    }
    case "error": {
      if (
        typeof parsed.code !== "string" ||
        typeof parsed.detail !== "string"
      ) {
        throw new Error("Invalid 'error' payload in SSE stream.");
      }
      return { type: "error", code: parsed.code, detail: parsed.detail };
    }
    default:
      throw new Error(`Unsupported SSE event type: ${parsed.type}`);
  }
}
