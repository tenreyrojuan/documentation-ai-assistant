import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppLayout } from "../../../app/layouts/AppLayout";
import { AppProviders } from "../../../app/providers/AppProviders";
import { tokenStorage } from "../../../shared/api/tokenStorage";
import type { AuthServicePort } from "../../auth/services/authService";
import type { DocumentServicePort } from "../../documents/services/documentService";
import type { DocumentItem } from "../../documents/types/document.types";
import type { ChatServicePort } from "../services/chatService";
import { parseChatStreamEvent } from "../services/streamParser";
import type { ChatSession } from "../types/chat.types";
import { ChatWorkspacePage } from "./ChatWorkspacePage";

afterEach(() => {
  cleanup();
  tokenStorage.clearToken();
});

const SAMPLE_READY_DOC: DocumentItem = {
  id: "doc-1",
  filename: "politica-vacaciones.pdf",
  file_size_bytes: 150_000,
  page_count: 8,
  status: "READY",
  error_message: null,
  created_at: "2026-11-24T10:00:00Z",
  updated_at: "2026-11-24T10:00:05Z",
};

const SAMPLE_SESSION: ChatSession = {
  id: "session-1",
  title: "Nueva conversación",
  created_at: "2026-11-24T10:01:00Z",
  updated_at: "2026-11-24T10:01:00Z",
};

function renderWorkspace(overrides?: {
  documents?: DocumentItem[];
  sessions?: ChatSession[];
  streamImpl?: ChatServicePort["streamMessage"];
}): { docService: DocumentServicePort; chatService: ChatServicePort } {
  tokenStorage.setToken("valid-test-token");

  const authService: AuthServicePort = {
    login: vi.fn<AuthServicePort["login"]>(),
    register: vi.fn<AuthServicePort["register"]>(),
    getProfile: vi.fn<AuthServicePort["getProfile"]>().mockResolvedValue({
      id: "user-1",
      email: "ada@empresa.com",
      full_name: "Ada Lovelace",
      created_at: "2026-11-24T09:00:00Z",
    }),
  };

  const docService: DocumentServicePort = {
    listDocuments: vi
      .fn<DocumentServicePort["listDocuments"]>()
      .mockResolvedValue(overrides?.documents ?? []),
    uploadDocument: vi
      .fn<DocumentServicePort["uploadDocument"]>()
      .mockResolvedValue({
        ...SAMPLE_READY_DOC,
        status: "PENDING",
      }),
    deleteDocument: vi
      .fn<DocumentServicePort["deleteDocument"]>()
      .mockResolvedValue(),
  };

  const chatService: ChatServicePort = {
    listSessions: vi
      .fn<ChatServicePort["listSessions"]>()
      .mockResolvedValue(overrides?.sessions ?? []),
    createSession: vi
      .fn<ChatServicePort["createSession"]>()
      .mockResolvedValue(SAMPLE_SESSION),
    getSessionDetail: vi
      .fn<ChatServicePort["getSessionDetail"]>()
      .mockResolvedValue({
        session: SAMPLE_SESSION,
        messages: [],
      }),
    deleteSession: vi
      .fn<ChatServicePort["deleteSession"]>()
      .mockResolvedValue(),
    streamMessage:
      overrides?.streamImpl ??
      vi
        .fn<ChatServicePort["streamMessage"]>()
        .mockImplementation(async (_sessionId, _payload, { onEvent }) => {
          onEvent({
            type: "citations",
            citations: [
              {
                citation_index: 1,
                document_id: "doc-1",
                filename: "politica-vacaciones.pdf",
                page_number: 4,
                excerpt: "Todo empleado goza de 15 días hábiles anuales.",
                similarity_score: 0.89,
              },
            ],
          });
          onEvent({ type: "token", content: "Corresponden " });
          onEvent({ type: "token", content: "15 días hábiles [1]." });
          onEvent({
            type: "done",
            message_id: "msg-assistant-1",
            session_title: "Consulta de vacaciones",
          });
        }),
  };

  render(
    <AppProviders authServiceOverride={authService}>
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route element={<AppLayout documentServiceOverride={docService} />}>
            <Route
              path="/"
              element={<ChatWorkspacePage chatServiceOverride={chatService} />}
            />
          </Route>
        </Routes>
      </MemoryRouter>
    </AppProviders>
  );

  return { docService, chatService };
}

describe("ChatWorkspacePage with AppLayout, DocumentsContext & RAG Chat", () => {
  it("renders authenticated header and empty states when no PDF documents are uploaded", async () => {
    renderWorkspace({ documents: [] });

    expect(await screen.findByText("Ada Lovelace")).toBeInTheDocument();
    expect(
      await screen.findByText("Sin documentos cargados")
    ).toBeInTheDocument();
    expect(
      screen.getByText("Subí un documento PDF para comenzar")
    ).toBeInTheDocument();
  });

  it("validates non-PDF uploads on the client before calling Axios", async () => {
    const user = userEvent.setup({ applyAccept: false });
    const { docService } = renderWorkspace({ documents: [] });

    await screen.findByText("Sin documentos cargados");

    const fileInput = screen.getByLabelText("Subir documento PDF");
    const invalidFile = new File(["plain text"], "notes.txt", {
      type: "text/plain",
    });

    await user.upload(fileInput, invalidFile);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Solo se permiten archivos PDF válidos"
    );
    expect(docService.uploadDocument).not.toHaveBeenCalled();
  });

  it("streams assistant response, renders clickable citation, and opens excerpt modal", async () => {
    const user = userEvent.setup();
    renderWorkspace({ documents: [SAMPLE_READY_DOC] });

    expect(
      await screen.findByText("politica-vacaciones.pdf")
    ).toBeInTheDocument();

    const textarea = screen.getByLabelText(
      "Escribí tu pregunta sobre los documentos seleccionados"
    );
    await user.type(textarea, "¿Cuántos días de vacaciones corresponden?");
    await user.click(screen.getByRole("button", { name: "Enviar" }));

    expect(
      await screen.findByText("Corresponden 15 días hábiles [1].")
    ).toBeInTheDocument();

    const citationButton = screen.getByRole("button", {
      name: /\[1\].*politica-vacaciones\.pdf.*pág\. 4/i,
    });
    await user.click(citationButton);

    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(
      screen.getByText("Todo empleado goza de 15 días hábiles anuales.")
    ).toBeInTheDocument();
  });

  it("supports cancelling an active SSE stream via AbortController", async () => {
    const user = userEvent.setup();
    let capturedSignal: AbortSignal | undefined;

    renderWorkspace({
      documents: [SAMPLE_READY_DOC],
      streamImpl: (_sessionId, _payload, { onEvent, signal }) =>
        new Promise<void>((_resolve, reject) => {
          capturedSignal = signal;
          onEvent({ type: "token", content: "Respuesta parcial..." });
          signal?.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"));
          });
        }),
    });

    await screen.findByText("politica-vacaciones.pdf");

    const textarea = screen.getByLabelText(
      "Escribí tu pregunta sobre los documentos seleccionados"
    );
    await user.type(textarea, "Explicame todo el manual");
    await user.click(screen.getByRole("button", { name: "Enviar" }));

    const stopButton = await screen.findByRole("button", { name: "Detener" });
    await user.click(stopButton);

    await waitFor(() => {
      expect(capturedSignal?.aborted).toBe(true);
    });
    expect(
      await screen.findByText(/\[Generación cancelada\]/)
    ).toBeInTheDocument();
  });

  it("validates SSE frames strictly through streamParser", () => {
    const parsed = parseChatStreamEvent(
      JSON.stringify({ type: "token", content: "Hola" })
    );
    expect(parsed).toEqual({ type: "token", content: "Hola" });

    expect(() =>
      parseChatStreamEvent(JSON.stringify({ type: "unknown_event" }))
    ).toThrow("Unsupported SSE event type");
  });
});
