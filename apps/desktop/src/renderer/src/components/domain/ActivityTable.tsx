import type { UploadActivity } from '@musubi/contracts';
import { FileText } from 'lucide-react';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { absoluteTime, countdownTo, formatBytes, relativeTime } from '@/lib/format';
import { uploadStatusMeta } from './statusMeta';

function Progress({ u }: { u: UploadActivity }) {
  if (u.status === 'completed') return <span className="text-xs text-muted">100%</span>;
  const pct = u.totalBytes > 0 ? (u.transferredBytes / u.totalBytes) * 100 : 0;
  const tone = u.status === 'failed' ? 'danger' : u.status === 'retrying' ? 'warn' : u.status === 'uploading' ? 'accent' : 'muted';
  return (
    <div className="flex items-center gap-2">
      <ProgressBar value={pct} tone={tone} label={`${u.fileName} upload progress`} className="flex-1" />
      <span className="w-9 text-right text-xs tabular-nums text-muted">{Math.round(pct)}%</span>
    </div>
  );
}

function Detail({ u, now }: { u: UploadActivity; now: number }) {
  if (u.status === 'retrying') {
    const left = u.nextRetryAt ? countdownTo(u.nextRetryAt, now) : null;
    return (
      <p className="mt-0.5 text-xs text-warn">
        Retry {u.retryCount}
        {left ? ` · next attempt in ${left}` : ' · retrying now'}
        {u.message ? ` · ${u.message}` : ''}
      </p>
    );
  }
  if (u.status === 'failed') {
    return (
      <p className="mt-0.5 text-xs text-danger">
        {u.message ?? 'The upload failed.'}
        {u.retryCount > 0 ? ` (${u.retryCount} ${u.retryCount === 1 ? 'retry' : 'retries'})` : ''}
      </p>
    );
  }
  return u.message ? <p className="mt-0.5 text-xs text-muted">{u.message}</p> : null;
}

export function ActivityTable({ uploads, now }: { uploads: readonly UploadActivity[]; now: number }) {
  return (
    <div className="overflow-hidden rounded-xl border border-line">
      <table className="w-full table-fixed border-collapse text-sm">
        <caption className="sr-only">Recent uploads</caption>
        <thead className="bg-surface/80 text-left text-xs text-muted">
          <tr>
            <th scope="col" className="w-[38%] px-4 py-2.5 font-medium">File</th>
            <th scope="col" className="w-[10%] px-2 py-2.5 font-medium">Size</th>
            <th scope="col" className="w-[22%] px-2 py-2.5 font-medium">Progress</th>
            <th scope="col" className="w-[15%] px-2 py-2.5 font-medium">Status</th>
            <th scope="col" className="w-[15%] px-4 py-2.5 font-medium">Updated</th>
          </tr>
        </thead>
        <tbody>
          {uploads.map((u) => {
            const meta = uploadStatusMeta(u.status);
            return (
              <tr key={u.id} className="border-t border-line align-top">
                <td className="px-4 py-3">
                  <div className="flex items-start gap-2.5">
                    <FileText size={16} strokeWidth={1.25} className="mt-0.5 shrink-0 text-accent" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="selectable truncate" title={u.fileName}>{u.fileName}</p>
                      <Detail u={u} now={now} />
                    </div>
                  </div>
                </td>
                <td className="px-2 py-3 tabular-nums text-muted">{formatBytes(u.totalBytes)}</td>
                <td className="px-2 py-3"><Progress u={u} /></td>
                <td className="px-2 py-3"><StatusBadge tone={meta.tone} icon={meta.icon}>{meta.label}</StatusBadge></td>
                <td className="px-4 py-3 text-muted"><time dateTime={u.updatedAt} title={absoluteTime(u.updatedAt)}>{relativeTime(u.updatedAt, now)}</time></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Compact list used on the Overview. */
export function ActivityList({ uploads, now }: { uploads: readonly UploadActivity[]; now: number }) {
  return (
    <ul className="divide-y divide-line">
      {uploads.map((u) => {
        const meta = uploadStatusMeta(u.status);
        return (
          <li key={u.id} className="flex items-center gap-3 py-2.5">
            <FileText size={16} strokeWidth={1.25} className="shrink-0 text-accent" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="selectable truncate text-sm" title={u.fileName}>{u.fileName}</p>
              <p className="text-xs text-muted">
                {formatBytes(u.totalBytes)} · <time dateTime={u.updatedAt} title={absoluteTime(u.updatedAt)}>{relativeTime(u.updatedAt, now)}</time>
              </p>
            </div>
            <StatusBadge tone={meta.tone} icon={meta.icon}>{meta.label}</StatusBadge>
          </li>
        );
      })}
    </ul>
  );
}
