import {
  DELETION_GRACE_PERIOD_MS,
  SettingsPatchSchema,
  SettingsSchema,
  type Settings,
} from "@musubi/contracts";
import type { DatabaseSync } from "node:sqlite";

type DatabaseRow = Record<string, unknown>;

function requireRow(
  row: DatabaseRow | undefined,
  description: string,
): DatabaseRow {
  if (!row) {
    throw new Error(`${description} was not found in the database.`);
  }
  return row;
}

function readInteger(row: DatabaseRow, column: string): number {
  const value = row[column];
  if (typeof value !== "number" || !Number.isSafeInteger(value)) {
    throw new Error(`The database contains an invalid ${column} value.`);
  }
  return value;
}

function readBoolean(row: DatabaseRow, column: string): boolean {
  const value = readInteger(row, column);
  if (value !== 0 && value !== 1) {
    throw new Error(`The database contains an invalid ${column} value.`);
  }
  return value === 1;
}

function readNullableString(row: DatabaseRow, column: string): string | null {
  const value = row[column];
  if (value !== null && typeof value !== "string") {
    throw new Error(`The database contains an invalid ${column} value.`);
  }
  return value;
}

export function getSettings(database: DatabaseSync): Settings {
  const row = requireRow(
    database.prepare("SELECT * FROM settings WHERE id = 1").get(),
    "The settings row",
  );

  return SettingsSchema.parse({
    backupEnabled: readBoolean(row, "backup_enabled"),
    watchFolderPath: readNullableString(row, "watch_folder_path"),
    storageAllocationBytes: readInteger(row, "storage_allocation_bytes"),
    deletionSyncEnabled: readBoolean(row, "deletion_sync_enabled"),
    deletionGracePeriodMs: DELETION_GRACE_PERIOD_MS,
  });
}

export function updateSettings(database: DatabaseSync, input: unknown): Settings {
  const patch = SettingsPatchSchema.parse(input);
  const current = getSettings(database);
  const updated = SettingsSchema.parse({ ...current, ...patch });

  const result = database.prepare(`
    UPDATE settings
    SET backup_enabled = ?,
        watch_folder_path = ?,
        storage_allocation_bytes = ?,
        deletion_sync_enabled = ?,
        updated_at_ms = ?
    WHERE id = 1
  `).run(
    updated.backupEnabled ? 1 : 0,
    updated.watchFolderPath,
    updated.storageAllocationBytes,
    updated.deletionSyncEnabled ? 1 : 0,
    Date.now(),
  );

  if (Number(result.changes) !== 1) {
    throw new Error("The settings row could not be updated.");
  }

  return getSettings(database);
}
