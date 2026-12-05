import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../modules/auth/hooks/useAuth";
import { SkeletonBlock } from "../../shared/components/SkeletonBlock";

export function ProtectedRoute() {
  const { isAuthenticated, isHydrating } = useAuth();
  const location = useLocation();

  if (isHydrating) {
    return (
      <div className="flex h-dvh flex-col items-center justify-center gap-3 bg-slate-50 p-6">
        <SkeletonBlock
          className="h-10 w-64"
          label="Restaurando sesión de usuario"
        />
        <SkeletonBlock
          className="h-4 w-48"
          label="Cargando espacio de trabajo"
        />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <Outlet />;
}
