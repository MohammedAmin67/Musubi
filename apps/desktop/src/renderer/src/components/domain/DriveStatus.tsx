import type { DriveConnection } from '@musubi/contracts';
import { Cloud, CloudOff, Loader2, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Panel } from '@/components/ui/Panel';
import { StatusBadge, type BadgeTone } from '@/components/ui/StatusBadge';
import { relativeTime } from '@/lib/format';
import { DRIVE_STATE_LABEL } from './statusMeta';

const COPY: Record<DriveConnection['state'], string> = {
  connected: 'Musubi can reach your Google Drive.',
  disconnected: 'Connect Google Drive to start backing up your downloads.',
  connecting: 'Connecting to Google Drive…',
  'reauth-required': 'Google needs you to sign in again before Musubi can upload.',
  error: 'Musubi couldn’t reach Google Drive.',
};

export function DriveStatus({ connection, now }: { connection: DriveConnection; now: number }) {
  const tone: BadgeTone = connection.state === 'connected' ? 'ok' : connection.state === 'connecting' ? 'accent' : connection.state === 'disconnected' ? 'muted' : connection.state === 'error' ? 'danger' : 'warn';
  const Icon = connection.state === 'connected' ? Cloud : connection.state === 'disconnected' ? CloudOff : connection.state === 'connecting' ? Loader2 : TriangleAlert;
  const needsAction = connection.state === 'disconnected' || connection.state === 'reauth-required' || connection.state === 'error';

  return (
    <Panel title="Google Drive">
      <div className="flex items-center gap-3">
        <Icon size={28} strokeWidth={1.25} className={`${connection.state === 'connecting' ? 'animate-spin' : ''} text-accent`} aria-hidden="true" />
        <StatusBadge tone={tone}>{DRIVE_STATE_LABEL[connection.state]}</StatusBadge>
      </div>
      <p className="mt-3 text-sm text-muted">{COPY[connection.state]}</p>
      {connection.lastCheckedAt && <p className="mt-1 text-xs text-muted">Last checked {relativeTime(connection.lastCheckedAt, now)}</p>}
      {needsAction && (
        <div className="mt-4">
          <Button disabled>{connection.state === 'disconnected' ? 'Connect Google Drive' : 'Reconnect'}</Button>
          <p className="mt-2 text-xs text-muted">Connecting from this screen isn’t available in this build yet.</p>
        </div>
      )}
    </Panel>
  );
}
