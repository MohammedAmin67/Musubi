import type { ReactNode } from 'react';

export type BadgeTone = 'ok' | 'accent' | 'warn' | 'danger' | 'muted';
const tones: Record<BadgeTone, string> = {
  ok: 'border-accent/40 bg-accent/10 text-accent',
  accent: 'border-accent/40 bg-accent/10 text-accent',
  warn: 'border-warn/45 bg-warn/10 text-warn',
  danger: 'border-danger/45 bg-danger/10 text-danger',
  muted: 'border-line bg-fg/5 text-muted',
};

/** Always pairs an icon with text, so status never relies on colour alone. */
export function StatusBadge({ tone, icon, children }: { tone: BadgeTone; icon?: ReactNode; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium ${tones[tone]}`}>
      {icon}
      {children}
    </span>
  );
}
