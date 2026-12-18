import type { InputHTMLAttributes } from "react";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  id: string;
  helperText?: string;
  errorMessage?: string | null;
}

export function Input({
  label,
  id,
  helperText,
  errorMessage = null,
  className = "",
  ...rest
}: InputProps) {
  const errorId = `${id}-error`;
  const helperId = `${id}-helper`;

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-ink block text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={errorMessage ? "true" : undefined}
        aria-describedby={
          errorMessage ? errorId : helperText ? helperId : undefined
        }
        className={`bg-surface text-ink placeholder:text-ink-muted/75 disabled:bg-surface-subtle disabled:text-ink-muted min-h-11 w-full rounded-xl border px-3.5 py-2.5 text-sm transition-colors duration-150 focus:outline-none ${
          errorMessage
            ? "border-danger focus:border-danger focus:ring-danger/20 focus:ring-2"
            : "border-border hover:border-border-strong focus:border-accent focus:ring-accent/20 focus:ring-2"
        } ${className}`}
        {...rest}
      />
      {errorMessage ? (
        <p
          id={errorId}
          role="alert"
          className="text-danger text-xs font-medium"
        >
          {errorMessage}
        </p>
      ) : helperText ? (
        <p id={helperId} className="text-ink-muted text-xs">
          {helperText}
        </p>
      ) : null}
    </div>
  );
}
