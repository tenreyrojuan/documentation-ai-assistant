import type { ReactNode } from "react";
import { DocumentIcon } from "./Icons";

export interface EmptyStateCardProps {
  title: string;
  description: string;
  icon?: ReactNode;
  action?: ReactNode;
}

export function EmptyStateCard({
  title,
  description,
  icon,
  action,
}: EmptyStateCardProps) {
  return (
    <div className="border-border-strong bg-surface-subtle flex flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-8 text-center">
      <div className="border-border bg-surface text-accent mb-3 flex h-11 w-11 items-center justify-center rounded-xl border">
        {icon ?? <DocumentIcon className="h-5 w-5" />}
      </div>
      <h3 className="text-ink text-base font-semibold">{title}</h3>
      <p className="text-ink-muted mt-1.5 max-w-md text-sm leading-relaxed">
        {description}
      </p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
