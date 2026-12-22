import { Check, Cloud, FileText, Gamepad2, Monitor } from 'lucide-react';

/**
 * Small illustrative visuals for the Features rows. Sample values only.
 * Animation hooks (read by animations/features.ts):
 *   data-v-scale  grows from the left   data-v-in  fades in   data-v-draw  stroke draws
 *   data-v-thumb  toggle thumb slides
 */
const line = 'block h-px flex-1 origin-left bg-accent';

export function BackupVisual() {
  const rows = ['report.pdf', 'wallpaper.jpg', 'Setup_x64.exe'];
  return (
    <ul className="space-y-4 text-sm">
      {rows.map((name) => (
        <li key={name} className="flex items-center gap-3">
          <FileText size={16} strokeWidth={1.25} className="shrink-0 text-accent" />
          <span className="w-32 shrink-0">{name}</span>
          <span data-v-scale className={line} />
          <Check data-v-in size={16} strokeWidth={1.5} className="shrink-0 text-accent" />
        </li>
      ))}
    </ul>
  );
}

export function StorageVisual() {
  return (
    <div className="text-sm">
      <div className="flex items-baseline justify-between">
        <span className="text-muted">Backup storage</span>
        <span className="tabular-nums">3.2 GB of 10 GB</span>
      </div>
      <span className="mt-3 block h-1.5 w-full overflow-hidden rounded-full bg-line">
        <span data-v-scale className="block h-full w-[32%] origin-left rounded-full bg-accent" />
      </span>
      <p className="mt-3 text-xs text-muted">Sample values</p>
    </div>
  );
}

export function GamesVisual() {
  return (
    <ul className="space-y-3 text-sm">
      <li data-v-in className="flex items-center justify-between rounded-lg border border-line px-4 py-3">
        <span className="flex items-center gap-3">
          <Gamepad2 size={16} strokeWidth={1.25} className="text-muted" /> Game downloads
        </span>
        <span className="text-muted">Excluded</span>
      </li>
      <li data-v-in className="flex items-center justify-between rounded-lg border border-line px-4 py-3">
        <span className="flex items-center gap-3">
          <FileText size={16} strokeWidth={1.25} className="text-accent" /> Everything else
        </span>
        <span className="text-accent">Backed up</span>
      </li>
    </ul>
  );
}

export function DeletionVisual() {
  return (
    <div className="flex items-center justify-between gap-6 rounded-lg border border-line px-4 py-4 text-sm">
      <span>Also remove the Drive copy when I delete a file</span>
      <span className="relative block h-5 w-11 shrink-0 rounded-full border border-line">
        <span data-v-thumb className="absolute left-0.5 top-0.5 h-3.5 w-3.5 rounded-full bg-fg" />
      </span>
    </div>
  );
}

export function RecoveryVisual() {
  const node = 'flex flex-col items-center gap-2 text-xs text-muted';
  return (
    <div className="flex items-center gap-3">
      <span data-v-in className={node}>
        <Monitor size={30} strokeWidth={0.9} /> Before reset
      </span>
      <span data-v-scale className={line} />
      <span data-v-in className={`${node} text-accent`}>
        <Cloud size={34} strokeWidth={0.9} /> Google Drive
      </span>
      <span data-v-scale className={line} />
      <span data-v-in className={node}>
        <Monitor size={30} strokeWidth={0.9} className="text-fg" /> After reset
      </span>
    </div>
  );
}
