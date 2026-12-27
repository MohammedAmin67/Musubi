import type { DriveConnection } from '@musubi/contracts';
import { Cloud, CloudOff, Loader2, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Panel } from '@/components/ui/Panel';
import { StatusBadge, type BadgeTone } from '@/components/ui/StatusBadge';
import { relativeTime } from '@/lib/format';
import { useGoogleDriveConnection } from '@/hooks/useGoogleDriveConnection';
import { DRIVE_STATE_LABEL } from './statusMeta';

const COPY: Record<DriveConnection['state'], string> = {
  connected: 'Musubi can reach your Google Drive.',
  disconnected: 'Connect Google Drive to start backing up your downloads.',
  connecting: 'Connecting to Google Drive…',
  'reauth-required': 'Google needs you to sign in again before Musubi can upload.',
  error: 'Musubi couldn’t reach Google Drive.',
};

export function DriveStatus({
  connection: dashboardConnection,
  now,
  refreshDashboard,
}: {
  connection: DriveConnection;
  now: number;
  refreshDashboard: () => Promise<void>;
}) {
  const { connection, action, error, connect, cancel, disconnect } = useGoogleDriveConnection({
    initialConnection: dashboardConnection,
    refreshDashboard,
  });
  const current = connection ?? dashboardConnection;
  const tone: BadgeTone = current.state === 'connected' ? 'ok' : current.state === 'connecting' ? 'accent' : current.state === 'disconnected' ? 'muted' : current.state === 'error' ? 'danger' : 'warn';
  const Icon = current.state === 'connected' ? Cloud : current.state === 'disconnected' ? CloudOff : current.state === 'connecting' ? Loader2 : TriangleAlert;
  const needsAction = current.state === 'disconnected' || current.state === 'reauth-required' || current.state === 'error';
  const disabled = action !== null;

  return (
    <Panel title="Google Drive">
      <div className="flex items-center gap-3">
        <Icon size={28} strokeWidth={1.25} className={`${current.state === 'connecting' ? 'animate-spin' : ''} text-accent`} aria-hidden="true" />
        <StatusBadge tone={tone}>{DRIVE_STATE_LABEL[current.state]}</StatusBadge>
      </div>
      <p className="mt-3 text-sm text-muted">{COPY[current.state]}</p>
      {current.lastCheckedAt && <p className="mt-1 text-xs text-muted">Last checked {relativeTime(current.lastCheckedAt, now)}</p>}
      {error && <p className="mt-2 text-sm text-danger" role="alert">{error.message}</p>}
      {(needsAction || current.state === 'connecting' || current.state === 'connected') && (
        <div className="mt-4 flex flex-wrap gap-2">
          {current.state === 'connecting' ? (
            <Button onClick={() => void cancel()} loading={action === 'cancel'} disabled={action === 'cancel' || action === 'disconnect'}>Cancel sign-in</Button>
          ) : current.state === 'connected' ? (
            <Button variant="danger" onClick={() => void disconnect()} loading={action === 'disconnect'} disabled={disabled}>Disconnect</Button>
          ) : (
            <Button variant="primary" onClick={() => void connect()} loading={action === 'connect'} disabled={disabled}>
              {current.state === 'disconnected' ? 'Connect Google Drive' : 'Reconnect'}
            </Button>
          )}
        </div>
      )}
    </Panel>
  );
}
