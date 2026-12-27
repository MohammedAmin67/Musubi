import { z } from "zod";

export const DEFAULT_STORAGE_ALLOCATION_BYTES = 10_000_000_000;
export const STORAGE_WARNING_PERCENT = 80;
export const STORAGE_CRITICAL_PERCENT = 95;
export const DELETION_GRACE_PERIOD_MS = 30_000;

export const AppVersionSchema = z.string().min(1);
export const PlatformSchema = z.enum(["win32", "darwin", "linux"]);
export const CountSchema = z.number().int().nonnegative();
export const BytesSchema = z.number().int().nonnegative();
export const PositiveBytesSchema = z.number().int().positive();
export const IsoDateTimeSchema = z.string().datetime({ offset: true });
export const NonEmptyStringSchema = z.string().min(1);
export const NoInputSchema = z.undefined();

export const AppInfoSchema = z.object({
  name: z.literal("Musubi"),
  version: AppVersionSchema,
  platform: PlatformSchema,
}).strict();

export const DriveConnectionStateSchema = z.enum([
  "connected",
  "disconnected",
  "connecting",
  "reauth-required",
  "error",
]);

export const DriveConnectionSchema = z.object({
  state: DriveConnectionStateSchema,
  lastCheckedAt: IsoDateTimeSchema.nullable(),
}).strict();

export const DriveQuotaSchema = z.discriminatedUnion("availability", [
  z.object({
    availability: z.literal("unknown"),
  }).strict(),
  z.object({
    availability: z.literal("available"),
    usedBytes: BytesSchema,
    totalBytes: BytesSchema,
  }).strict(),
]).superRefine((quota, ctx) => {
  if (
    quota.availability === "available" &&
    quota.totalBytes < quota.usedBytes
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["totalBytes"],
      message: "Total Drive quota cannot be less than used bytes.",
    });
  }
});

export const StorageWarningLevelSchema = z.enum([
  "normal",
  "warning",
  "critical",
]);

export const StorageStatisticsSchema = z.object({
  allocationBytes: PositiveBytesSchema,
  /** Musubi-managed usage, including in-flight upload reservations, so concurrent uploads cannot exceed the allocation. */
  usedBytes: BytesSchema,
  warningLevel: StorageWarningLevelSchema,
  driveQuota: DriveQuotaSchema,
}).strict().superRefine((storage, ctx) => {
  const usagePercent =
    (storage.usedBytes / storage.allocationBytes) * 100;
  const expectedLevel =
    usagePercent >= STORAGE_CRITICAL_PERCENT
      ? "critical"
      : usagePercent >= STORAGE_WARNING_PERCENT
        ? "warning"
        : "normal";

  if (storage.warningLevel !== expectedLevel) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["warningLevel"],
      message: `Expected storage warning level "${expectedLevel}".`,
    });
  }
});

export const UploadStatusSchema = z.enum([
  "queued",
  "uploading",
  "retrying",
  "completed",
  "failed",
  "cancelled",
]);

export const FileStatusSchema = z.enum([
  "not-backed-up",
  "queued",
  "uploading",
  "retrying",
  "backed-up",
  "failed",
  "excluded",
]);

export const UploadCountSummarySchema = z.object({
  queued: CountSchema,
  uploading: CountSchema,
  retrying: CountSchema,
  failed: CountSchema,
  completed: CountSchema,
}).strict();

export const DashboardSummarySchema = z.object({
  filesBackedUp: CountSchema,
  uploads: UploadCountSummarySchema,
}).strict();

export const UploadActivitySchema = z.object({
  id: NonEmptyStringSchema,
  fileName: NonEmptyStringSchema,
  status: UploadStatusSchema,
  fileStatus: FileStatusSchema,
  totalBytes: BytesSchema,
  transferredBytes: BytesSchema,
  retryCount: CountSchema,
  nextRetryAt: IsoDateTimeSchema.nullable(),
  updatedAt: IsoDateTimeSchema,
  message: z.string().nullable(),
}).strict().superRefine((activity, ctx) => {
  if (activity.transferredBytes > activity.totalBytes) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["transferredBytes"],
      message: "Transferred bytes cannot exceed total bytes.",
    });
  }

  if (
    activity.status === "completed" &&
    activity.transferredBytes !== activity.totalBytes
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["transferredBytes"],
      message: "Completed uploads must have transferred all bytes.",
    });
  }

  if (activity.status !== "retrying" && activity.nextRetryAt !== null) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["nextRetryAt"],
      message: "A next retry time is only valid for retrying uploads.",
    });
  }
});

export const DashboardSnapshotSchema = z.object({
  summary: DashboardSummarySchema,
  driveConnection: DriveConnectionSchema,
  storage: StorageStatisticsSchema,
  recentUploads: z.array(UploadActivitySchema),
}).strict();

export const SettingsSchema = z.object({
  backupEnabled: z.boolean(),
  watchFolderPath: NonEmptyStringSchema.nullable(),
  storageAllocationBytes: PositiveBytesSchema,
  deletionSyncEnabled: z.boolean(),
  deletionGracePeriodMs: z.literal(DELETION_GRACE_PERIOD_MS),
}).strict();

export const SettingsPatchSchema = SettingsSchema
  .omit({ deletionGracePeriodMs: true })
  .partial()
  .strict()
  .refine(
    (patch) => Object.keys(patch).length > 0,
    "Provide at least one setting to update.",
  );

const FolderExclusionInputSchema = z.object({
  kind: z.literal("folder"),
  path: NonEmptyStringSchema,
  enabled: z.boolean().default(true),
}).strict();

const FileExclusionInputSchema = z.object({
  kind: z.literal("file"),
  path: NonEmptyStringSchema,
  enabled: z.boolean().default(true),
}).strict();

const ExtensionExclusionInputSchema = z.object({
  kind: z.literal("extension"),
  extension: z.string().regex(/^\.[A-Za-z0-9][A-Za-z0-9._+-]*$/),
  enabled: z.boolean().default(true),
}).strict();

export const NewExclusionSchema = z.discriminatedUnion("kind", [
  FolderExclusionInputSchema,
  FileExclusionInputSchema,
  ExtensionExclusionInputSchema,
]);

const ExclusionMetadataSchema = z.object({
  id: NonEmptyStringSchema,
  enabled: z.boolean(),
  createdAt: IsoDateTimeSchema,
});

export const FolderExclusionSchema = ExclusionMetadataSchema.extend({
  kind: z.literal("folder"),
  path: NonEmptyStringSchema,
}).strict();

export const FileExclusionSchema = ExclusionMetadataSchema.extend({
  kind: z.literal("file"),
  path: NonEmptyStringSchema,
}).strict();

export const ExtensionExclusionSchema = ExclusionMetadataSchema.extend({
  kind: z.literal("extension"),
  extension: z.string().regex(/^\.[A-Za-z0-9][A-Za-z0-9._+-]*$/),
}).strict();

export const ExclusionSchema = z.discriminatedUnion("kind", [
  FolderExclusionSchema,
  FileExclusionSchema,
  ExtensionExclusionSchema,
]);

export const ExclusionIdInputSchema = z.object({
  id: NonEmptyStringSchema,
}).strict();

export const SetExclusionEnabledInputSchema = ExclusionIdInputSchema.extend({
  enabled: z.boolean(),
}).strict();

export type AppVersion = z.infer<typeof AppVersionSchema>;
export type Platform = z.infer<typeof PlatformSchema>;
export type AppInfo = z.infer<typeof AppInfoSchema>;
export type DriveConnectionState = z.infer<typeof DriveConnectionStateSchema>;
export type DriveConnection = z.infer<typeof DriveConnectionSchema>;
export type DriveQuota = z.infer<typeof DriveQuotaSchema>;
export type StorageWarningLevel = z.infer<typeof StorageWarningLevelSchema>;
export type StorageStatistics = z.infer<typeof StorageStatisticsSchema>;
export type UploadStatus = z.infer<typeof UploadStatusSchema>;
export type FileStatus = z.infer<typeof FileStatusSchema>;
export type UploadCountSummary = z.infer<typeof UploadCountSummarySchema>;
export type DashboardSummary = z.infer<typeof DashboardSummarySchema>;
export type UploadActivity = z.infer<typeof UploadActivitySchema>;
export type DashboardSnapshot = z.infer<typeof DashboardSnapshotSchema>;
export type Settings = z.infer<typeof SettingsSchema>;
export type SettingsPatch = z.infer<typeof SettingsPatchSchema>;
export type NewExclusion = z.input<typeof NewExclusionSchema>;
export type FolderExclusion = z.infer<typeof FolderExclusionSchema>;
export type FileExclusion = z.infer<typeof FileExclusionSchema>;
export type ExtensionExclusion = z.infer<typeof ExtensionExclusionSchema>;
export type Exclusion = z.infer<typeof ExclusionSchema>;
export type ExclusionIdInput = z.infer<typeof ExclusionIdInputSchema>;
export type SetExclusionEnabledInput =
  z.infer<typeof SetExclusionEnabledInputSchema>;

export const DEFAULT_PERSISTED_SETTINGS: Settings = Object.freeze({
  backupEnabled: false,
  watchFolderPath: null,
  storageAllocationBytes: DEFAULT_STORAGE_ALLOCATION_BYTES,
  deletionSyncEnabled: false,
  deletionGracePeriodMs: DELETION_GRACE_PERIOD_MS,
});

export interface GoogleOAuthApi {
  getGoogleDriveConnection(): Promise<DriveConnection>;
  connectGoogleDrive(): Promise<DriveConnection>;
  cancelGoogleDriveAuthorization(): Promise<DriveConnection>;
  disconnectGoogleDrive(): Promise<DriveConnection>;
}

export interface DesktopApi extends GoogleOAuthApi {
  getAppVersion(): Promise<AppVersion>;
  getAppInfo(): Promise<AppInfo>;
  getDashboardSnapshot(): Promise<DashboardSnapshot>;
  getSettings(): Promise<Settings>;
  updateSettings(patch: SettingsPatch): Promise<Settings>;
  getExclusions(): Promise<Exclusion[]>;
  addExclusion(input: NewExclusion): Promise<Exclusion>;
  removeExclusion(input: ExclusionIdInput): Promise<void>;
  setExclusionEnabled(input: SetExclusionEnabledInput): Promise<Exclusion>;
}
