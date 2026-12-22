import {
  DashboardSnapshotSchema,
  STORAGE_CRITICAL_PERCENT,
  STORAGE_WARNING_PERCENT,
  UploadStatusSchema,
  type DashboardSnapshot,
  type Settings,
  type UploadCountSummary,
} from "@musubi/contracts";
import type { DatabaseSync } from "node:sqlite";

type DatabaseRow = Record<string, unknown>;

function readInteger(row: DatabaseRow, column: string): number {
  const value = row[column];
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    throw new Error(`The database contains an invalid ${column} value.`);
  }
  return value;
}

export function getDashboardSnapshot(
  database: DatabaseSync,
  settings: Settings,
): DashboardSnapshot {
  const uploadCounts: UploadCountSummary = {
    queued: 0,
    uploading: 0,
    retrying: 0,
    failed: 0,
    completed: 0,
  };

  const uploadRows = database.prepare(`
    SELECT status, COUNT(*) AS count
    FROM upload_jobs
    GROUP BY status
  `).all();

  for (const row of uploadRows) {
    const status = UploadStatusSchema.parse(row.status);
    if (status !== "cancelled") {
      uploadCounts[status] = readInteger(row, "count");
    }
  }

  const filesBackedUpRow = database.prepare(`
    SELECT COUNT(*) AS count
    FROM tracked_files
    WHERE status = 'backed-up'
  `).get();
  if (!filesBackedUpRow) {
    throw new Error("Could not read the backed-up file count.");
  }

  const usageRow = database.prepare(`
    SELECT
      COALESCE((
        SELECT SUM(size_bytes)
        FROM tracked_files
        WHERE status = 'backed-up'
      ), 0) +
      COALESCE((
        SELECT SUM(jobs.total_bytes)
        FROM upload_jobs AS jobs
        LEFT JOIN tracked_files AS files ON files.id = jobs.tracked_file_id
        WHERE jobs.status IN ('queued', 'uploading', 'retrying')
          AND (files.id IS NULL OR files.status <> 'backed-up')
      ), 0) AS used_bytes
  `).get();
  if (!usageRow) {
    throw new Error("Could not read Musubi storage usage.");
  }

  const usedBytes = readInteger(usageRow, "used_bytes");
  const usagePercent = (usedBytes / settings.storageAllocationBytes) * 100;
  const warningLevel =
    usagePercent >= STORAGE_CRITICAL_PERCENT
      ? "critical"
      : usagePercent >= STORAGE_WARNING_PERCENT
        ? "warning"
        : "normal";

  return DashboardSnapshotSchema.parse({
    summary: {
      filesBackedUp: readInteger(filesBackedUpRow, "count"),
      uploads: uploadCounts,
    },
    driveConnection: {
      state: "disconnected",
      lastCheckedAt: null,
    },
    storage: {
      allocationBytes: settings.storageAllocationBytes,
      usedBytes,
      warningLevel,
      driveQuota: { availability: "unknown" },
    },
    recentUploads: [],
  });
}
