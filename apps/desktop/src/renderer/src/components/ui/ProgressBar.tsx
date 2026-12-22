export type BarTone = 'accent' | 'warn' | 'danger' | 'muted';
const tones: Record<BarTone, string> = { accent: 'bg-accent', warn: 'bg-warn', danger: 'bg-danger', muted: 'bg-muted' };

interface ProgressBarProps {
  /** 0 to 100 */
  value: number;
  label: string;
  tone?: BarTone;
  /** Percent positions drawn as tick marks, e.g. the 80 and 95 storage thresholds. */
  markers?: readonly number[];
  className?: string;
}

export function ProgressBar({ value, label, tone = 'accent', markers, className = '' }: ProgressBarProps) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v)} className={`relative h-1.5 w-full rounded-full bg-fg/10 ${className}`}>
      <div className={`h-full rounded-full transition-[width] duration-500 ${tones[tone]}`} style={{ width: `${v}%` }} />
      {markers?.map((m) => (
        <span key={m} aria-hidden="true" className="absolute -top-1 h-3.5 w-px bg-fg/30" style={{ left: `${m}%` }} />
      ))}
    </div>
  );
}
