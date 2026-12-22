import { DELETION_GRACE_PERIOD_MS } from '@musubi/contracts';
import { Trash2 } from 'lucide-react';
import { useId, useState } from 'react';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Panel } from '@/components/ui/Panel';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Switch } from '@/components/ui/Switch';

const GRACE_SECONDS = DELETION_GRACE_PERIOD_MS / 1000;

/** Product rules for deletion synchronisation, shown verbatim in the panel and in the confirmation. */
const RULES: readonly string[] = [
  'Off by default.',
  'When on, deleting a local file schedules its Musubi-managed Google Drive copy for deletion.',
  `A fixed ${GRACE_SECONDS}-second grace period applies before anything happens in Google Drive.`,
  'After the grace period, the cloud file is moved to Google Drive Trash. It is never permanently deleted.',
  'Turning it off cancels any pending deletions.',
  'Turning it on again does not replay earlier deletions.',
];

interface Props {
  enabled: boolean;
  onChange: (next: boolean) => Promise<boolean>;
}

export function DeletionSyncPanel({ enabled, onChange }: Props) {
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const labelId = useId();
  const descId = useId();

  const request = (next: boolean): void => {
    if (next) setConfirming(true);
    else void apply(false);
  };
  const apply = async (next: boolean): Promise<void> => {
    setSaving(true);
    await onChange(next);
    setSaving(false);
    setConfirming(false);
  };

  return (
    <Panel
      title="Deletion synchronisation"
      description="Optional. Disabled by default."
      actions={
        <div className="flex items-center gap-3">
          <StatusBadge tone={enabled ? 'warn' : 'muted'}>{enabled ? 'On' : 'Off'}</StatusBadge>
          <span id={labelId} className="sr-only">Deletion synchronisation</span>
          <Switch checked={enabled} onChange={request} disabled={saving} labelledBy={labelId} describedBy={descId} />
        </div>
      }
    >
      <p id={descId} className="text-sm text-muted">
        Deleting a file on your PC does <strong className="font-medium text-fg">not</strong> remove its Google Drive copy unless you turn this on.
      </p>
      <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-muted">
        {RULES.map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ul>
      <Banner tone="preview" className="mt-4" title="Not active yet">
        Deletion synchronisation is still in development. This describes the intended behaviour, and Musubi does not delete anything from Google Drive in this build.
      </Banner>

      <Dialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title="Turn on deletion synchronisation?"
        description="Please check what this means before you continue."
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirming(false)}>Cancel</Button>
            <Button variant="primary" loading={saving} icon={<Trash2 size={16} />} onClick={() => void apply(true)}>Turn on</Button>
          </>
        }
      >
        <p className="mb-3 rounded-lg border border-accent/35 bg-accent/10 px-3 py-2 text-xs">
          This describes the intended behaviour. Deletion synchronisation is still in development, and Musubi does not delete anything from Google Drive in this build.
        </p>
        <ul className="list-disc space-y-1.5 pl-5 text-muted">
          {RULES.slice(1).map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </Dialog>
    </Panel>
  );
}
