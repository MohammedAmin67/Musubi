import { useSyncExternalStore } from 'react';
import { isPreview } from '@/services/desktopApi';
import { mockController } from '@/services/mock/mockDesktopApi';

const never = (): (() => void) => () => undefined;

/** Changes whenever the preview scenario is switched, so data providers can reload. Always 0 with the real bridge. */
export function useMockVersion(): number {
  return useSyncExternalStore(isPreview ? mockController.subscribe : never, isPreview ? mockController.getVersion : () => 0);
}
