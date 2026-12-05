import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AppRequestError } from "../../../shared/api/errors";
import { Button } from "../../../shared/components/Button";
import { ErrorBanner } from "../../../shared/components/ErrorBanner";
import { Input } from "../../../shared/components/Input";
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
      setError("Ingresá tu email corporativo y contraseña.");
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      await login({ email, password });
      void navigate(redirectTarget, { replace: true });
    } catch (err) {
      if (err instanceof AppRequestError) {
        setError(err.detail);
      } else {
        setError("No se pudo iniciar sesión. Intentá nuevamente.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Iniciar sesión</h2>
        <p className="mt-1 text-sm text-slate-500">
          Accedé a tu biblioteca privada de documentos PDF y consultas RAG.
        </p>
      </div>

      {error && (
        <ErrorBanner message={error} onDismiss={() => setError(null)} />
      )}

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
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
          placeholder="••••••••"
          disabled={isSubmitting}
        />

        <Button
          type="submit"
          variant="primary"
          className="w-full"
          disabled={isSubmitting}
        >
          {isSubmitting ? "Ingresando..." : "Ingresar"}
        </Button>
      </form>

      <p className="text-center text-xs text-slate-600">
        ¿Todavía no tenés cuenta?{" "}
        <Link
          to="/register"
          className="font-semibold text-indigo-600 hover:text-indigo-500"
        >
          Crear cuenta
        </Link>
      </p>
    </div>
  );
}
