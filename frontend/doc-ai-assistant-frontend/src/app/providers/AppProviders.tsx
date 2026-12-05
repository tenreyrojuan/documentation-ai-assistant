import type { ReactNode } from "react";
import { AuthProvider } from "../../modules/auth/context/AuthProvider";
import type { AuthServicePort } from "../../modules/auth/services/authService";
import { ErrorBoundary } from "../../shared/components/ErrorBoundary";
import { ToastViewport } from "../../shared/components/ToastViewport";
import { ToastProvider } from "../../shared/context/ToastProvider";

export interface AppProvidersProps {
  children: ReactNode;
  authServiceOverride?: AuthServicePort;
}

export function AppProviders({
  children,
  authServiceOverride,
}: AppProvidersProps) {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider service={authServiceOverride}>
          {children}
          <ToastViewport />
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
