import type { InputHTMLAttributes } from "react";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  id: string;
  errorMessage?: string | null;
}

export function Input({
  label,
  id,
  errorMessage = null,
  className = "",
  ...rest
}: InputProps) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={id}
        className="block text-xs font-semibold tracking-wide text-slate-700"
      >
        {label}
      </label>
      <input
        id={id}
        aria-invalid={errorMessage ? "true" : undefined}
        className={`w-full rounded-lg border bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:ring-2 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 ${
          errorMessage
            ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/20"
            : "border-slate-300 focus:border-indigo-500 focus:ring-indigo-500/20"
        } ${className}`}
        {...rest}
      />
      {errorMessage && <p className="text-xs text-rose-600">{errorMessage}</p>}
    </div>
  );
}
