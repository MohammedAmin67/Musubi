import { ArrowRight, Cloud, FolderOpen, Globe } from 'lucide-react';
import { useEffect, useState } from 'react';
import { FolderPathField } from '@/components/domain/FolderPathField';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { StatusBadge, type BadgeTone } from '@/components/ui/StatusBadge';
import { DRIVE_STATE_LABEL } from '@/components/domain/statusMeta';
import type { DriveConnection } from '@musubi/contracts';
import { useGoogleDriveConnection, type GoogleDriveAction } from '@/hooks/useGoogleDriveConnection';
import { navigate } from '@/hooks/useRoute';
import { OnboardingLayout, STEPS } from '@/layouts/OnboardingLayout';
import { useDashboard } from '@/state/DashboardProvider';
import { useSettings } from '@/state/SettingsProvider';
import { useToast } from '@/state/ToastProvider';
import { useUiState } from '@/state/UiStateProvider';

type StepId = (typeof STEPS)[number]['id'];
const go = (id: StepId): void => navigate(`/onboarding/${id}`);
const H = 'font-display text-4xl font-medium leading-tight tracking-tight outline-none';

function Welcome() {
  return (
    <>
      <h1 tabIndex={-1} data-page-heading className={H}>Welcome to Musubi.</h1>
      <p className="mt-4 text-muted">Musubi keeps a copy of what you download in your own Google Drive. Setting it up takes three short steps.</p>
      <div className="my-8 flex items-center justify-between rounded-xl border border-line bg-surface/60 px-6 py-6 text-xs text-muted" aria-hidden="true">
        <span className="flex flex-col items-center gap-2"><Globe size={28} strokeWidth={1} />Your browser</span>
        <span className="h-px flex-1 bg-line mx-4" />
        <span className="flex flex-col items-center gap-2 text-accent"><FolderOpen size={28} strokeWidth={1} />Musubi Downloads</span>
        <span className="h-px flex-1 bg-line mx-4" />
        <span className="flex flex-col items-center gap-2"><Cloud size={28} strokeWidth={1} />Google Drive</span>
      </div>
      <ul className="list-disc space-y-2 pl-5 text-sm text-muted">
        <li>Musubi watches one dedicated folder, called <span className="text-fg">Musubi Downloads</span>.</li>
        <li>You set your browser to save downloads into that folder.</li>
        <li>Files in that folder are backed up to Google Drive, but only after you explicitly turn backup on.</li>
      </ul>
      <Button variant="primary" className="mt-8" icon={<ArrowRight size={16} />} onClick={() => go('folder')}>Get started</Button>
    </>
  );
}

function Folder() {
  const { settings, update } = useSettings();
  const { folderDraft, setFolderDraft } = useUiState();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async (): Promise<void> => {
    const v = folderDraft.trim();
    if (!v) return setError('Enter the full path of your Musubi Downloads folder.');
    setSaving(true);
    const ok = await update({ watchFolderPath: v });
    setSaving(false);
    if (ok) go('drive');
  };

  return (
    <>
      <h1 tabIndex={-1} data-page-heading className={H}>Choose your Musubi Downloads folder.</h1>
      <p className="mt-4 text-muted">This is the one folder Musubi watches. Point your browser’s download location at it in the browser’s settings.</p>
      <div className="mt-8"><FolderPathField label="Folder path" value={folderDraft} onChange={(v) => { setFolderDraft(v); setError(null); }} error={error} /></div>
      <Banner tone="info" className="mt-5" title="Saving the folder does not start any uploads.">Backup stays off until you turn it on yourself in the last step.</Banner>
      <div className="mt-8 flex gap-2">
        <Button onClick={() => go('welcome')}>Back</Button>
        <Button variant="primary" loading={saving} onClick={() => void save()}>{settings?.watchFolderPath ? 'Save and continue' : 'Save folder'}</Button>
      </div>
    </>
  );
}

function driveTone(state: DriveConnection['state']): BadgeTone {
  if (state === 'connected') return 'ok';
  if (state === 'connecting') return 'accent';
  if (state === 'disconnected') return 'muted';
  if (state === 'error') return 'danger';
  return 'warn';
}

function Drive({
  connection,
  action,
  error,
  connect,
  cancel,
  disconnect,
}: {
  connection: DriveConnection | null;
  action: GoogleDriveAction;
  error: Error | null;
  connect: () => Promise<void>;
  cancel: () => Promise<void>;
  disconnect: () => Promise<void>;
}) {
  const state = connection?.state;
  return (
    <>
      <h1 tabIndex={-1} data-page-heading className={H}>Connect Google Drive.</h1>
      <p className="mt-4 text-muted">Google Drive is where your backed-up files are stored.</p>
      <div className="mt-5 flex items-center justify-between rounded-xl border border-line bg-surface/60 px-5 py-5">
        <div className="flex items-center gap-3">
          <Cloud size={28} strokeWidth={1.25} className="text-accent" aria-hidden="true" />
          <div>
            <p className="font-medium">Google Drive</p>
            <p className="text-xs text-muted">{state ? DRIVE_STATE_LABEL[state] : 'Checking connection…'}</p>
          </div>
        </div>
        {state ? (
          state === 'connected' ? (
            <div className="flex items-center gap-2">
              <StatusBadge tone={driveTone(state)}>{DRIVE_STATE_LABEL[state]}</StatusBadge>
              <Button variant="danger" onClick={() => void disconnect()} loading={action === 'disconnect'} disabled={action !== null}>Disconnect</Button>
            </div>
          ) : state === 'connecting' ? (
            <Button onClick={() => void cancel()} loading={action === 'cancel'} disabled={action === 'cancel' || action === 'disconnect'}>Cancel sign-in</Button>
          ) : (
            <Button variant="primary" onClick={() => void connect()} loading={action === 'connect'} disabled={action !== null}>
              {state === 'reauth-required' || state === 'error' ? 'Reconnect Google Drive' : 'Connect Google Drive'}
            </Button>
          )
        ) : (
          <StatusBadge tone="muted">Checking</StatusBadge>
        )}
      </div>
      {error && <p className="mt-3 text-sm text-danger" role="alert">{error.message}</p>}
      <div className="mt-8 flex gap-2">
        <Button onClick={() => go('folder')}>Back</Button>
        <Button variant="primary" onClick={() => go('ready')}>{state === 'connected' ? 'Continue' : 'Skip for now'}</Button>
      </div>
    </>
  );
}

function Ready({ connection }: { connection: DriveConnection | null }) {
  const { settings, update } = useSettings();
  const { endOnboarding } = useUiState();
  const { notify } = useToast();
  const [saving, setSaving] = useState(false);

  const finish = async (enable: boolean): Promise<void> => {
    if (enable) {
      setSaving(true);
      const ok = await update({ backupEnabled: true });
      setSaving(false);
      if (!ok) return;
      notify('Backup is on.');
    }
    endOnboarding();
    navigate('/overview', { replace: true });
  };

  const rows: [string, string][] = [
    ['Folder', settings?.watchFolderPath ?? 'Not set'],
    ['Google Drive', connection ? DRIVE_STATE_LABEL[connection.state] : 'Checking connection…'],
    ['Backup', settings?.backupEnabled ? 'On' : 'Off'],
  ];

  return (
    <>
      <h1 tabIndex={-1} data-page-heading className={H}>You’re set up. Backup is off.</h1>
      <p className="mt-4 text-muted">Your folder is saved. Nothing is uploaded until you choose to turn backup on.</p>
      <dl className="mt-6 divide-y divide-line rounded-xl border border-line bg-surface/60 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 px-5 py-3">
            <dt className="text-muted">{k}</dt>
            <dd className="selectable min-w-0 truncate text-right" title={v}>{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-xs text-muted">Uploads also need Google Drive to be connected.</p>
      <div className="mt-8 flex flex-wrap gap-2">
        <Button onClick={() => go('drive')}>Back</Button>
        <Button variant="primary" loading={saving} onClick={() => void finish(true)}>Turn on backup</Button>
        <Button variant="ghost" onClick={() => void finish(false)}>Open Musubi with backup off</Button>
      </div>
    </>
  );
}

export function OnboardingPage({ step }: { step: string }) {
  const { settings } = useSettings();
  const dashboard = useDashboard();
  const drive = useGoogleDriveConnection({ refreshDashboard: dashboard.refresh });
  const id: StepId = STEPS.some((s) => s.id === step) ? (step as StepId) : 'welcome';

  // Later steps need a saved folder; send people back instead of showing a misleading summary.
  useEffect(() => {
    if ((id === 'drive' || id === 'ready') && settings && settings.watchFolderPath === null) navigate('/onboarding/folder', { replace: true });
  }, [id, settings]);

  useEffect(() => {
    document.title = 'Musubi';
    document.querySelector<HTMLElement>('[data-page-heading]')?.focus({ preventScroll: true });
  }, [id]);

  return (
    <OnboardingLayout step={id}>
      {id === 'welcome' && <Welcome />}
      {id === 'folder' && <Folder />}
      {id === 'drive' && <Drive {...drive} />}
      {id === 'ready' && <Ready connection={drive.connection} />}
    </OnboardingLayout>
  );
}
