import type { ButtonHTMLAttributes, ReactNode, Ref } from "react";

const VARIANT_CLASSES = {
  primary:
    "bg-accent text-white hover:bg-accent-hover active:bg-accent-hover border border-transparent disabled:bg-border disabled:text-ink-muted",
  secondary:
    "bg-surface text-ink hover:bg-surface-hover active:bg-canvas border border-border hover:border-border-strong disabled:opacity-50",
  ghost:
    "bg-transparent text-ink-secondary hover:bg-surface-hover hover:text-ink active:bg-canvas border border-transparent disabled:opacity-45",
  danger:
    "bg-danger text-white hover:bg-danger-hover active:bg-danger-hover border border-transparent disabled:opacity-50",
  dangerGhost:
    "bg-transparent text-danger hover:bg-danger-soft active:bg-danger-soft border border-transparent hover:border-danger-border disabled:opacity-45",
} as const;

const SIZE_CLASSES = {
  sm: "min-h-9 px-3 py-1.5 text-xs sm:min-h-8",
  md: "min-h-11 px-4 py-2 text-sm sm:min-h-10",
  icon: "h-10 w-10 p-0 sm:h-9 sm:w-9",
} as const;

export type ButtonVariant = keyof typeof VARIANT_CLASSES;
export type ButtonSize = keyof typeof SIZE_CLASSES;

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  ref?: Ref<HTMLButtonElement>;
  variant?: ButtonVariant;
  size?: ButtonSize;
  children: ReactNode;
}

export function Button({
  ref,
  variant = "primary",
  size = "md",
  className = "",
  type = "button",
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      ref={ref}
      type={type}
      className={`inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors duration-150 ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
