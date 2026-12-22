import { STORAGE_CRITICAL_PERCENT, STORAGE_WARNING_PERCENT, type StorageStatistics } from '@musubi/contracts';
import { Banner } from '@/components/ui/Banner';
import { Panel } from '@/components/ui/Panel';
import { ProgressBar, type BarTone } from '@/components/ui/ProgressBar';
import { formatBytes, formatPercent } from '@/lib/format';

const TONE: Record<StorageStatistics['warningLevel'], BarTone> = { normal: 'accent', warning: 'warn', critical: 'danger' };

export function StorageMeter({ storage }: { storage: StorageStatistics }) {
  const fraction = storage.usedBytes / storage.allocationBytes;
  const over = storage.usedBytes > storage.allocationBytes;

  return (
    <Panel title="Storage">
      <p className="text-3xl font-medium tabular-nums">
        {formatBytes(storage.usedBytes)} <span className="text-base font-normal text-muted">of {formatBytes(storage.allocationBytes)}</span>
      </p>
      <p className="mt-1 text-sm text-muted">Musubi’s allocation in Google Drive · {formatPercent(fraction)} used</p>
      <ProgressBar className="mt-4" value={fraction * 100} tone={TONE[storage.warningLevel]} label="Storage used" markers={[STORAGE_WARNING_PERCENT, STORAGE_CRITICAL_PERCENT]} />
      <div aria-hidden="true" className="relative mt-1.5 h-4 text-[0.7rem] tabular-nums text-muted">
        <span className="absolute left-0">0</span>
        <span className="absolute -translate-x-1/2" style={{ left: `${STORAGE_WARNING_PERCENT}%` }}>{STORAGE_WARNING_PERCENT}%</span>
        <span className="absolute -translate-x-1/2" style={{ left: `${STORAGE_CRITICAL_PERCENT}%` }}>{STORAGE_CRITICAL_PERCENT}%</span>
      </div>

      {storage.warningLevel === 'warning' && (
        <Banner tone="warn" className="mt-4" title="Approaching the limit">
          Backups have passed {STORAGE_WARNING_PERCENT}% of the allocation. You can raise it in Settings.
        </Banner>
      )}
      {storage.warningLevel === 'critical' && (
        <Banner tone="danger" className="mt-4" title="Almost full">
          Backups have passed {STORAGE_CRITICAL_PERCENT}% of the allocation{over ? ' and exceed it' : ''}. Raise the allocation in Settings or free up space.
        </Banner>
      )}

      {storage.driveQuota.availability === 'available' ? (
        <p className="mt-4 text-xs text-muted">
          Your Google account: {formatBytes(storage.driveQuota.usedBytes)} of {formatBytes(storage.driveQuota.totalBytes)} used
        </p>
      ) : (
        <p className="mt-4 text-xs text-muted">Google account storage isn’t available right now.</p>
      )}
    </Panel>
  );
}
