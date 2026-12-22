import type { ReactNode } from 'react';

/** The h1 is focusable so the shell can move focus here after route changes. */
export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-6 flex items-end justify-between gap-4">
      <div>
        <h1 tabIndex={-1} data-page-heading className="font-display text-3xl font-medium tracking-tight outline-none">
          {title}
        </h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {actions}
    </header>
  );
}
