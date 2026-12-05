# Project Status & Engineering Log

Living status document for **Internal Documentation RAG Assistant** (`documentation-ai-assistant`).
Maintains the current architecture snapshot, completed milestones, known technical debt, and a chronological log of refactoring work.

---

## 1. Architecture Snapshot

- **Monorepo Layout:**
  - `backend/`: Python 3.12+, FastAPI, SQLAlchemy 2.x async (`asyncpg`), PostgreSQL + `pgvector`, Alembic, Clean Architecture (`presentation -> application -> domain <- infrastructure`).
  - `frontend/doc-ai-assistant-frontend/`: React 19, TypeScript (`strict: true`), Vite 8, Tailwind CSS v4, React Router v7, Axios (with fetch adapter for SSE), Screaming Architecture (`src/app`, `src/modules`, `src/shared`).
  - `docker-compose.yml`: Local orchestration for `db` (`pgvector/pgvector:pg16` on port `5439`), `backend` (`8000`), and `frontend` (`5173`).

---

## 2. Implemented Capabilities

### Backend (`backend/`)
- **Health (`GET /api/v1/health`):** Verifies PostgreSQL connectivity via `DatabaseHealthPort`.
- **Authentication (`/api/v1/auth/register`, `/login`, `/me`):** `hashlib.scrypt` password hashing + `PyJWT` bearer tokens with user-scoped ownership across documents and chat sessions.
- **Documents (`/api/v1/documents`, `GET/DELETE /{document_id}`, `GET /{document_id}/markdown`):**
  - PDF validation (`.pdf` extension, `application/pdf` MIME, `%PDF-` magic header, 20 MB size limit).
  - Per-user SHA-256 deduplication for active documents (`PENDING`, `PROCESSING`, `READY`), allowing retry after `FAILED`.
  - Background ingestion pipeline (6-stage *Pipes and Filters*):
    1. `PdfToMarkdownFilter` (`PyMuPdfMarkdownConverter` backed by `pymupdf4llm` with `page_chunks=True` preserving exact 1-based PDF `page_number`).
    2. `MarkdownCleaningFilter` (`clean_page_markdown`: removes NUL bytes, trailing spaces, excess blank lines, and repairs prose hyphenation while preserving headings, lists, tables, and fenced code blocks).
    3. `MarkdownPersistenceFilter` (persists per-page Markdown with PDF `page_number` guide into PostgreSQL `document_pages` before chunking/embedding).
    4. `ChunkingFilter` (`LangChainMarkdownChunker`: `MarkdownHeaderTextSplitter` + Markdown-aware `RecursiveCharacterTextSplitter`, propagating heading breadcrumbs onto continuation chunks while preserving exact `page_number`).
    5. `EmbeddingFilter` (batched Gemini or OpenAI embeddings, 768-d validation).
    6. `PersistenceFilter` (persists `document_chunks` with HNSW vector index and marks `READY`).
  - `GET /api/v1/documents/{document_id}/markdown` returns ordered per-page Markdown (`pages`) plus combined Markdown annotated with `<!-- page: N -->` guides (`full_markdown`).
- **RAG Chat (`/api/v1/chat/sessions`, `GET/DELETE /{session_id}`, `POST /{session_id}/messages/stream`):**
  - User-scoped cosine similarity retrieval over `READY` documents with optional `document_ids` filter and similarity threshold guardrail.
  - Typed SSE protocol (`citations`, `token`, `done`, `error`) with strict grounding prompt and inline citation persistence (`message_citations`).
- **Database Migrations (`backend/alembic/versions/`):**
  - `0001_initial_schema`: `documents`, `document_chunks` (pgvector HNSW), `chat_sessions`, `chat_messages`, `message_citations`.
  - `0002_add_users_and_auth`: `users` table + `user_id` ownership scoping and composite unique indexes.
  - `0003_add_document_pages`: `document_pages` table (`document_id` FK with `ON DELETE CASCADE`, `page_number >= 1`, `markdown_content`, `char_count > 0`, `UNIQUE(document_id, page_number)`).

### Frontend (`frontend/doc-ai-assistant-frontend/`)
- **App Shell & Routing:** `AppProviders` (`ErrorBoundary`, `ToastProvider`, `AuthProvider`), `AppLayout`, `AuthLayout`, `ProtectedRoute`.
- **Auth Module (`src/modules/auth/`):** Login/register pages, JWT hydration via `/api/v1/auth/me`, 401 auto-logout interceptor.
- **Documents Module (`src/modules/documents/`):** `SourcesSidebar`, `PdfUploadDropzone` (20 MB client validation + Axios upload progress), `DocumentRowItem`, `StatusBadge`, status polling, and TypeScript contracts synced with backend (`DocumentPageItem`, `DocumentMarkdownResponse`).
- **RAG Chat Module (`src/modules/rag-chat/`):** `ChatWorkspacePage`, `ChatSessionBar`, `ChatThreadPanel`, `ChatComposerForm`, `MessageBubble`, clickable `CitationChip`, `CitationInspectorModal`, SSE parser with `AbortController`.

---

## 3. Verification & Environment Notes

- **Backend Quality Gates (Current):**
  - `ruff check .` & `ruff format --check .`: Passing (81 files)
  - `mypy app tests` (`strict = true`): Passing (76 files)
  - `pytest tests/unit -v`: Passing (19 tests)
  - `alembic heads`: `0003_add_document_pages (head)`
  - Integration tests in `backend/tests/integration/` updated to cover `/api/v1/documents/{id}/markdown` and `document_pages` cascade delete (require live PostgreSQL with `alembic upgrade head`).
- **Frontend Quality Gates (Current):**
  - `npm run lint`, `npm run build` (`tsc -b && vite build`), `npm run test` (2 files, 6 tests): Passing under Node v24 (`~/.nvm/versions/node/v24.21.0/bin`).
  - Note: System `/usr/bin/node` is `v18.19.1`, which lacks `node:util.styleText` required by Vite 8 / Rolldown; use Node >= 20 (nvm v24).
- **Known Observations / Remaining Tech Debt:**
  - Stray root file `=2.10.0` remains in repository root (pre-existing artifact from an unquoted shell command).
  - Pre-existing Prettier formatting warnings in untouched frontend files `src/shared/api/errors.ts` and `src/shared/utils/formatters.ts`.
  - Frontend UI does not yet render a document Markdown preview panel (API endpoint and TypeScript types are ready when UI work starts).

---

## 4. Refactoring Log

### [2026-11-26] Baseline Audit & Status Initialization
- Created `.ai/STATUS.md` as the persistent project status and engineering log.
- Verified backend (`ruff`, `mypy`, 15 unit tests) and frontend (6 Vitest tests on Node 24) baselines prior to starting the PDF-to-Markdown ingestion refactor.

### [2026-11-26] PDF-to-Markdown Ingestion & Per-Page Persistence Refactor
- **Domain:** Added `DocumentPage` and `DocumentMarkdown` (with `render_combined_markdown()` generating `<!-- page: N -->` guides), replaced `PageContent` with `PageMarkdown`, introduced `PdfMarkdownConverter` port, and extended `DocumentRepository` with `save_pages` / `list_pages`.
- **PDF Conversion:** Replaced raw text extraction (`PyMuPdfExtractor`) with `PyMuPdfMarkdownConverter` (`backend/app/infrastructure/pdf/pymupdf_markdown_converter.py`) using `pymupdf4llm.to_markdown(..., page_chunks=True, show_progress=False, use_ocr=False)` inside `asyncio.to_thread`, preserving exact 1-based PDF page numbers, headings, lists, and tables; declared `pymupdf4llm>=0.0.17` in `backend/pyproject.toml`.
- **Pipeline & Persistence:** Upgraded ingestion to 6 decoupled stages (`PdfToMarkdownFilter -> MarkdownCleaningFilter -> MarkdownPersistenceFilter -> ChunkingFilter -> EmbeddingFilter -> PersistenceFilter`) so cleaned Markdown pages and PDF page numbers are persisted in PostgreSQL (`document_pages`, Alembic migration `0003_add_document_pages`) immediately after conversion/cleaning and before chunking/embedding.
- **Markdown-Aware Cleaning & Chunking:** Rewrote `clean_page_markdown` to preserve Markdown structure and fenced code blocks; upgraded `LangChainMarkdownChunker` to combine `MarkdownHeaderTextSplitter` + `RecursiveCharacterTextSplitter.from_language(Language.MARKDOWN)` with heading breadcrumb propagation on continuation chunks.
- **API & Frontend Contract Sync:** Added `GetDocumentMarkdownUseCase` and `GET /api/v1/documents/{document_id}/markdown` with Pydantic schemas (`DocumentPageResponse`, `DocumentMarkdownResponse`) mirrored in `frontend/doc-ai-assistant-frontend/src/modules/documents/types/document.types.ts`.
- **Verification:** Removed superseded raw-text extractor files, expanded unit tests (19 passing) and PostgreSQL integration tests, and verified `ruff`, `mypy --strict`, `pytest tests/unit`, `alembic heads`, and frontend `eslint`, `tsc -b && vite build`, and `vitest run`.
