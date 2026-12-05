# Internal Documentation RAG Assistant

A NotebookLM-style internal documentation assistant powered by **Retrieval-Augmented Generation (RAG)**. Upload corporate PDFs, convert and store them as page-indexed Markdown, index semantic embeddings in PostgreSQL (`pgvector`), and ask natural-language questions with real-time **Server-Sent Events (SSE)** streaming and exact file + page citations.

---

## Features

- **User-Scoped Authentication:** Email/password registration and login using `hashlib.scrypt` and `PyJWT` bearer tokens. Documents, Markdown pages, vector chunks, and chat sessions are strictly isolated per user.
- **PDF → Markdown Ingestion Pipeline (Pipes & Filters):**
  1. Validates `.pdf` extension, `application/pdf` MIME type, `%PDF-` magic bytes, 20 MB size limit, and per-user SHA-256 deduplication.
  2. Converts PDFs into structured per-page Markdown using `pymupdf4llm` while preserving exact 1-based PDF page numbers.
  3. Cleans extraction artifacts without breaking Markdown headings, lists, tables, or fenced code blocks.
  4. Persists per-page Markdown (`document_pages`) with page guides before chunking and embedding.
  5. Splits Markdown hierarchically (`MarkdownHeaderTextSplitter` + Markdown-aware `RecursiveCharacterTextSplitter`) while propagating heading context and exact `page_number`.
  6. Generates 768-dimensional embeddings (Google Gemini or OpenAI) and indexes them in PostgreSQL `pgvector` with an HNSW cosine index.
- **Grounded RAG Chat with SSE Streaming:**
  - Filter queries across all ready documents or a selected subset.
  - Similarity threshold guardrail prevents hallucinations when no relevant context is found.
  - Typed SSE protocol (`citations`, `token`, `done`, `error`) with inline `[1]`/`[2]` references and a clickable citation inspector in the UI.
- **Markdown Inspection API:** Retrieve stored per-page Markdown and combined page-guided Markdown (`<!-- page: N -->`) via `GET /api/v1/documents/{document_id}/markdown`.

---

## Architecture

```text
.
├── AGENTS.md                        # Monorepo design rules & shared contracts
├── .ai/STATUS.md                    # Living project status & engineering log
├── docker-compose.yml               # PostgreSQL (pgvector), backend & frontend
├── .env.example                     # Environment variable template
├── backend/                         # Python 3.12+ / FastAPI / Clean Architecture
│   ├── alembic/                     # Database migrations (0001..0003)
│   ├── app/
│   │   ├── domain/                  # Entities, value objects, exceptions, ports
│   │   ├── application/             # Use cases & 6-stage ingestion pipeline
│   │   ├── infrastructure/          # pgvector repos, pymupdf4llm, AI & JWT adapters
│   │   └── presentation/            # FastAPI routers, Pydantic schemas, DI, error handlers
│   └── tests/                       # Unit & PostgreSQL integration tests
└── frontend/
    └── doc-ai-assistant-frontend/   # React 19 / TypeScript / Vite 8 / Tailwind v4
        └── src/
            ├── app/                 # Layouts, providers, protected router
            ├── modules/             # auth, documents, rag-chat
            └── shared/              # Axios client, errors, reusable UI components
```

- **Backend:** Clean Architecture (`presentation -> application -> domain <- infrastructure`) with strict `mypy` typing and `ruff` linting.
- **Frontend:** Screaming Architecture (`src/modules/`) with Axios interceptors, `fetch`-adapter SSE streaming, and `AbortController` cancellation.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Backend** | Python 3.12+, FastAPI, Pydantic v2, SQLAlchemy 2.x (async + `asyncpg`), Alembic, `PyJWT` |
| **Database** | PostgreSQL 16 + `pgvector` (HNSW cosine similarity index) |
| **PDF & RAG** | `pymupdf4llm`, `PyMuPDF`, `langchain-text-splitters`, Gemini / OpenAI REST adapters |
| **Frontend** | React 19, TypeScript (`strict: true`), Vite 8, Tailwind CSS v4, React Router v7, Axios |
| **Testing & QA** | `pytest`, `pytest-asyncio`, `ruff`, `mypy --strict`, `Vitest`, React Testing Library, ESLint, Prettier |

---

## Quick Start

### 1. Configure Environment Variables

```bash
cp .env.example .env
```

Set your AI provider credentials in `.env`:
- For **Gemini** (default): set `GEMINI_API_KEY` (uses `gemini-embedding-001` and `gemini-3.5-flash-lite` or `gemini-3.8-flash`).
- For **OpenAI**: set `AI_PROVIDER=openai` and `OPENAI_API_KEY`.
- Set a strong `JWT_SECRET_KEY` (at least 32 characters).

### 2. Run with Docker Compose

```bash
docker compose up --build -d
```

- **Frontend:** `http://localhost:5173`
- **Backend API:** `http://localhost:8000`
- **Swagger Docs:** `http://localhost:8000/docs`

### 3. Local Development (Hot Reload)

Start PostgreSQL:

```bash
docker compose up -d db
```

Start the **Backend** (Python 3.12+):

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"
alembic upgrade head
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Start the **Frontend** (Node.js 20+ required for Vite 8):

```bash
cd frontend/doc-ai-assistant-frontend
npm install
npm run dev
```

---

## API Overview (`/api/v1`)

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/v1/health` | Health check including PostgreSQL connectivity |
| `POST` | `/api/v1/auth/register` | Register a new user and return a JWT |
| `POST` | `/api/v1/auth/login` | Authenticate user and return a JWT |
| `GET` | `/api/v1/auth/me` | Return authenticated user profile |
| `POST` | `/api/v1/documents` | Upload a PDF (`202 Accepted`, async ingestion) |
| `GET` | `/api/v1/documents` | List user documents and ingestion status |
| `GET` | `/api/v1/documents/{id}` | Get document metadata and status |
| `GET` | `/api/v1/documents/{id}/markdown` | Get persisted per-page Markdown and page-guided document |
| `DELETE` | `/api/v1/documents/{id}` | Delete document, Markdown pages, and vector chunks |
| `POST` | `/api/v1/chat/sessions` | Create a chat session |
| `GET` | `/api/v1/chat/sessions` | List user chat sessions |
| `GET` | `/api/v1/chat/sessions/{id}` | Get chat session messages and citations |
| `DELETE` | `/api/v1/chat/sessions/{id}` | Delete a chat session |
| `POST` | `/api/v1/chat/sessions/{id}/messages/stream` | Stream a grounded RAG answer over SSE |

---

## Testing & Quality Checks

### Backend (`backend/`)

```bash
ruff check .
ruff format --check .
mypy app tests
pytest tests/unit
pytest tests/integration   # requires running PostgreSQL with migrations applied
```

### Frontend (`frontend/doc-ai-assistant-frontend/`)

```bash
npm run lint
npm run build
npm run test
```
