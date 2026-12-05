# AGENTS.md — Backend (Python / FastAPI)

Aplica junto con el `AGENTS.md` raíz. Reglas estrictas para todo código dentro de `backend/`.

---

## 1. Stack Técnico

- **Lenguaje y Framework:** Python 3.12+, FastAPI, Pydantic v2 (`pydantic-settings`), `PyJWT` + `hashlib.scrypt` para autenticación JWT.
- **Persistencia:** PostgreSQL + `pgvector`, SQLAlchemy 2.x (modo async con `asyncpg`), Alembic.
- **Ingesta y RAG:** PyMuPDF (`fitz`), `langchain-text-splitters`, proveedores de LLMs y Embeddings desacoplados detrás de puertos.
- **Calidad:** `ruff` (lint + format PEP 8), `mypy --strict`, `pytest` + `pytest-asyncio`.

---

## 2. Arquitectura: Clean Architecture (Hexagonal Pragmática)

Respeta estrictamente la dirección de dependencias:

`presentation` -> `application` -> `domain` <- `infrastructure`

### Responsabilidad por capa
- **`domain/`:** Entidades, objetos de valor (`ChunkMetadata`, `Citation`, `EmbeddingVector`), excepciones de dominio y puertos (`typing.Protocol` o `ABC`). **Cero** imports de FastAPI, SQLAlchemy, PyMuPDF, LangChain, `httpx` o SDKs de LLM.
- **`application/`:** Casos de uso y orquestación del pipeline de ingesta bajo **Pipes and Filters**:
  - Etapas desacopladas y composables: `ExtractionFilter` -> `CleaningFilter` -> `ChunkingFilter` (preservando `document_id`, `filename` y `page_number`) -> `EmbeddingFilter` -> `PersistenceFilter`.
  - Cada filtro implementa una interfaz uniforme, cumple SRP y recibe puertos por constructor.
- **`infrastructure/`:** Implementaciones concretas de los puertos de `domain/` (modelos ORM y repositorios `pgvector`, adaptador PyMuPDF, text splitter, clientes async de LLM/Embeddings, configuración `pydantic-settings`).
- **`presentation/`:** Routers FastAPI, schemas Pydantic v2 (request/response/SSE), exception handlers (mapeo dominio -> HTTP) y composición de dependencias (`dependencies.py`). Los endpoints son delgados: validan entrada, invocan un caso de uso y devuelven la respuesta o stream SSE.

### Árbol de carpetas de referencia
```text
backend/
├── AGENTS.md
├── pyproject.toml                       # Config de dependencias, ruff, mypy y pytest
├── app/
│   ├── main.py                          # Factory create_app(), middlewares y routers
│   ├── domain/
│   │   ├── entities/                    # Document, DocumentChunk, ChatMessage
│   │   ├── value_objects/               # Citation, PageContent, EmbeddingVector
│   │   ├── exceptions.py                # DocumentNotFoundError, InvalidPdfError, etc.
│   │   └── ports/                       # DocumentRepository, VectorStore, PdfExtractor,
│   │                                    # EmbeddingProvider, LlmProvider (Protocol/ABC)
│   ├── application/
│   │   ├── pipeline/
│   │   │   ├── base.py                  # Interfaz Filter / PipelineRunner
│   │   │   ├── ingestion_pipeline.py    # Composición de Pipes and Filters
│   │   │   └── filters/                 # extract, clean, chunk, embed, persist
│   │   └── use_cases/                   # ingest_document, query_documents, list_documents
│   ├── infrastructure/
│   │   ├── config/settings.py           # pydantic-settings (env vars validadas)
│   │   ├── database/
│   │   │   ├── session.py               # AsyncEngine y async_sessionmaker
│   │   │   ├── models.py                # Modelos SQLAlchemy + columna Vector(dim)
│   │   │   └── repositories/            # Implementaciones Postgres/pgvector
│   │   ├── pdf/pymupdf_extractor.py     # Adaptador PyMuPDF (fitz)
│   │   ├── chunking/text_splitter.py    # Adaptador langchain-text-splitters
│   │   ├── security/                    # ScryptPasswordHasher, JwtTokenService
│   │   └── ai/                          # Adaptadores desacoplados LLM y Embeddings
│   └── presentation/
│       ├── api/v1/
│       │   ├── routers/                 # auth.py, documents.py, chat.py, health.py
│       │   └── schemas/                 # Pydantic v2 request/response/SSE
│       ├── dependencies.py              # Composición DI con FastAPI Depends() + get_current_user
│       └── error_handlers.py            # Mapeo excepciones de dominio -> HTTP
└── tests/
    ├── unit/                            # Dominio, filtros y casos de uso (sin DB ni red)
    └── integration/                     # Repositorios pgvector y endpoints HTTP/SSE
```

---

## 3. Reglas Técnicas Estrictas

### Inyección de Dependencias (DI)
- Usa `Annotated[T, Depends(...)]` en `presentation/` para inyectar casos de uso y recursos de ciclo de vida (e.g. `AsyncSession`).
- Todos los casos de uso y filtros deben recibir sus dependencias por `__init__` tipadas exclusivamente contra puertos de `domain/ports/`.
- Cambiar de proveedor de LLM, embeddings o base de datos no debe requerir tocar `domain/` ni `application/`.

### Concurrencia, I/O y Streaming SSE
- Usa `async/await` en todo I/O: consultas SQLAlchemy async, llamadas a APIs de LLM/Embeddings (`httpx.AsyncClient` o clientes async oficiales) y lectura de archivos subidos.
- **No bloquees el event loop:** ejecuta operaciones CPU-bound o síncronas (extracción con PyMuPDF `fitz`, limpieza/chunking intensivo) mediante `asyncio.to_thread(...)` o en tareas en segundo plano.
- Implementa el chat en streaming con `StreamingResponse(..., media_type="text/event-stream")` sobre `AsyncIterator[str]`. Emite eventos estructurados (`token`, `citations`, `done`, `error`) y maneja desconexiones del cliente limpiamente.
- **Grounding RAG:** el prompt del sistema debe restringir respuestas exclusivamente a los chunks recuperados y propagar intactos `filename` y `page_number` para construir las citas.

### Tipado, Formato y Testing
- **Ruff:** cumplimiento estricto de PEP 8, imports ordenados y formato automático.
- **Mypy:** modo estricto (`strict = true`). Tipa parámetros, retornos y genéricos explícitamente; evita `Any` salvo fronteras de serialización justificadas.
- **Pytest:**
  - Tests unitarios para cada filtro del pipeline, reglas de dominio y casos de uso usando fakes/stubs en memoria (cero dependencia de PostgreSQL o APIs externas).
  - Tests de integración para repositorios `pgvector` y endpoints FastAPI (incluyendo streaming SSE y códigos de error).

---

## 4. Hacer / No hacer

### Hacer
- Mantener `domain/` 100% libre de dependencias de frameworks o librerías externas.
- Dividir la ingesta de PDFs en filtros pequeños, independientes y testeables bajo Pipes and Filters.
- Usar Pydantic v2 (`model_validate`, `ConfigDict`, `BaseSettings`) solo en `presentation/` e `infrastructure/config/`.
- Validar tamaño, extensión y cabecera PDF antes de invocar `PyMuPDF`.
- Mapear cada excepción de `domain/exceptions.py` a un código HTTP explícito en `error_handlers.py`.
- Cerrar sesiones, clientes HTTP y documentos `fitz.Document` con context managers (`with` / `async with`).

### No hacer
- No escribir lógica de negocio, prompts ni queries SQLAlchemy dentro de routers FastAPI.
- No importar clases concretas de `infrastructure/` dentro de `domain/` o `application/`.
- No instanciar clientes de LLM, engines de DB o repositorios como globales mutables dentro de casos de uso.
- No ejecutar `fitz.open(...)` ni llamadas HTTP síncronas (`requests`) directamente en corrutinas `async def`.
- No silenciar errores con `except Exception: pass` ni retornar `None` ambiguo cuando corresponde lanzar una excepción de dominio.
- No usar modelos ORM de SQLAlchemy como modelos de respuesta directa en FastAPI ni exponerlos en `domain/`.

---

## 5. Comandos Frecuentes

Ejecutar desde `backend/` con el entorno virtual activo (`.venv/bin/...`):

```bash
# Servidor de desarrollo
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000

# Linting y formateo (Ruff)
ruff check .
ruff check --fix .
ruff format --check .
ruff format .

# Chequeo de tipos estático (Mypy)
mypy app tests

# Tests (Pytest)
pytest                           # Suite completa
pytest tests/unit                # Solo unitarios (sin DB ni red)
pytest tests/integration         # Solo integración
pytest --cov=app                 # Con reporte de cobertura
```

---

## 6. Checklist de Verificación Obligatoria

Antes de finalizar cualquier tarea en `backend/`:
- [ ] `domain/` no importa FastAPI, SQLAlchemy, PyMuPDF, LangChain ni clientes de IA.
- [ ] Los routers solo delegan a casos de uso inyectados vía `Depends()` y usan schemas Pydantic v2.
- [ ] Ningún caso de uso o filtro depende de clases concretas de `infrastructure/`.
- [ ] Toda operación CPU-bound/síncrona (como PyMuPDF) se ejecuta fuera del event loop (`asyncio.to_thread` o worker).
- [ ] Metadatos de archivo y página se preservan de punta a punta en el pipeline y en las citas SSE.
- [ ] `ruff check .` y `ruff format --check .` pasan sin errores.
- [ ] `mypy app tests` pasa sin errores ni supresiones injustificadas (`# type: ignore`).
- [ ] `pytest` pasa y cubre los cambios nuevos con tests unitarios (y de integración si aplica).
