export interface SkeletonBlockProps {
  className?: string;
  label?: string;
}

export function SkeletonBlock({
  className = "h-12 w-full",
  label = "Cargando contenido",
}: SkeletonBlockProps) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={label}
      className={`bg-border/60 animate-pulse rounded-xl ${className}`}
    />
  );
}
