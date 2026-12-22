import type { ReactNode } from 'react';
import { useId } from 'react';

interface PanelProps {
  title?: string;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function Panel({ title, description, actions, children, className = '' }: PanelProps) {
  const id = useId();
  return (
    <section aria-labelledby={title ? id : undefined} className={`rounded-xl border border-line bg-surface/60 p-5 ${className}`}>
      {(title || actions) && (
        <header className="mb-4 flex items-start justify-between gap-4">
          <div>
            {title && (
              <h2 id={id} className="text-base font-medium">
                {title}
              </h2>
            )}
            {description && <p className="mt-1 text-sm text-muted">{description}</p>}
          </div>
          {actions}
        </header>
      )}
      {children}
    </section>
  );
}
