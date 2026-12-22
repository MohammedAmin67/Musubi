import type { DesktopApi } from '@musubi/contracts';
import { createMockDesktopApi } from './mock/mockDesktopApi';

/**
 * The ONLY module in the renderer that touches `window.musubi`.
 *
 * The real preload bridge is used only when it exposes every method of the approved DesktopApi.
 * A partial bridge (as today, with a single method) must never be mixed with mock data, so in that
 * case the whole API falls back to the in-memory preview mock and the UI says so.
 */
const REQUIRED_METHODS = [
  'getAppVersion',
  'getAppInfo',
  'getDashboardSnapshot',
  'getSettings',
  'updateSettings',
  'getExclusions',
  'addExclusion',
  'removeExclusion',
  'setExclusionEnabled',
] as const satisfies readonly (keyof DesktopApi)[];

function bridge(): Partial<DesktopApi> | undefined {
  return (window as unknown as { musubi?: Partial<DesktopApi> }).musubi;
}

function hasFullBridge(): boolean {
  const api = bridge();
  return api !== undefined && REQUIRED_METHODS.every((m) => typeof api[m] === 'function');
}

export type ApiMode = 'real' | 'preview';
export const apiMode: ApiMode = hasFullBridge() ? 'real' : 'preview';
export const isPreview = apiMode === 'preview';

export const desktopApi: DesktopApi = apiMode === 'real' ? (bridge() as DesktopApi) : createMockDesktopApi();
