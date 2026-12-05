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
      className={`animate-pulse rounded-lg bg-slate-200/80 ${className}`}
    />
  );
}
