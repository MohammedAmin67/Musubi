import { CircleAlert, FlaskConical, Info, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';

export type BannerTone = 'info' | 'preview' | 'warn' | 'danger';

const styles: Record<BannerTone, { box: string; Icon: typeof Info }> = {
  info: { box: 'border-line bg-surface/70', Icon: Info },
  preview: { box: 'border-accent/35 bg-accent/10', Icon: FlaskConical },
  warn: { box: 'border-warn/45 bg-warn/10', Icon: TriangleAlert },
  danger: { box: 'border-danger/45 bg-danger/10', Icon: CircleAlert },
};

interface BannerProps {
  tone?: BannerTone;
  title?: string;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function Banner({ tone = 'info', title, children, action, className = '' }: BannerProps) {
  const { box, Icon } = styles[tone];
  return (
    <div role={tone === 'danger' ? 'alert' : 'status'} className={`flex items-start gap-3 rounded-lg border px-4 py-3 text-sm ${box} ${className}`}>
      <Icon size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {title && <p className="font-medium">{title}</p>}
        {children && <div className={title ? 'mt-0.5 text-muted' : ''}>{children}</div>}
      </div>
      {action}
    </div>
  );
}
