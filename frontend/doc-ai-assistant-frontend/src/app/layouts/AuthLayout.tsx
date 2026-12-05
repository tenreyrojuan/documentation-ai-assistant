import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../../modules/auth/hooks/useAuth";
import { SkeletonBlock } from "../../shared/components/SkeletonBlock";

export function AuthLayout() {
  const { isAuthenticated, isHydrating } = useAuth();

  if (isHydrating) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-slate-50 p-6">
        <SkeletonBlock
          className="h-80 w-full max-w-md"
          label="Verificando sesión"
        />
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="grid min-h-dvh grid-cols-1 bg-slate-50 lg:grid-cols-2">
      <section className="hidden flex-col justify-between bg-slate-900 p-12 text-white lg:flex">
        <div>
          <span className="inline-flex items-center rounded-full bg-indigo-500/20 px-3 py-1 text-xs font-semibold text-indigo-300 ring-1 ring-indigo-400/30">
            RAG Corporativo
          </span>
          <h1 className="mt-6 text-3xl font-bold tracking-tight">
            Notebook RAG — Asistente de Documentación Interna
          </h1>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-300">
            Indexá documentos PDF corporativos en PostgreSQL con pgvector y
            obtené respuestas en tiempo real respaldadas por citas exactas de
            archivo y página.
          </p>
        </div>

        <ul className="space-y-2.5 text-xs text-slate-400">
          <li>• Aislamiento completo de biblioteca y sesiones por usuario</li>
          <li>• Control estricto anti-alucinaciones por umbral vectorial</li>
          <li>• Streaming SSE con cancelación inmediata y citas clicables</li>
        </ul>
      </section>

      <main className="flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
