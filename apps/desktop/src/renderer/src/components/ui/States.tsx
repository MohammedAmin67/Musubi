import { TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { toUserError } from '@/lib/errors';
import { Button } from './Button';

export function EmptyState({ icon, title, children, action }: { icon: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <div className="mb-4 text-muted" aria-hidden="true">
        {icon}
      </div>
      <h3 className="font-display text-xl font-medium">{title}</h3>
      {children && <p className="mt-2 max-w-sm text-sm text-muted">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry, title }: { error: unknown; onRetry?: () => void; title?: string }) {
  const user = toUserError(error);
  return (
    <div role="alert" className="flex flex-col items-center px-6 py-12 text-center">
      <TriangleAlert size={28} className="mb-4 text-danger" aria-hidden="true" />
      <h3 className="font-display text-xl font-medium">{title ?? user.title}</h3>
      <p className="mt-2 max-w-sm text-sm text-muted">Musubi couldn’t load this. You can try again.</p>
      {onRetry && (
        <Button className="mt-5" onClick={onRetry}>
          Try again
        </Button>
      )}
      <details className="mt-5 max-w-md text-left text-xs text-muted">
        <summary>Technical details</summary>
        <pre className="selectable mt-2 whitespace-pre-wrap break-words">{user.detail}</pre>
      </details>
    </div>
  );
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div aria-hidden="true" className={`animate-pulse rounded-md bg-fg/10 ${className}`} />;
}
