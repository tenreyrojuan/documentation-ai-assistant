# AGENTS.md — Frontend (React / TypeScript)

Aplica junto con el `AGENTS.md` raíz. Reglas estrictas para todo código dentro de `frontend/`.

> **Ruta del paquete Vite:** la aplicación reside en `frontend/doc-ai-assistant-frontend/`. Ejecuta los comandos `npm` dentro de ese directorio (o usando `npm --prefix frontend/doc-ai-assistant-frontend ...`).

---

## 1. Stack Técnico

- **Core:** React 19, TypeScript (`strict: true`), Vite, React Router v7 (`createBrowserRouter` + `<Outlet />`).
- **Estilos:** Tailwind CSS v4 (con `@tailwindcss/vite` y `prettier-plugin-tailwindcss`).
- **Comunicación:** **Axios** (`axiosClient` con interceptores JWT/401, progreso de subida y streaming SSE vía `adapter: "fetch"` + `responseType: "stream"` + `AbortController`).
- **Estado y Resiliencia:** Context API por dominio (`AuthProvider`, `DocumentsProvider`, `ToastProvider`) y `ErrorBoundary`.
- **Calidad y Testing:** `ESLint`, `Prettier`, `Vitest` + React Testing Library.

---

## 2. Arquitectura: Screaming Architecture (`src/modules/`) + Atomic Design

Organiza las capacidades de negocio bajo **`src/modules/`** y la composición global bajo **`src/app/`**:

- **`src/app/`:** Shell y enrutamiento de aplicación:
  - `layouts/`: `AppLayout.tsx` (shell autenticado con topbar, perfil, logout, sidebar y `<Outlet />`) y `AuthLayout.tsx` (shell público de login/registro con `<Outlet />`).
  - `providers/`: `AppProviders.tsx` (`ErrorBoundary` -> `ToastProvider` -> `AuthProvider` + `ToastViewport`).
  - `router/`: `router.tsx` y `ProtectedRoute.tsx` (guard de sesión con hidratación).
- **`src/modules/`:** Dominios de negocio cohesivos:
  - `auth/`: login, registro, hidratación JWT (`/api/v1/auth/me`), `AuthProvider` + `useAuth` y servicio Axios.
  - `documents/`: biblioteca PDF, validación 20 MB, progreso de subida Axios, polling, `DocumentsProvider` + `useDocumentsContext` y componentes propios.
  - `rag-chat/`: sesiones persistentes, streaming SSE por Axios (`fetch` adapter), `streamParser.ts`, `useRagChat`, citas clicables y `ChatWorkspacePage`.
- **`src/shared/`:** Únicamente infraestructura transversal (`api/axiosClient.ts`, `api/tokenStorage.ts`, `api/errors.ts`, `context/ToastProvider.tsx`, `components/{Button,Input,ErrorBanner,ErrorBoundary,SkeletonBlock,EmptyStateCard,ToastViewport}.tsx`, `utils/formatters.ts`).

### Reglas de dependencias, Axios y DIP
- **100% Axios en red:** toda petición HTTP y stream SSE pasa por `shared/api/axiosClient.ts` dentro de `modules/<module>/services/`. Prohibido llamar `fetch()` o `axios` directamente en componentes `.tsx`.
- **Interceptores centralizados:** `axiosClient` adjunta `Authorization: Bearer <token>` automáticamente y normaliza errores a `AppRequestError`, disparando cierre de sesión ante `401` en rutas protegidas.
- **Inversión de Dependencias (DIP):** cada Provider/Hook acepta su puerto de servicio (`AuthServicePort`, `DocumentServicePort`, `ChatServicePort`) por parámetro opcional con implementación real por defecto para testear sin red.
- **Separación de Context y Hooks:** separa definiciones de contexto (`*ContextDef.ts`), Providers (`*Provider.tsx`) y hooks (`use*.ts`) para cumplir SRP y `eslint-plugin-react-refresh`.

### Árbol de carpetas de referencia
```text
frontend/
├── AGENTS.md
└── doc-ai-assistant-frontend/
    ├── package.json
    ├── tsconfig.app.json                # Incluye "strict": true
    ├── eslint.config.js
    ├── .prettierrc
    ├── .prettierignore
    └── src/
        ├── main.tsx
        ├── App.tsx                      # AppProviders + RouterProvider
        ├── index.css                    # @import "tailwindcss";
        ├── app/
        │   ├── layouts/                 # AppLayout.tsx (<Outlet />), AuthLayout.tsx (<Outlet />)
        │   ├── providers/               # AppProviders.tsx
        │   └── router/                  # router.tsx, ProtectedRoute.tsx
        ├── modules/
        │   ├── auth/
        │   │   ├── context/             # authContextDef.ts, AuthProvider.tsx
        │   │   ├── hooks/               # useAuth.ts
        │   │   ├── services/            # authService.ts (Axios)
        │   │   ├── types/               # auth.types.ts
        │   │   └── pages/               # LoginPage.tsx, RegisterPage.tsx, AuthFlow.test.tsx
        │   ├── documents/
        │   │   ├── context/             # documentsContextDef.ts, DocumentsProvider.tsx
        │   │   ├── hooks/               # useDocumentsContext.ts
        │   │   ├── services/            # documentService.ts (Axios + onUploadProgress)
        │   │   ├── types/               # document.types.ts
        │   │   └── components/          # StatusBadge, PdfUploadDropzone, DocumentRowItem, SourcesSidebar
        │   └── rag-chat/
        │       ├── hooks/               # useRagChat.ts
        │       ├── services/            # chatService.ts (Axios + SSE stream), streamParser.ts
        │       ├── types/               # chat.types.ts
        │       ├── components/          # CitationChip, MessageBubble, CitationInspectorModal,
        │       │                        # ChatSessionBar, ChatThreadPanel, ChatComposerForm
        │       └── pages/               # ChatWorkspacePage.tsx, ChatWorkspacePage.test.tsx
        ├── shared/
        │   ├── api/                     # axiosClient.ts, tokenStorage.ts, errors.ts
        │   ├── context/                 # toastContextDef.ts, ToastProvider.tsx
        │   ├── hooks/                   # useToast.ts
        │   ├── components/              # Button, Input, ErrorBanner, ErrorBoundary, SkeletonBlock, EmptyStateCard, ToastViewport
        │   └── utils/                   # formatters.ts
        └── test/
            └── setup.ts                 # Setup global de Vitest + jest-dom
```

---

## 3. Reglas Técnicas Estrictas

- **TypeScript estricto:** `"strict": true` obligatorio. Prohibido `any`, `as any`, `@ts-ignore` o `@ts-expect-error`. Usa `unknown` + type guards explícitos (`streamParser.ts`, `errors.ts`).
- **Cancelación y estados de UI:** cancela peticiones y streams SSE con `AbortController` al detener generación o desmontar. Maneja explícitamente `loading` (skeletons), `empty`, `error` y `streaming`.
- **Tailwind CSS:** prohibido `style={{ ... }}` inline salvo valores dinámicos calculados en runtime.
- **Testing:** cubre flujos de autenticación (`ProtectedRoute` + login), validación de PDFs, citas clicables y cancelación de streams con `Vitest` + React Testing Library.

---

## 4. Hacer / No hacer

### Hacer
- Ubicar todo módulo de negocio dentro de `src/modules/<module>/` con sus `types/`, `services/`, `context/`/`hooks/`, `components/` y `pages/`.
- Usar `axiosClient` de `src/shared/api/axiosClient.ts` para toda comunicación con el backend.
- Usar layouts dedicados (`AppLayout`, `AuthLayout`) con `<Outlet />` y rutas protegidas (`ProtectedRoute`).

### No hacer
- No crear carpetas vacías, assets sin uso ni métodos muertos en interfaces o servicios.
- No usar `fetch()` directo en componentes ni omitir los interceptores de `axiosClient`.
- No usar `any`, comentarios redundantes ni bloques `catch` vacíos.
- No usar índices de array como `key` en listas dinámicas.

---

## 5. Comandos Frecuentes

Ejecutar desde `frontend/doc-ai-assistant-frontend/`:

```bash
npm run dev                      # Servidor de desarrollo (proxy /api -> localhost:8000)
npm run build                    # Typecheck + build de producción (tsc -b && vite build)
npm run lint                     # ESLint
npm run format:check             # Verificar formato Prettier + orden Tailwind
npm run format                   # Aplicar formato Prettier
npm run test                     # Tests Vitest + React Testing Library (una pasada)
```

---

## 6. Checklist de Verificación Obligatoria

Antes de finalizar cualquier tarea en `frontend/`:
- [ ] Todos los dominios viven en `src/modules/` y los layouts usan `<Outlet />` con rutas protegidas.
- [ ] Toda llamada HTTP/SSE usa `axiosClient` desde `services/` (cero llamadas de red en `.tsx`).
- [ ] No hay carpetas vacías, archivos residuales ni código muerto.
- [ ] `"strict": true` está activo, sin `any` ni `@ts-ignore`, y los tipos coinciden 1:1 con Pydantic.
- [ ] `npm run lint`, `npm run format:check`, `npm run build` y `npm run test` pasan sin errores.
