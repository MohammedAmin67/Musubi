import { mkdirSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { DEFAULT_PERSISTED_SETTINGS } from "@musubi/contracts";

const DATABASE_FILENAME = "musubi.sqlite";
const BUSY_TIMEOUT_MS = 5_000;

interface Migration {
  version: number;
  name: string;
  up(database: DatabaseSync): void;
}

const migrations: readonly Migration[] = [
  {
    version: 1,
    name: "initial-schema",
    up(database) {
      database.exec(`
        CREATE TABLE settings (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          backup_enabled INTEGER NOT NULL CHECK (backup_enabled IN (0, 1)),
          watch_folder_path TEXT CHECK (
            watch_folder_path IS NULL OR length(trim(watch_folder_path)) > 0
          ),
          storage_allocation_bytes INTEGER NOT NULL CHECK (storage_allocation_bytes > 0),
          deletion_sync_enabled INTEGER NOT NULL CHECK (deletion_sync_enabled IN (0, 1)),
          updated_at_ms INTEGER NOT NULL CHECK (updated_at_ms >= 0)
        ) STRICT;

        CREATE TABLE tracked_files (
          id TEXT PRIMARY KEY CHECK (length(id) > 0),
          path TEXT NOT NULL CHECK (length(trim(path)) > 0),
          path_key TEXT NOT NULL UNIQUE CHECK (length(path_key) > 0),
          file_name TEXT NOT NULL CHECK (length(file_name) > 0),
          size_bytes INTEGER NOT NULL CHECK (size_bytes >= 0),
          modified_at_ms INTEGER CHECK (modified_at_ms IS NULL OR modified_at_ms >= 0),
          content_hash TEXT,
          drive_file_id TEXT UNIQUE,
          status TEXT NOT NULL CHECK (
            status IN ('not-backed-up', 'queued', 'uploading', 'retrying', 'backed-up', 'failed', 'excluded')
          ),
          last_seen_at_ms INTEGER CHECK (last_seen_at_ms IS NULL OR last_seen_at_ms >= 0),
          created_at_ms INTEGER NOT NULL CHECK (created_at_ms >= 0),
          updated_at_ms INTEGER NOT NULL CHECK (updated_at_ms >= 0)
        ) STRICT;

        CREATE INDEX tracked_files_status_idx ON tracked_files(status);

        CREATE TABLE upload_jobs (
          id TEXT PRIMARY KEY CHECK (length(id) > 0),
          tracked_file_id TEXT REFERENCES tracked_files(id) ON DELETE SET NULL,
          file_name_snapshot TEXT NOT NULL CHECK (length(file_name_snapshot) > 0),
          status TEXT NOT NULL CHECK (
            status IN ('queued', 'uploading', 'retrying', 'completed', 'failed', 'cancelled')
          ),
          total_bytes INTEGER NOT NULL CHECK (total_bytes >= 0),
          transferred_bytes INTEGER NOT NULL CHECK (
            transferred_bytes >= 0 AND transferred_bytes <= total_bytes
          ),
          retry_count INTEGER NOT NULL DEFAULT 0 CHECK (retry_count >= 0),
          next_retry_at_ms INTEGER CHECK (next_retry_at_ms IS NULL OR next_retry_at_ms >= 0),
          message TEXT,
          created_at_ms INTEGER NOT NULL CHECK (created_at_ms >= 0),
          updated_at_ms INTEGER NOT NULL CHECK (updated_at_ms >= 0),
          last_attempt_at_ms INTEGER CHECK (last_attempt_at_ms IS NULL OR last_attempt_at_ms >= 0),
          CHECK (status = 'retrying' OR next_retry_at_ms IS NULL),
          CHECK (status <> 'completed' OR transferred_bytes = total_bytes)
        ) STRICT;

        CREATE UNIQUE INDEX upload_jobs_one_active_per_file_idx
          ON upload_jobs(tracked_file_id)
          WHERE tracked_file_id IS NOT NULL
            AND status IN ('queued', 'uploading', 'retrying');
        CREATE INDEX upload_jobs_retry_idx
          ON upload_jobs(status, next_retry_at_ms, created_at_ms);

        CREATE TABLE upload_activity (
          id INTEGER PRIMARY KEY,
          upload_job_id TEXT REFERENCES upload_jobs(id) ON DELETE SET NULL,
          tracked_file_id TEXT REFERENCES tracked_files(id) ON DELETE SET NULL,
          file_name_snapshot TEXT NOT NULL CHECK (length(file_name_snapshot) > 0),
          event_type TEXT NOT NULL CHECK (
            event_type IN ('queued', 'started', 'progress', 'retry', 'completed', 'failed', 'cancelled')
          ),
          status TEXT NOT NULL CHECK (
            status IN ('queued', 'uploading', 'retrying', 'completed', 'failed', 'cancelled')
          ),
          file_status TEXT NOT NULL CHECK (
            file_status IN ('not-backed-up', 'queued', 'uploading', 'retrying', 'backed-up', 'failed', 'excluded')
          ),
          total_bytes INTEGER NOT NULL CHECK (total_bytes >= 0),
          transferred_bytes INTEGER NOT NULL CHECK (
            transferred_bytes >= 0 AND transferred_bytes <= total_bytes
          ),
          retry_count INTEGER NOT NULL CHECK (retry_count >= 0),
          next_retry_at_ms INTEGER CHECK (next_retry_at_ms IS NULL OR next_retry_at_ms >= 0),
          message TEXT,
          occurred_at_ms INTEGER NOT NULL CHECK (occurred_at_ms >= 0),
          CHECK (status = 'retrying' OR next_retry_at_ms IS NULL),
          CHECK (status <> 'completed' OR transferred_bytes = total_bytes)
        ) STRICT;

        CREATE INDEX upload_activity_recent_idx ON upload_activity(occurred_at_ms DESC);
        CREATE INDEX upload_activity_job_idx ON upload_activity(upload_job_id, occurred_at_ms DESC);

        CREATE TABLE exclusions (
          id TEXT PRIMARY KEY CHECK (length(id) > 0),
          kind TEXT NOT NULL CHECK (kind IN ('folder', 'file', 'extension')),
          path TEXT,
          path_key TEXT,
          extension TEXT,
          extension_key TEXT,
          enabled INTEGER NOT NULL CHECK (enabled IN (0, 1)),
          created_at_ms INTEGER NOT NULL CHECK (created_at_ms >= 0),
          CHECK (
            (
              kind IN ('folder', 'file')
              AND path IS NOT NULL AND length(trim(path)) > 0
              AND path_key IS NOT NULL AND length(path_key) > 0
              AND extension IS NULL AND extension_key IS NULL
            )
            OR
            (
              kind = 'extension'
              AND path IS NULL AND path_key IS NULL
              AND extension IS NOT NULL AND length(trim(extension)) > 0
              AND extension_key IS NOT NULL AND length(extension_key) > 0
            )
          )
        ) STRICT;

        CREATE UNIQUE INDEX exclusions_path_idx
          ON exclusions(kind, path_key)
          WHERE kind IN ('folder', 'file');
        CREATE UNIQUE INDEX exclusions_extension_idx
          ON exclusions(extension_key)
          WHERE kind = 'extension';
        CREATE INDEX exclusions_enabled_idx ON exclusions(enabled, kind);

        CREATE TABLE pending_deletion_jobs (
          id TEXT PRIMARY KEY CHECK (length(id) > 0),
          tracked_file_id TEXT REFERENCES tracked_files(id) ON DELETE SET NULL,
          drive_file_id TEXT NOT NULL CHECK (length(drive_file_id) > 0),
          state TEXT NOT NULL CHECK (
            state IN ('pending', 'processing', 'retrying', 'completed', 'failed', 'cancelled')
          ),
          scheduled_at_ms INTEGER NOT NULL CHECK (scheduled_at_ms >= 0),
          due_at_ms INTEGER NOT NULL CHECK (due_at_ms >= scheduled_at_ms),
          retry_count INTEGER NOT NULL DEFAULT 0 CHECK (retry_count >= 0),
          next_attempt_at_ms INTEGER CHECK (
            next_attempt_at_ms IS NULL OR next_attempt_at_ms >= 0
          ),
          message TEXT,
          created_at_ms INTEGER NOT NULL CHECK (created_at_ms >= 0),
          updated_at_ms INTEGER NOT NULL CHECK (updated_at_ms >= 0),
          CHECK (state = 'retrying' OR next_attempt_at_ms IS NULL)
        ) STRICT;

        CREATE UNIQUE INDEX pending_deletion_jobs_active_drive_idx
          ON pending_deletion_jobs(drive_file_id)
          WHERE state IN ('pending', 'processing', 'retrying');
        CREATE INDEX pending_deletion_jobs_due_idx
          ON pending_deletion_jobs(state, due_at_ms, next_attempt_at_ms);
      `);
    },
  },
];

const closedDatabases = new WeakSet<DatabaseSync>();

function runMigrations(database: DatabaseSync): void {
  for (let index = 0; index < migrations.length; index += 1) {
    const migration = migrations[index];
    if (migration.version !== index + 1) {
      throw new Error("Database migrations must be ordered with contiguous versions starting at 1.");
    }
  }

  database.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY CHECK (version > 0),
      name TEXT NOT NULL UNIQUE CHECK (length(name) > 0),
      applied_at_ms INTEGER NOT NULL CHECK (applied_at_ms >= 0)
    ) STRICT
  `);

  const rows = database
    .prepare("SELECT version, name FROM schema_migrations ORDER BY version")
    .all();
  const appliedVersions = new Set<number>();

  for (const row of rows) {
    const version = row.version;
    if (typeof version !== "number" || !Number.isInteger(version)) {
      throw new Error("The database contains an invalid migration version.");
    }

    const expectedMigration = migrations.find(
      (migration) => migration.version === version,
    );
    if (!expectedMigration) {
      throw new Error(
        `Database schema version ${version} is not supported by this application.`,
      );
    }

    if (typeof row.name !== "string") {
      throw new Error(`The database contains an invalid name for migration ${version}.`);
    }
    if (row.name !== expectedMigration.name) {
      throw new Error(
        `Database migration ${version} is named "${row.name}", but this application expects "${expectedMigration.name}".`,
      );
    }

    appliedVersions.add(version);
  }

  let pendingMigrationSeen = false;
  for (const migration of migrations) {
    if (appliedVersions.has(migration.version)) {
      if (pendingMigrationSeen) {
        throw new Error("The database migration history is incomplete.");
      }
    } else {
      pendingMigrationSeen = true;
    }
  }

  const recordMigration = database.prepare(
    "INSERT INTO schema_migrations (version, name, applied_at_ms) VALUES (?, ?, ?)",
  );

  for (const migration of migrations) {
    if (appliedVersions.has(migration.version)) {
      continue;
    }

    database.exec("BEGIN IMMEDIATE");
    try {
      migration.up(database);
      recordMigration.run(migration.version, migration.name, Date.now());
      database.exec("COMMIT");
    } catch (error) {
      try {
        database.exec("ROLLBACK");
      } catch (rollbackError) {
        throw new AggregateError(
          [error, rollbackError],
          `Migration ${migration.version} failed and its transaction could not be rolled back.`,
        );
      }
      throw error;
    }
  }
}

function seedDefaultSettings(database: DatabaseSync): void {
  const defaults = DEFAULT_PERSISTED_SETTINGS;
  database.prepare(`
    INSERT INTO settings (
      id,
      backup_enabled,
      watch_folder_path,
      storage_allocation_bytes,
      deletion_sync_enabled,
      updated_at_ms
    )
    VALUES (1, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO NOTHING
  `).run(
    defaults.backupEnabled ? 1 : 0,
    defaults.watchFolderPath,
    defaults.storageAllocationBytes,
    defaults.deletionSyncEnabled ? 1 : 0,
    Date.now(),
  );
}

export function initializeDatabase(userDataDirectory: string): DatabaseSync {
  if (!isAbsolute(userDataDirectory)) {
    throw new TypeError("The Electron userData directory must be an absolute path.");
  }

  mkdirSync(userDataDirectory, { recursive: true });
  const database = new DatabaseSync(join(userDataDirectory, DATABASE_FILENAME));

  try {
    database.exec("PRAGMA foreign_keys = ON");
    database.exec(`PRAGMA busy_timeout = ${BUSY_TIMEOUT_MS}`);
    database.exec("PRAGMA synchronous = FULL");

    const journalMode = database.prepare("PRAGMA journal_mode = WAL").get()
      ?.journal_mode;
    if (journalMode !== "wal") {
      throw new Error(`Could not enable SQLite WAL mode (received ${String(journalMode)}).`);
    }

    runMigrations(database);
    seedDefaultSettings(database);
    return database;
  } catch (error) {
    try {
      database.close();
    } catch (closeError) {
      throw new AggregateError(
        [error, closeError],
        "Database initialization failed and its connection could not be closed.",
      );
    }
    throw error;
  }
}

export function closeDatabase(database: DatabaseSync | undefined): void {
  if (!database || closedDatabases.has(database)) {
    return;
  }

  database.close();
  closedDatabases.add(database);
}
