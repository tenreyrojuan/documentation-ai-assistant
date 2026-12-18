import { describe, expect, it } from "vitest";
import { AppRequestError } from "../api/errors";
import {
  sanitizeDocumentFailureMessage,
  toFriendlyErrorMessage,
} from "./errorMessages";

describe("errorMessages sanitization", () => {
  it("maps known domain codes to friendly Spanish copy without technical leaks", () => {
    const err = new AppRequestError(
      502,
      "AI_PROVIDER_ERROR",
      "Gemini OpenAI upstream timeout via FastAPI"
    );
    const result = toFriendlyErrorMessage(err, "Fallback");
    expect(result).toBe(
      "No se pudo generar una respuesta en este momento. Intentá nuevamente en unos segundos."
    );
    expect(result).not.toMatch(/gemini|openai|fastapi|502/i);
  });

  it("falls back when an unknown error leaks infrastructure terminology", () => {
    const err = new Error("pgvector SQLAlchemy connection refused on postgres");
    const result = toFriendlyErrorMessage(
      err,
      "Ocurrió un error al procesar tu solicitud."
    );
    expect(result).toBe("Ocurrió un error al procesar tu solicitud.");
  });

  it("sanitizes failed document ingestion messages", () => {
    expect(
      sanitizeDocumentFailureMessage("Empty text extracted from PDF")
    ).toContain("texto legible");
    expect(
      sanitizeDocumentFailureMessage("pgvector embedding timeout error")
    ).not.toMatch(/pgvector|embedding/i);
  });
});
