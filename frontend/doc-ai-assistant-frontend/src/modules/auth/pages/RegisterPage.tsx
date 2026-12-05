import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AppRequestError } from "../../../shared/api/errors";
import { Button } from "../../../shared/components/Button";
import { ErrorBanner } from "../../../shared/components/ErrorBanner";
import { Input } from "../../../shared/components/Input";
import { hasNonWhitespaceText } from "../../../shared/utils/formatters";
import { useAuth } from "../hooks/useAuth";

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!hasNonWhitespaceText(fullName) || fullName.length < 2) {
      setError("Ingresá tu nombre completo (mínimo 2 caracteres).");
      return;
    }
    if (password.length < 8) {
      setError("La contraseña debe tener al menos 8 caracteres.");
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      await register({ email, full_name: fullName, password });
      void navigate("/", { replace: true });
    } catch (err) {
      if (err instanceof AppRequestError) {
        setError(err.detail);
      } else {
        setError("No se pudo registrar la cuenta. Intentá nuevamente.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Crear cuenta</h2>
        <p className="mt-1 text-sm text-slate-500">
          Configurá tu espacio aislado para indexar documentación interna.
        </p>
      </div>

      {error && (
        <ErrorBanner message={error} onDismiss={() => setError(null)} />
      )}

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <Input
          id="register-fullname"
          label="Nombre completo"
          type="text"
          autoComplete="name"
          required
          minLength={2}
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          placeholder="Ada Lovelace"
          disabled={isSubmitting}
        />

        <Input
          id="register-email"
          label="Email corporativo"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="ada@empresa.com"
          disabled={isSubmitting}
        />

        <Input
          id="register-password"
          label="Contraseña (mínimo 8 caracteres)"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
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
          {isSubmitting ? "Creando cuenta..." : "Crear cuenta"}
        </Button>
      </form>

      <p className="text-center text-xs text-slate-600">
        ¿Ya tenés una cuenta?{" "}
        <Link
          to="/login"
          className="font-semibold text-indigo-600 hover:text-indigo-500"
        >
          Iniciar sesión
        </Link>
      </p>
    </div>
  );
}
