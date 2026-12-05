import type { ReactNode } from "react";

export interface EmptyStateCardProps {
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyStateCard({
  title,
  description,
  action,
}: EmptyStateCardProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-6 py-8 text-center">
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-indigo-100 text-sm font-semibold text-indigo-700">
        PDF
      </div>
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-600">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
