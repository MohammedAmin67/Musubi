import { DEFAULT_STORAGE_ALLOCATION_BYTES, STORAGE_CRITICAL_PERCENT, STORAGE_WARNING_PERCENT } from '@musubi/contracts';
import { useEffect, useId, useState } from 'react';
import { DeletionSyncPanel } from '@/components/domain/DeletionSyncPanel';
import { ExclusionList } from '@/components/domain/ExclusionList';
import { FolderPathField } from '@/components/domain/FolderPathField';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { PageHeader } from '@/components/ui/PageHeader';
import { Panel } from '@/components/ui/Panel';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { ErrorState, Skeleton } from '@/components/ui/States';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Switch } from '@/components/ui/Switch';
import { useExclusions } from '@/hooks/useExclusions';
import { useNow } from '@/hooks/useNow';
import { toError } from '@/lib/errors';
import { formatBytes } from '@/lib/format';
import { desktopApi } from '@/services/desktopApi';
import { useDashboard } from '@/state/DashboardProvider';
import { useSettings } from '@/state/SettingsProvider';
import { useToast } from '@/state/ToastProvider';

const GB = 1_000_000_000;
const PRESETS_GB = [5, 10, 25, 50] as const;

function AppAbout() {
  const [text, setText] = useState('');
  useEffect(() => {
    void desktopApi.getAppInfo().then((i) => setText(`Musubi ${i.version} · ${i.platform}`)).catch(() => setText(''));
  }, []);
  return text ? <p className="mt-6 text-xs text-muted">{text}</p> : null;
}

export function SettingsPage() {
  const { status, settings, error, reload, update } = useSettings();
  const dash = useDashboard();
  const exclusions = useExclusions();
  const { notify } = useToast();
  const now = useNow(30_000);
  const backupLabel = useId();

  const [folder, setFolder] = useState('');
  const [folderError, setFolderError] = useState<string | null>(null);
  const [customGb, setCustomGb] = useState('');
  const [allocError, setAllocError] = useState<string | null>(null);

  useEffect(() => {
    if (settings) setFolder(settings.watchFolderPath ?? '');
  }, [settings?.watchFolderPath]); // eslint-disable-line react-hooks/exhaustive-deps

  const header = <PageHeader title="Settings" />;
  if (status === 'loading' && !settings) return <>{header}<div aria-busy="true" aria-label="Loading settings" className="flex flex-col gap-4"><Skeleton className="h-24" /><Skeleton className="h-40" /><Skeleton className="h-48" /></div></>;
  if (status === 'error' || !settings) return <>{header}<ErrorState error={error} onRetry={() => void reload()} title="Couldn’t load settings" /></>;

  const allocationGb = settings.storageAllocationBytes / GB;
  const usedBytes = dash.data?.storage.usedBytes ?? 0;
  const quota = dash.data?.storage.driveQuota;
  const preset = (PRESETS_GB as readonly number[]).includes(allocationGb) ? String(allocationGb) : 'custom';

  const saveFolder = async (): Promise<void> => {
    const v = folder.trim();
    if (!v) return setFolderError('Enter the full path of the folder Musubi should watch.');
    setFolderError(null);
    if (await update({ watchFolderPath: v })) notify('Watch folder saved.');
  };

  const saveCustom = async (): Promise<void> => {
    const gb = Number(customGb);
    if (!Number.isFinite(gb) || gb < 1 || gb > 10_000) return setAllocError('Enter a size between 1 and 10,000 GB.');
    setAllocError(null);
    if (await update({ storageAllocationBytes: Math.round(gb * GB) })) {
      setCustomGb('');
      notify(`Storage allocation set to ${formatBytes(Math.round(gb * GB))}.`);
    }
  };

  return (
    <>
      {header}
      <div className="flex flex-col gap-4">
        <Panel
          title="Backup"
          description="Musubi uploads new files from your watch folder to Google Drive only while this is on."
          actions={
            <div className="flex items-center gap-3">
              <StatusBadge tone={settings.backupEnabled ? 'ok' : 'muted'}>{settings.backupEnabled ? 'On' : 'Off'}</StatusBadge>
              <span id={backupLabel} className="sr-only">Back up new downloads</span>
              <Switch checked={settings.backupEnabled} onChange={(v) => void update({ backupEnabled: v })} labelledBy={backupLabel} />
            </div>
          }
        >
          <p className="text-sm text-muted">Backup is off by default and only this switch controls it. Choosing or changing the watch folder never starts uploads by itself.</p>
        </Panel>

        <Panel title="Watch folder" description="The dedicated Musubi Downloads folder. Set your browser to download into it.">
          <FolderPathField label="Folder path" value={folder} onChange={(v) => { setFolder(v); setFolderError(null); }} error={folderError} />
          <div className="mt-3">
            <Button variant="primary" disabled={folder.trim() === (settings.watchFolderPath ?? '')} onClick={() => void saveFolder()}>Save folder</Button>
          </div>
        </Panel>

        <Panel title="Storage allocation" description={`How much of your Google Drive Musubi may use. The default is ${formatBytes(DEFAULT_STORAGE_ALLOCATION_BYTES)}. Warnings appear at ${STORAGE_WARNING_PERCENT}% and ${STORAGE_CRITICAL_PERCENT}%.`}>
          <SegmentedControl
            ariaLabel="Storage allocation"
            value={preset}
            onChange={(v) => v !== 'custom' && void update({ storageAllocationBytes: Number(v) * GB })}
            options={[...PRESETS_GB.map((g) => ({ value: String(g), label: `${g} GB${g * GB === DEFAULT_STORAGE_ALLOCATION_BYTES ? ' (default)' : ''}` })), { value: 'custom', label: 'Custom' }]}
          />
          <p className="mt-3 text-sm text-muted">Current allocation: <span className="text-fg">{formatBytes(settings.storageAllocationBytes)}</span> · Musubi has used {formatBytes(usedBytes)}</p>
          <div className="mt-3 flex max-w-xs items-start gap-2">
            <div className="flex-1">
              <Field label="Custom size in GB" hideLabel type="number" inputMode="decimal" min={1} value={customGb} onChange={(e) => { setCustomGb(e.target.value); setAllocError(null); }} placeholder="Custom size in GB" error={allocError} />
            </div>
            <Button onClick={() => void saveCustom()}>Set</Button>
          </div>
          {settings.storageAllocationBytes < usedBytes && <Banner tone="warn" className="mt-3" title="Below current usage">The allocation is smaller than what Musubi has already used.</Banner>}
          {quota?.availability === 'available' && settings.storageAllocationBytes > quota.totalBytes && <Banner tone="warn" className="mt-3" title="Larger than your Google account">The allocation is bigger than your Google account’s total storage ({formatBytes(quota.totalBytes)}).</Banner>}
        </Panel>

        <DeletionSyncPanel enabled={settings.deletionSyncEnabled} onChange={(v) => update({ deletionSyncEnabled: v })} />

        <Panel title="Exclusions" description="Files, folders and extensions that Musubi should leave out of your backup. Musubi does not exclude all .exe or .zip files automatically; add an extension here if you want to skip it.">
          {exclusions.status === 'loading' ? (
            <Skeleton className="h-32" />
          ) : exclusions.status === 'error' ? (
            <ErrorState error={exclusions.error} onRetry={() => void exclusions.reload()} title="Couldn’t load exclusions" />
          ) : (
            <ExclusionList
              items={exclusions.items}
              now={now}
              onAdd={async (input) => {
                try {
                  await exclusions.add(input);
                  notify('Exclusion added.');
                } catch (e) {
                  notify(`Couldn’t add the exclusion. ${toError(e).message}`, 'danger');
                }
              }}
              onRemove={async (e) => {
                try {
                  await exclusions.remove(e.id);
                } catch (err) {
                  notify(`Couldn’t remove the exclusion. ${toError(err).message}`, 'danger');
                }
              }}
              onToggle={async (e, enabled) => {
                try {
                  await exclusions.setEnabled(e.id, enabled);
                } catch (err) {
                  notify(`Couldn’t update the exclusion. ${toError(err).message}`, 'danger');
                }
              }}
            />
          )}
        </Panel>
        <AppAbout />
      </div>
    </>
  );
}
