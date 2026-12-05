# AGENTS.md — Guía Global del Monorepo

Reglas obligatorias para todo el repositorio. Antes de editar código, lee también el archivo específico del módulo:
- Backend: `backend/AGENTS.md`
- Frontend: `frontend/AGENTS.md`

---

## 1. Contexto y Arquitectura General

**Producto:** Asistente de Documentación Interna basado en **RAG** (tipo NotebookLM).

**Flujo principal:**
1. El usuario sube documentos PDF corporativos desde el frontend.
2. El backend ejecuta un pipeline de ingesta: extracción por página -> limpieza -> chunking con metadatos (`document_id`, `filename`, `page_number`) -> generación de embeddings -> persistencia en PostgreSQL (`pgvector`).
3. El usuario consulta en lenguaje natural; el backend recupera chunks relevantes y transmite la respuesta por **Server-Sent Events (SSE)** basada estrictamente en el contexto recuperado, citando archivo y página exactos.

**Estructura del monorepo:**
```text
.
├── AGENTS.md                        # Contexto global, principios y contratos
├── docker-compose.yml               # Orquestación local (postgres+pgvector, backend, frontend)
├── .env.example                     # Plantilla de variables de entorno (sin secretos)
├── backend/                         # API Python 3.12+ / FastAPI / Clean Architecture
│   └── AGENTS.md
└── frontend/                        # SPA React / TypeScript / Vite / Tailwind
    ├── AGENTS.md
    └── doc-ai-assistant-frontend/   # Raíz del paquete npm/Vite
```

---

## 2. Principios de Diseño Obligatorios (SOLID y GRASP)

Aplica estos principios en toda clase, módulo, función o componente:

- **SOLID:**
  - **SRP:** Una única razón de cambio por clase, función o componente.
  - **OCP:** Extender comportamiento mediante abstracciones/composición, no modificando condicionales existentes.
  - **LSP:** Toda implementación debe cumplir estrictamente el contrato de su interfaz/puerto sin sorprender al consumidor.
  - **ISP:** Interfaces pequeñas y cohesivas; no forzar implementaciones con métodos sin uso.
  - **DIP:** Módulos de alto nivel dependen de abstracciones, nunca de detalles de infraestructura o SDKs concretos.
- **GRASP:**
  - **Alta Cohesión y Bajo Acoplamiento:** Agrupa lógica estrechamente relacionada y minimiza dependencias cruzadas.
  - **Experto en la Información:** Asigna cada responsabilidad a la clase/módulo que posee los datos necesarios.
  - **Creador:** Centraliza la instanciación en fábricas o contenedores de composición, no dispersa por el dominio.
  - **Polimorfismo:** Reemplaza ramas `if/elif`/`switch` por tipo de proveedor (LLM, embeddings, parsers) con implementaciones polimórficas.
  - **Indirección y Fabricación Pura:** Introduce adaptadores, repositorios y servicios de aplicación para desacoplar dominio de frameworks externos.

---

## 3. Estándares Transversales

### Código autoexplicativo sin ruido
- Escribe todos los identificadores de código (variables, funciones, clases, tipos, archivos) en **inglés**, con nombres semánticos y precisos.
- **Prohibido** escribir comentarios obvios o redundantes que repitan lo que hace el código.
- Permite únicamente:
  - Comentarios breves que expliquen **el por qué** de una decisión no obvia (workarounds, invariantes, trade-offs).
  - Docstrings/JSDoc concisos en interfaces, puertos y contratos públicos.

### Contratos compartidos (Backend <-> Frontend)
- Toda modificación en un schema Pydantic de entrada/salida en `backend/` exige actualizar inmediatamente el tipo TypeScript equivalente en `frontend/doc-ai-assistant-frontend/src/modules/<module>/types/` (o `src/shared/api/errors.ts` para errores globales).
- Mantén consistencia estricta en:
  - **Prefijo de API:** `/api/v1/...`
  - **Citas RAG:** incluir siempre `document_id`, `filename`, `page_number` y `excerpt`.
  - **Eventos SSE:** usar un protocolo tipado y discriminado (`token`, `citations`, `done`, `error`).
  - **Errores HTTP:** payload estructurado consistente (`{ "code": string, "detail": string }`).

### Manejo explícito de errores
- **Prohibido** silenciar excepciones (`except: pass`, `except Exception: pass`, `catch {}` vacíos).
- Define errores de dominio explícitos y mapéalos a códigos HTTP apropiados (`400`, `404`, `409`, `422`, `429`, `502`, `500`).
- Registra errores inesperados con contexto estructurado sin filtrar stack traces ni secretos al cliente.

### Seguridad
- **Prohibido** hardcodear API keys, contraseñas, cadenas de conexión o secretos en el código o tests.
- Inyecta toda configuración vía variables de entorno validadas al arranque; actualiza `.env.example` cuando agregues nuevas variables y nunca versiones `.env`.
- Valida todo PDF subido (tipo MIME/firma mágica, extensión y tamaño máximo) antes de procesarlo.

---

## 4. Hacer / No hacer

### Hacer
- Leer el `AGENTS.md` del subproyecto correspondiente antes de proponer o aplicar cambios.
- Mantener cambios acotados, cohesivos y atómicos por tarea.
- Actualizar ambos extremos (Pydantic + TypeScript) en el mismo cambio cuando alteres un contrato API o SSE.
- Garantizar que toda respuesta RAG cite archivo y número de página exactos provenientes de metadatos persistidos.
- Agregar o actualizar tests junto con cualquier cambio funcional o corrección de bug.

### No hacer
- No agregar comentarios que narren línea por línea qué hace el código.
- No mezclar nombres en español e inglés dentro del código fuente.
- No agregar llamadas defensivas innecesarias como `.trim()`, `.strip()`, `slim()` o normalizaciones redundantes de strings cuando el contexto no lo requiere.
- No introducir dependencias nuevas sin justificación técnica clara.
- No capturar excepciones genéricas para ocultar fallos o devolver valores ficticios.
- No commitear archivos `.env`, llaves privadas, dumps de DB ni artefactos de build (`dist/`, `__pycache__/`).

---

## 5. Comandos Frecuentes (Docker y Git)

### Docker Compose (desde la raíz)
```bash
docker compose up --build -d       # Levantar PostgreSQL (pgvector), backend y frontend
docker compose ps                  # Ver estado de servicios
docker compose logs -f backend     # Ver logs del backend en tiempo real
docker compose logs -f frontend    # Ver logs del frontend en tiempo real
docker compose down                # Detener servicios
docker compose down -v             # Detener y limpiar volúmenes (reinicia DB local)
```

### Git
- Usa **Conventional Commits** en inglés: `feat:`, `fix:`, `refactor:`, `test:`, `docs:`, `chore:`.
- Revisa el diff completo antes de confirmar:
```bash
git status
git diff --stat
```

---

## 6. Checklist de Verificación Obligatoria

Antes de finalizar cualquier tarea, verifica:
- [ ] Respeté los principios SOLID, GRASP y las reglas del `AGENTS.md` del subproyecto afectado.
- [ ] No dejé comentarios redundantes ni código muerto; todos los identificadores están en inglés.
- [ ] Si cambié endpoints, schemas Pydantic o eventos SSE, sincronicé los tipos TypeScript en el frontend.
- [ ] Todos los errores están manejados explícitamente y mapeados correctamente (sin silenciamientos).
- [ ] No hay secretos ni API keys hardcodeados; actualicé `.env.example` si agregué variables de entorno.
- [ ] Ejecuté linters, type-checkers y tests del subproyecto modificado y todos pasaron sin errores.
