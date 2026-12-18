import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Button } from "../../../shared/components/Button";
import { ErrorBanner } from "../../../shared/components/ErrorBanner";
import { Input } from "../../../shared/components/Input";
import { toFriendlyErrorMessage } from "../../../shared/utils/errorMessages";
import { hasNonWhitespaceText } from "../../../shared/utils/formatters";
import { useAuth } from "../hooks/useAuth";

interface LocationState {
  from?: { pathname: string };
}

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const state = location.state as LocationState | null;
  const redirectTarget = state?.from?.pathname ?? "/";

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!hasNonWhitespaceText(email) || !hasNonWhitespaceText(password)) {
      setError("Completá tu email corporativo y tu contraseña para ingresar.");
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      await login({ email, password });
      void navigate(redirectTarget, { replace: true });
    } catch (err) {
      setError(
        toFriendlyErrorMessage(
          err,
          "No se pudo iniciar sesión. Revisá tus datos e intentá nuevamente."
        )
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-ink text-2xl font-bold tracking-tight">
          Iniciar sesión
        </h2>
        <p className="text-ink-muted mt-1.5 text-sm leading-relaxed">
          Ingresá a tu biblioteca privada de documentos y conversaciones.
        </p>
      </div>

      {error && (
        <ErrorBanner message={error} onDismiss={() => setError(null)} />
      )}

      <form
        onSubmit={(e) => void handleSubmit(e)}
        noValidate
        className="space-y-4"
      >
        <Input
          id="login-email"
          label="Email corporativo"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="nombre@empresa.com"
          disabled={isSubmitting}
        />

        <Input
          id="login-password"
          label="Contraseña"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Ingresá tu contraseña"
          disabled={isSubmitting}
        />

        <Button
          type="submit"
          variant="primary"
          className="mt-2 w-full"
          disabled={isSubmitting}
        >
          {isSubmitting ? "Ingresando..." : "Ingresar"}
        </Button>
      </form>

      <p className="border-border text-ink-muted border-t pt-5 text-center text-sm">
        ¿Todavía no tenés cuenta?{" "}
        <Link
          to="/register"
          className="text-accent hover:text-accent-hover font-semibold underline-offset-2 hover:underline"
        >
          Crear cuenta
        </Link>
      </p>
    </div>
  );
}
