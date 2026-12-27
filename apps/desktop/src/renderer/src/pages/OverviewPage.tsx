import { CloudUpload, RefreshCw } from 'lucide-react';
import { ActivityList } from '@/components/domain/ActivityTable';
import { DriveStatus } from '@/components/domain/DriveStatus';
import { StorageMeter } from '@/components/domain/StorageMeter';
import { UploadSummary } from '@/components/domain/UploadSummary';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/PageHeader';
import { Panel } from '@/components/ui/Panel';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/States';
import { navigate } from '@/hooks/useRoute';
import { useNow } from '@/hooks/useNow';
import { formatCount, relativeTime } from '@/lib/format';
import { useDashboard } from '@/state/DashboardProvider';
import { useSettings } from '@/state/SettingsProvider';

function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading overview" className="grid grid-cols-3 gap-4">
      <Skeleton className="h-40" />
      <Skeleton className="h-40" />
      <Skeleton className="h-40" />
      <Skeleton className="col-span-3 h-28" />
      <Skeleton className="col-span-3 h-64" />
    </div>
  );
}

export function OverviewPage() {
  const dash = useDashboard();
  const { settings } = useSettings();
  const now = useNow(15_000);
  const { data } = dash;

  const header = (
    <PageHeader
      title="Overview"
      subtitle={dash.updatedAt ? `Updated ${relativeTime(new Date(dash.updatedAt).toISOString(), now)}` : undefined}
      actions={
        <Button onClick={() => void dash.refresh()} loading={dash.refreshing} icon={<RefreshCw size={15} />}>
          Refresh
        </Button>
      }
    />
  );

  if (dash.status === 'loading') return <>{header}<Loading /></>;
  if (dash.status === 'error' || !data) return <>{header}<ErrorState error={dash.error} onRetry={() => void dash.refresh()} title="Couldn’t load the overview" /></>;

  const recent = data.recentUploads.slice(0, 6);

  return (
    <>
      {header}
      <div className="flex flex-col gap-4">
        {dash.error && (
          <Banner tone="warn" title="Couldn’t refresh just now" action={<Button onClick={() => void dash.refresh()}>Retry</Button>}>
            Showing the last information Musubi received.
          </Banner>
        )}
        {settings && !settings.backupEnabled && (
          <Banner tone="info" title="Backup is off" action={<Button onClick={() => navigate('/settings')}>Open Settings</Button>}>
            Musubi isn’t uploading anything. Turn on backup in Settings when you’re ready.
          </Banner>
        )}

        <div className="grid grid-cols-3 gap-4 max-[1099px]:grid-cols-1">
          <DriveStatus connection={data.driveConnection} now={now} refreshDashboard={dash.refresh} />
          <Panel title="Files backed up">
            <p className="text-5xl font-medium tabular-nums">{formatCount(data.summary.filesBackedUp)}</p>
            <p className="mt-2 text-sm text-muted">
              {data.summary.filesBackedUp === 0 ? 'Nothing has been backed up yet.' : 'Files Musubi has uploaded to Google Drive.'}
            </p>
          </Panel>
          <StorageMeter storage={data.storage} />
        </div>

        <UploadSummary counts={data.summary.uploads} />

        <Panel title="Recent activity" actions={recent.length > 0 ? <Button variant="ghost" onClick={() => navigate('/activity')}>View all</Button> : undefined}>
          {recent.length === 0 ? (
            <EmptyState icon={<CloudUpload size={30} strokeWidth={1.25} />} title="No uploads yet">
              Files you download into your Musubi Downloads folder will appear here once backup is on and Google Drive is connected.
            </EmptyState>
          ) : (
            <ActivityList uploads={recent} now={now} />
          )}
        </Panel>
      </div>
    </>
  );
}
