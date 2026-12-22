import type { UploadCountSummary } from '@musubi/contracts';
import { formatCount } from '@/lib/format';
import { navigate } from '@/hooks/useRoute';
import { Panel } from '@/components/ui/Panel';

const ITEMS = [
  { key: 'queued', label: 'Queued', dot: 'bg-muted' },
  { key: 'uploading', label: 'Uploading', dot: 'bg-accent' },
  { key: 'retrying', label: 'Retrying', dot: 'bg-warn' },
  { key: 'failed', label: 'Failed', dot: 'bg-danger' },
  { key: 'completed', label: 'Completed', dot: 'bg-accent/60' },
] as const;

export function UploadSummary({ counts }: { counts: UploadCountSummary }) {
  return (
    <Panel title="Uploads">
      <ul className="grid grid-cols-5 gap-3">
        {ITEMS.map((i) => (
          <li key={i.key}>
            <button
              type="button"
              onClick={() => navigate('/activity', { params: { status: i.key } })}
              className="w-full rounded-lg border border-line px-3 py-3 text-left transition-colors hover:bg-fg/5"
              aria-label={`${formatCount(counts[i.key])} ${i.label.toLowerCase()}. View in Activity`}
            >
              <span className="flex items-center gap-2 text-xs text-muted">
                <span aria-hidden="true" className={`h-2 w-2 rounded-full ${i.dot}`} />
                {i.label}
              </span>
              <span className="mt-1 block text-2xl font-medium tabular-nums">{formatCount(counts[i.key])}</span>
            </button>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
