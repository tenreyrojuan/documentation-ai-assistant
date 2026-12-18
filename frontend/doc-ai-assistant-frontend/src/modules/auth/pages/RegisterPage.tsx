import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "../../../shared/components/Button";
import { ErrorBanner } from "../../../shared/components/ErrorBanner";
import { Input } from "../../../shared/components/Input";
import { toFriendlyErrorMessage } from "../../../shared/utils/errorMessages";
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
      setError("Ingresá tu nombre completo con al menos 2 caracteres.");
      return;
    }
    if (!hasNonWhitespaceText(email) || !email.includes("@")) {
      setError("Ingresá una dirección de email corporativo válida.");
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
      setError(
        toFriendlyErrorMessage(
          err,
          "No se pudo crear la cuenta. Revisá los datos e intentá nuevamente."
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
          Crear cuenta
        </h2>
        <p className="text-ink-muted mt-1.5 text-sm leading-relaxed">
          Configurá tu espacio privado para organizar y consultar tus archivos
          PDF.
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
          id="register-fullname"
          label="Nombre completo"
          type="text"
          autoComplete="name"
          required
          minLength={2}
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          placeholder="Tu nombre y apellido"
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
          placeholder="nombre@empresa.com"
          disabled={isSubmitting}
        />

        <Input
          id="register-password"
          label="Contraseña"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Mínimo 8 caracteres"
          helperText="Usá al menos 8 caracteres combinando letras y números."
          disabled={isSubmitting}
        />

        <Button
          type="submit"
          variant="primary"
          className="mt-2 w-full"
          disabled={isSubmitting}
        >
          {isSubmitting ? "Creando cuenta..." : "Crear cuenta"}
        </Button>
      </form>

      <p className="border-border text-ink-muted border-t pt-5 text-center text-sm">
        ¿Ya tenés una cuenta?{" "}
        <Link
          to="/login"
          className="text-accent hover:text-accent-hover font-semibold underline-offset-2 hover:underline"
        >
          Iniciar sesión
        </Link>
      </p>
    </div>
  );
}
