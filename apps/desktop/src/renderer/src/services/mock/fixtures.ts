import type { Exclusion, UploadActivity, UploadStatus } from '@musubi/contracts';

/** Obviously fake sample data. Everything here exists only for the preview build. */
export const PREVIEW_WATCH_FOLDER = 'C:\\Users\\Preview\\Musubi Downloads';

const FILES: readonly { name: string; bytes: number }[] = [
  { name: 'invoice_2026-03.pdf', bytes: 412_000 },
  { name: 'wallpaper_4k_aurora.jpg', bytes: 6_800_000 },
  { name: 'Setup_x64.exe', bytes: 84_300_000 },
  { name: 'lecture-04.mp4', bytes: 412_000_000 },
  { name: 'tax-return-2025.xlsx', bytes: 1_240_000 },
  { name: 'fonts-pack.zip', bytes: 22_700_000 },
  { name: 'boarding-pass.pdf', bytes: 98_000 },
  { name: 'project_brief_v3.docx', bytes: 2_150_000 },
  { name: 'holiday-0231.png', bytes: 3_900_000 },
  { name: 'driver_bundle.zip', bytes: 156_000_000 },
  { name: 'receipt_march.pdf', bytes: 76_000 },
  { name: 'logo_v7.svg', bytes: 18_000 },
  { name: 'thesis_draft.docx', bytes: 5_400_000 },
  { name: 'screenshot_118.png', bytes: 1_100_000 },
  { name: 'ISO_win11.iso', bytes: 5_300_000_000 },
  { name: 'meeting-notes.txt', bytes: 12_000 },
];

export const NAME_POOL = FILES;

const minutesAgo = (now: number, m: number): string => new Date(now - m * 60_000).toISOString();

interface Opts {
  status: UploadStatus;
  fileIndex: number;
  minutes: number;
  progress?: number;
  retryCount?: number;
  nextRetryInSec?: number;
  message?: string;
}

function fileStatusFor(status: UploadStatus): UploadActivity['fileStatus'] {
  switch (status) {
    case 'completed':
      return 'backed-up';
    case 'cancelled':
      return 'not-backed-up';
    default:
      return status;
  }
}

export function makeUpload(id: string, now: number, o: Opts): UploadActivity {
  const f = FILES[o.fileIndex % FILES.length]!;
  const total = f.bytes;
  const transferred = o.status === 'completed' ? total : Math.floor(total * (o.progress ?? 0));
  return {
    id,
    fileName: f.name,
    status: o.status,
    fileStatus: fileStatusFor(o.status),
    totalBytes: total,
    transferredBytes: transferred,
    retryCount: o.retryCount ?? 0,
    nextRetryAt: o.status === 'retrying' ? new Date(now + (o.nextRetryInSec ?? 45) * 1000).toISOString() : null,
    updatedAt: minutesAgo(now, o.minutes),
    message: o.message ?? null,
  };
}

export function sampleUploads(now: number, kind: 'active' | 'history' | 'stuck' | 'failed'): UploadActivity[] {
  const done = (i: number, id: number, minutes: number) => makeUpload(`u-${id}`, now, { status: 'completed', fileIndex: i, minutes });
  const history: UploadActivity[] = [
    done(0, 101, 6), done(1, 102, 18), done(4, 103, 44), done(6, 104, 95), done(7, 105, 160),
    done(8, 106, 260), done(10, 107, 600), done(11, 108, 1_500), done(12, 109, 2_900), done(13, 110, 4_300),
    done(15, 111, 6_000), done(5, 112, 9_800),
  ];
  if (kind === 'history') return history;
  if (kind === 'stuck') {
    return [
      makeUpload('u-1', now, { status: 'queued', fileIndex: 3, minutes: 1 }),
      makeUpload('u-2', now, { status: 'queued', fileIndex: 9, minutes: 2 }),
      makeUpload('u-3', now, { status: 'queued', fileIndex: 2, minutes: 3 }),
      ...history,
    ];
  }
  if (kind === 'failed') {
    return [
      makeUpload('u-1', now, { status: 'failed', fileIndex: 14, minutes: 4, retryCount: 5, progress: 0.31, message: 'Google Drive could not be reached. Retries were exhausted.' }),
      makeUpload('u-2', now, { status: 'failed', fileIndex: 3, minutes: 9, retryCount: 5, progress: 0.07, message: 'Google Drive could not be reached. Retries were exhausted.' }),
      ...history,
    ];
  }
  return [
    makeUpload('u-1', now, { status: 'uploading', fileIndex: 3, minutes: 0, progress: 0.38 }),
    makeUpload('u-2', now, { status: 'uploading', fileIndex: 9, minutes: 0, progress: 0.72 }),
    makeUpload('u-3', now, { status: 'retrying', fileIndex: 14, minutes: 1, progress: 0.12, retryCount: 2, nextRetryInSec: 48, message: 'Temporary network problem.' }),
    makeUpload('u-4', now, { status: 'queued', fileIndex: 2, minutes: 1 }),
    makeUpload('u-5', now, { status: 'queued', fileIndex: 5, minutes: 2 }),
    makeUpload('u-6', now, { status: 'queued', fileIndex: 1, minutes: 2 }),
    makeUpload('u-7', now, { status: 'failed', fileIndex: 12, minutes: 31, retryCount: 5, progress: 0.4, message: 'File was in use and could not be read.' }),
    makeUpload('u-8', now, { status: 'cancelled', fileIndex: 13, minutes: 55, progress: 0.2 }),
    ...history,
  ];
}

/** Preview-only starting exclusions. These are NOT product defaults and do not exclude all .exe or .zip files. */
export function sampleExclusions(now: number): Exclusion[] {
  const at = (m: number): string => minutesAgo(now, m);
  return [
    { id: 'ex-1', kind: 'extension', extension: '.tmp', enabled: true, createdAt: at(20_000) },
    { id: 'ex-2', kind: 'extension', extension: '.part', enabled: true, createdAt: at(20_000) },
    { id: 'ex-3', kind: 'folder', path: 'C:\\Users\\Preview\\Musubi Downloads\\Games', enabled: true, createdAt: at(9_000) },
    { id: 'ex-4', kind: 'file', path: 'C:\\Users\\Preview\\Musubi Downloads\\private-notes.txt', enabled: false, createdAt: at(1_200) },
  ];
}
