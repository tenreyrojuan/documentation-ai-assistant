import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../../modules/auth/hooks/useAuth";
import { BrandMarkIcon } from "../../shared/components/Icons";
import { SkeletonBlock } from "../../shared/components/SkeletonBlock";

export function AuthLayout() {
  const { isAuthenticated, isHydrating } = useAuth();

  if (isHydrating) {
    return (
      <div className="bg-canvas flex min-h-dvh items-center justify-center p-6">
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
    <div className="bg-canvas grid min-h-dvh grid-cols-1 lg:grid-cols-[1.05fr_1fr]">
      <section
        aria-label="Presentación del producto"
        className="border-border bg-surface-subtle hidden flex-col justify-between border-r p-10 lg:flex xl:p-16"
      >
        <div className="flex items-center gap-2.5">
          <span className="bg-accent flex h-9 w-9 items-center justify-center rounded-xl text-white">
            <BrandMarkIcon className="h-5 w-5" />
          </span>
          <span className="text-ink text-base font-semibold tracking-tight">
            Cuaderno Documental
          </span>
        </div>

        <div className="max-w-lg space-y-6">
          <h1 className="text-ink text-3xl leading-tight font-bold tracking-tight xl:text-4xl">
            Consultá tu documentación interna con citas verificables.
          </h1>
          <p className="text-ink-secondary text-base leading-relaxed">
            Reuní manuales, políticas y procedimientos en PDF en un solo lugar.
            Hacé preguntas en lenguaje natural y comprobá el archivo y la página
            exacta de cada respuesta.
          </p>

          <dl className="border-border grid gap-4 border-t pt-6">
            <div>
              <dt className="text-ink text-sm font-semibold">
                Biblioteca privada por cuenta
              </dt>
              <dd className="text-ink-muted mt-0.5 text-sm">
                Tus documentos y conversaciones permanecen separados en tu
                propio espacio de trabajo.
              </dd>
            </div>
            <div>
              <dt className="text-ink text-sm font-semibold">
                Control de fuentes por consulta
              </dt>
              <dd className="text-ink-muted mt-0.5 text-sm">
                Elegí qué archivos PDF incluir o excluir antes de enviar cada
                pregunta.
              </dd>
            </div>
            <div>
              <dt className="text-ink text-sm font-semibold">
                Referencias directas a la página
              </dt>
              <dd className="text-ink-muted mt-0.5 text-sm">
                Abrí el fragmento original del documento desde cada cita para
                validar la información.
              </dd>
            </div>
          </dl>
        </div>

        <p className="text-ink-muted text-xs">
          Asistente de documentación interna para lectura y consulta de archivos
          PDF.
        </p>
      </section>

      <main className="flex flex-col items-center justify-center p-5 sm:p-10">
        <div className="mb-6 flex items-center gap-2.5 lg:hidden">
          <span className="bg-accent flex h-9 w-9 items-center justify-center rounded-xl text-white">
            <BrandMarkIcon className="h-5 w-5" />
          </span>
          <span className="text-ink text-base font-semibold tracking-tight">
            Cuaderno Documental
          </span>
        </div>

        <div className="border-border bg-surface w-full max-w-md rounded-2xl border p-7 shadow-xs sm:p-9">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
