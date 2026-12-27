import type { DesktopApi } from '@musubi/contracts';
import { createMockDesktopApi } from './mock/mockDesktopApi';

/**
 * The ONLY module in the renderer that touches `window.musubi`.
 *
 * The real preload bridge is used only when it exposes every method of the approved DesktopApi.
 * Preview mocks are used only when no preload bridge exists; a partial bridge is an integration error.
 */
const REQUIRED_METHODS = [
  'getAppVersion',
  'getAppInfo',
  'getDashboardSnapshot',
  'getGoogleDriveConnection',
  'connectGoogleDrive',
  'cancelGoogleDriveAuthorization',
  'disconnectGoogleDrive',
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

function hasFullBridge(api: Partial<DesktopApi> | undefined): api is DesktopApi {
  return api !== undefined && REQUIRED_METHODS.every((m) => typeof api[m] === 'function');
}

const api = bridge();
const realApi = hasFullBridge(api) ? api : undefined;
if (api !== undefined && !realApi) {
  throw new Error('The Musubi preload bridge does not implement the complete DesktopApi.');
}

export type ApiMode = 'real' | 'preview';
export const apiMode: ApiMode = realApi ? 'real' : 'preview';
export const isPreview = apiMode === 'preview';

export const desktopApi: DesktopApi = realApi ?? createMockDesktopApi();
