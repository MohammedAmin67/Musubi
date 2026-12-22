import type { DriveConnectionState, UploadActivity } from '@musubi/contracts';
import { ArrowUpFromLine, Ban, CircleCheck, CircleX, Clock, RotateCw } from 'lucide-react';
import type { ReactNode } from 'react';
import type { BadgeTone } from '@/components/ui/StatusBadge';

export interface UploadStatusMeta {
  label: string;
  tone: BadgeTone;
  icon: ReactNode;
}

export function uploadStatusMeta(status: UploadActivity['status']): UploadStatusMeta {
  const size = 12;
  switch (status) {
    case 'queued':
      return { label: 'Queued', tone: 'muted', icon: <Clock size={size} aria-hidden="true" /> };
    case 'uploading':
      return { label: 'Uploading', tone: 'accent', icon: <ArrowUpFromLine size={size} aria-hidden="true" /> };
    case 'retrying':
      return { label: 'Retrying', tone: 'warn', icon: <RotateCw size={size} aria-hidden="true" /> };
    case 'completed':
      return { label: 'Completed', tone: 'ok', icon: <CircleCheck size={size} aria-hidden="true" /> };
    case 'failed':
      return { label: 'Failed', tone: 'danger', icon: <CircleX size={size} aria-hidden="true" /> };
    case 'cancelled':
      return { label: 'Cancelled', tone: 'muted', icon: <Ban size={size} aria-hidden="true" /> };
  }
}

export const DRIVE_STATE_LABEL: Record<DriveConnectionState, string> = {
  connected: 'Connected',
  disconnected: 'Not connected',
  connecting: 'Connecting',
  'reauth-required': 'Sign-in required',
  error: 'Connection problem',
};
