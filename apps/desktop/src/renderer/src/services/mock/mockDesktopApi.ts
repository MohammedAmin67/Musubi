import {
  AppInfoSchema,
  AppVersionSchema,
  DashboardSnapshotSchema,
  DEFAULT_PERSISTED_SETTINGS,
  DriveConnectionSchema,
  ExclusionIdInputSchema,
  ExclusionSchema,
  NewExclusionSchema,
  SetExclusionEnabledInputSchema,
  SettingsPatchSchema,
  SettingsSchema,
  STORAGE_CRITICAL_PERCENT,
  STORAGE_WARNING_PERCENT,
  type DashboardSnapshot,
  type DesktopApi,
  type DriveConnection,
  type Exclusion,
  type Settings,
  type StorageWarningLevel,
  type UploadActivity,
} from '@musubi/contracts';
import { NAME_POOL, PREVIEW_WATCH_FOLDER, makeUpload, sampleExclusions, sampleUploads } from './fixtures';
import type { MockScenario } from './scenarios';

/**
 * In-memory implementation of the approved DesktopApi, used until the real preload bridge exists.
 * Every input and output goes through the contract's own Zod schemas, so this cannot drift from the contract.
 * Nothing here talks to Google Drive, the file system or any backend. It is preview data only.
 */

interface MockState {
  scenario: MockScenario;
  settings: Settings;
  exclusions: Exclusion[];
  uploads: UploadActivity[];
  connection: DriveConnection;
  usedBytes: number;
  completedTotal: number;
  driveQuotaUsed: number;
  nextId: number;
  ticks: number;
}

const GB = 1_000_000_000;

function usedFor(scenario: MockScenario): number {
  switch (scenario) {
    case 'storage-warning':
      return 8.4 * GB;
    case 'storage-critical':
      return 9.7 * GB;
    case 'empty':
    case 'first-run':
      return 0;
    default:
      return 3.2 * GB;
  }
}

function buildState(scenario: MockScenario): MockState {
  const now = Date.now();
  const firstRun = scenario === 'first-run';
  const settings: Settings = firstRun
    ? { ...DEFAULT_PERSISTED_SETTINGS }
    : { ...DEFAULT_PERSISTED_SETTINGS, backupEnabled: true, watchFolderPath: PREVIEW_WATCH_FOLDER };

  let connection: DriveConnection = { state: 'connected', lastCheckedAt: new Date(now - 90_000).toISOString() };
  let uploads: UploadActivity[] = sampleUploads(now, 'active');
  let completedTotal = 1_284;

  switch (scenario) {
    case 'first-run':
      connection = { state: 'disconnected', lastCheckedAt: null };
      uploads = [];
      completedTotal = 0;
      break;
    case 'empty':
      uploads = [];
      completedTotal = 0;
      break;
    case 'disconnected':
      connection = { state: 'disconnected', lastCheckedAt: null };
      uploads = sampleUploads(now, 'history');
      break;
    case 'reauth-required':
      connection = { state: 'reauth-required', lastCheckedAt: new Date(now - 600_000).toISOString() };
      uploads = sampleUploads(now, 'stuck');
      break;
    case 'drive-error':
      connection = { state: 'error', lastCheckedAt: new Date(now - 120_000).toISOString() };
      uploads = sampleUploads(now, 'failed');
      break;
    default:
      break;
  }

  return {
    scenario,
    settings,
    exclusions: firstRun ? [] : sampleExclusions(now),
    uploads,
    connection,
    usedBytes: usedFor(scenario),
    completedTotal,
    driveQuotaUsed: 7.9 * GB,
    nextId: 1_000,
    ticks: 0,
  };
}

let state = buildState('normal');
let version = 0;
const listeners = new Set<() => void>();
let timer: number | undefined;

function emit(): void {
  version += 1;
  listeners.forEach((l) => l());
}

/** Preview-only controls. This is NOT part of DesktopApi and exists only while the mock is in use. */
export const mockController = {
  getScenario: (): MockScenario => state.scenario,
  getVersion: (): number => version,
  setScenario(next: MockScenario): void {
    state = buildState(next);
    emit();
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

const ACTIVE_SCENARIOS: readonly MockScenario[] = ['normal', 'slow', 'storage-warning', 'storage-critical', 'api-failure'];

function warningLevel(used: number, allocation: number): StorageWarningLevel {
  const pct = (used / allocation) * 100;
  return pct >= STORAGE_CRITICAL_PERCENT ? 'critical' : pct >= STORAGE_WARNING_PERCENT ? 'warning' : 'normal';
}

/** Advances the fake upload queue once per second so progress, retries and completion are visible in the UI. */
function tick(): void {
  const s = state;
  if (!ACTIVE_SCENARIOS.includes(s.scenario) || !s.settings.backupEnabled || s.connection.state !== 'connected') return;
  s.ticks += 1;
  const now = Date.now();

  for (const u of s.uploads) {
    if (u.status === 'retrying' && u.nextRetryAt && Date.parse(u.nextRetryAt) <= now) {
      u.status = 'uploading';
      u.fileStatus = 'uploading';
      u.nextRetryAt = null;
      u.updatedAt = new Date(now).toISOString();
    } else if (u.status === 'uploading') {
      u.transferredBytes = Math.min(u.totalBytes, u.transferredBytes + Math.max(60_000, Math.floor(u.totalBytes / 22)));
      u.updatedAt = new Date(now).toISOString();
      if (u.transferredBytes >= u.totalBytes) {
        u.status = 'completed';
        u.fileStatus = 'backed-up';
        u.message = null;
        s.completedTotal += 1;
        s.usedBytes += u.totalBytes;
      }
    }
  }

  const uploading = s.uploads.filter((u) => u.status === 'uploading').length;
  if (uploading < 2) {
    const next = s.uploads.filter((u) => u.status === 'queued').sort((a, b) => Date.parse(a.updatedAt) - Date.parse(b.updatedAt))[0];
    if (next) {
      next.status = 'uploading';
      next.fileStatus = 'uploading';
      next.updatedAt = new Date(now).toISOString();
    }
  }

  const queued = s.uploads.filter((u) => u.status === 'queued').length;
  if (s.ticks % 20 === 0 && queued < 3) {
    const pick = NAME_POOL[s.nextId % NAME_POOL.length]!;
    s.nextId += 1;
    const idx = NAME_POOL.indexOf(pick);
    s.uploads.unshift(makeUpload(`u-${s.nextId}`, now, { status: 'queued', fileIndex: idx, minutes: 0 }));
  }
  if (s.uploads.length > 60) s.uploads.length = 60;
}

function ensureTicker(): void {
  if (timer === undefined) timer = window.setInterval(tick, 1_000);
}

function snapshot(): DashboardSnapshot {
  const s = state;
  const count = (status: UploadActivity['status']): number => s.uploads.filter((u) => u.status === status).length;
  const allocation = s.settings.storageAllocationBytes;
  const sorted = [...s.uploads].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  return {
    summary: {
      filesBackedUp: s.completedTotal,
      uploads: { queued: count('queued'), uploading: count('uploading'), retrying: count('retrying'), failed: count('failed'), completed: s.completedTotal },
    },
    driveConnection: { ...s.connection },
    storage: {
      allocationBytes: allocation,
      usedBytes: Math.round(s.usedBytes),
      warningLevel: warningLevel(s.usedBytes, allocation),
      driveQuota: s.connection.state === 'connected' ? { availability: 'available', usedBytes: Math.round(s.driveQuotaUsed), totalBytes: 15 * GB } : { availability: 'unknown' },
    },
    recentUploads: sorted,
  };
}

const delay = (ms: number): Promise<void> => new Promise((r) => window.setTimeout(r, ms));
const latency = (): Promise<void> => delay(state.scenario === 'slow' ? 1_500 : 120);

export function createMockDesktopApi(): DesktopApi {
  return {
    async getAppVersion() {
      await latency();
      return AppVersionSchema.parse('0.1.0-preview');
    },
    async getAppInfo() {
      await latency();
      return AppInfoSchema.parse({ name: 'Musubi', version: '0.1.0-preview', platform: 'win32' });
    },
    async getDashboardSnapshot() {
      await latency();
      if (state.scenario === 'api-failure') throw new Error('Preview: the dashboard request was rejected (simulated failure).');
      ensureTicker();
      return DashboardSnapshotSchema.parse(snapshot());
    },
    async getGoogleDriveConnection() {
      await latency();
      return DriveConnectionSchema.parse(state.connection);
    },
    async connectGoogleDrive() {
      if (state.connection.state === 'connecting') {
        throw new Error('Preview: Google sign-in is already in progress.');
      }
      state.connection = { state: 'connecting', lastCheckedAt: null };
      emit();
      await delay(state.scenario === 'slow' ? 1_500 : 400);
      if (state.connection.state === 'connecting') {
        state.connection = { state: 'connected', lastCheckedAt: new Date().toISOString() };
        emit();
      }
      return DriveConnectionSchema.parse(state.connection);
    },
    async cancelGoogleDriveAuthorization() {
      if (state.connection.state === 'connecting') {
        state.connection = { state: 'disconnected', lastCheckedAt: null };
        emit();
      }
      await latency();
      return DriveConnectionSchema.parse(state.connection);
    },
    async disconnectGoogleDrive() {
      state.connection = { state: 'disconnected', lastCheckedAt: null };
      emit();
      await latency();
      return DriveConnectionSchema.parse(state.connection);
    },
    async getSettings() {
      await latency();
      return SettingsSchema.parse(state.settings);
    },
    async updateSettings(patch) {
      await latency();
      const valid = SettingsPatchSchema.parse(patch);
      state.settings = SettingsSchema.parse({ ...state.settings, ...valid });
      return SettingsSchema.parse(state.settings);
    },
    async getExclusions() {
      await latency();
      return state.exclusions.map((e) => ExclusionSchema.parse(e));
    },
    async addExclusion(input) {
      await latency();
      const valid = NewExclusionSchema.parse(input);
      state.nextId += 1;
      const base = { id: `ex-${state.nextId}`, enabled: valid.enabled, createdAt: new Date().toISOString() };
      const created = ExclusionSchema.parse(valid.kind === 'extension' ? { ...base, kind: 'extension', extension: valid.extension } : { ...base, kind: valid.kind, path: valid.path });
      state.exclusions = [...state.exclusions, created];
      return created;
    },
    async removeExclusion(input) {
      await latency();
      const { id } = ExclusionIdInputSchema.parse(input);
      state.exclusions = state.exclusions.filter((e) => e.id !== id);
    },
    async setExclusionEnabled(input) {
      await latency();
      const { id, enabled } = SetExclusionEnabledInputSchema.parse(input);
      const found = state.exclusions.find((e) => e.id === id);
      if (!found) throw new Error(`Exclusion "${id}" was not found.`);
      const updated = ExclusionSchema.parse({ ...found, enabled });
      state.exclusions = state.exclusions.map((e) => (e.id === id ? updated : e));
      return updated;
    },
  };
}
