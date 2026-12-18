import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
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
import type { ChatMessage, ChatSession } from "../types/chat.types";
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
  title: "Consulta de vacaciones",
  created_at: "2026-11-24T10:01:00Z",
  updated_at: "2026-11-24T10:01:00Z",
};

const SAMPLE_EXISTING_MESSAGES: ChatMessage[] = [
  {
    id: "msg-user-1",
    session_id: "session-1",
    role: "USER",
    content: "¿Cuántos días corresponden?",
    selected_document_ids: ["doc-1"],
    citations: [],
    created_at: "2026-11-24T10:01:05Z",
  },
  {
    id: "msg-assistant-0",
    session_id: "session-1",
    role: "ASSISTANT",
    content: "Corresponden **15 días hábiles** anuales.",
    selected_document_ids: null,
    citations: [],
    created_at: "2026-11-24T10:01:10Z",
  },
];

function renderWorkspace(overrides?: {
  documents?: DocumentItem[];
  sessions?: ChatSession[];
  initialMessages?: ChatMessage[];
  streamImpl?: ChatServicePort["streamMessage"];
}): { docService: DocumentServicePort; chatService: ChatServicePort } {
  tokenStorage.setToken("valid-test-token");

  const authService: AuthServicePort = {
    login: vi.fn<AuthServicePort["login"]>(),
    register: vi.fn<AuthServicePort["register"]>(),
    getProfile: vi.fn<AuthServicePort["getProfile"]>().mockResolvedValue({
      id: "user-1",
      email: "usuario@empresa.com",
      full_name: "Ana García",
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
        session: overrides?.sessions?.[0] ?? SAMPLE_SESSION,
        messages: overrides?.initialMessages ?? [],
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
                excerpt: "Todo empleado goza de **15 días hábiles** anuales.",
                similarity_score: 0.89,
              },
            ],
          });
          onEvent({
            type: "token",
            content:
              "## Licencia anual\n\n- Corresponden **15 días hábiles** [1].",
          });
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

describe("ChatWorkspacePage with AppLayout, DocumentsContext & Markdown Chat", () => {
  it("renders authenticated header and empty states without exposing tech stack jargon", async () => {
    renderWorkspace({ documents: [] });

    expect(await screen.findByText("Ana García")).toBeInTheDocument();
    expect(
      await screen.findByText("Sin documentos cargados")
    ).toBeInTheDocument();
    expect(
      screen.getByText("Subí un documento PDF para comenzar")
    ).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(
      /pgvector|postgresql|sse|rag/i
    );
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

  it("streams formatted Markdown, renders inline and footer citations, and opens/closes excerpt modal with Escape", async () => {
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
      await screen.findByRole("heading", { name: "Licencia anual" })
    ).toBeInTheDocument();
    expect(screen.getByText("15 días hábiles").tagName).toBe("STRONG");

    const inlineCitationButton = screen.getByRole("button", {
      name: /Ver cita 1: politica-vacaciones\.pdf, página 4/i,
    });
    await user.click(inlineCitationButton);

    const dialog = await screen.findByRole("dialog");
    expect(dialog).toBeInTheDocument();
    expect(
      within(dialog).getByText(/Todo empleado goza de/i)
    ).toBeInTheDocument();
    expect(within(dialog).getByText("89%")).toBeInTheDocument();

    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });

  it("creates and activates a new conversation when clicking Nueva conversación", async () => {
    const user = userEvent.setup();
    const { chatService } = renderWorkspace({
      documents: [SAMPLE_READY_DOC],
      sessions: [SAMPLE_SESSION],
      initialMessages: SAMPLE_EXISTING_MESSAGES,
    });

    expect(
      await screen.findByText("¿Cuántos días corresponden?")
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Iniciar nueva conversación" })
    );

    await waitFor(() => {
      expect(chatService.createSession).toHaveBeenCalledTimes(1);
    });
    expect(
      await screen.findByText("Consultá tu documentación")
    ).toBeInTheDocument();
    expect(
      await screen.findByText("Nueva conversación creada.")
    ).toBeInTheDocument();
  });

  it("requires confirmation before deleting a chat session", async () => {
    const user = userEvent.setup();
    const { chatService } = renderWorkspace({
      documents: [SAMPLE_READY_DOC],
      sessions: [SAMPLE_SESSION],
      initialMessages: SAMPLE_EXISTING_MESSAGES,
    });

    expect(
      await screen.findByText("¿Cuántos días corresponden?")
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Eliminar conversación actual" })
    );

    const confirmDialog = await screen.findByRole("alertdialog");
    expect(confirmDialog).toHaveTextContent("Eliminar conversación");
    expect(chatService.deleteSession).not.toHaveBeenCalled();

    await user.click(
      within(confirmDialog).getByRole("button", {
        name: "Eliminar conversación",
      })
    );

    await waitFor(() => {
      expect(chatService.deleteSession).toHaveBeenCalledWith("session-1");
    });
    expect(
      await screen.findByText("Conversación eliminada.")
    ).toBeInTheDocument();
  });

  it("supports cancelling an active stream via AbortController", async () => {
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

  it("filters sources by name, toggles collapsible panels, and requires confirmation to delete a document", async () => {
    const user = userEvent.setup();
    const secondDoc: DocumentItem = {
      ...SAMPLE_READY_DOC,
      id: "doc-2",
      filename: "manual-seguridad.pdf",
    };
    const { docService } = renderWorkspace({
      documents: [SAMPLE_READY_DOC, secondDoc],
      sessions: [SAMPLE_SESSION],
      initialMessages: SAMPLE_EXISTING_MESSAGES,
    });

    expect(
      await screen.findByText("politica-vacaciones.pdf")
    ).toBeInTheDocument();
    expect(screen.getByText("manual-seguridad.pdf")).toBeInTheDocument();

    const searchInput = screen.getByLabelText("Filtrar documentos por nombre");
    await user.type(searchInput, "seguridad");
    expect(
      screen.queryByText("politica-vacaciones.pdf")
    ).not.toBeInTheDocument();
    expect(screen.getByText("manual-seguridad.pdf")).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Eliminar manual-seguridad.pdf" })
    );
    const deleteDocDialog = await screen.findByRole("alertdialog");
    await user.click(
      within(deleteDocDialog).getByRole("button", {
        name: "Eliminar documento",
      })
    );
    await waitFor(() => {
      expect(docService.deleteDocument).toHaveBeenCalledWith("doc-2");
    });

    await user.click(
      screen.getByRole("button", { name: "Contraer panel de fuentes" })
    );
    expect(
      screen.getByRole("button", { name: "Expandir panel de fuentes" })
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Contraer panel de conversaciones" })
    );
    expect(
      screen.getByRole("button", { name: "Expandir panel de conversaciones" })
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
