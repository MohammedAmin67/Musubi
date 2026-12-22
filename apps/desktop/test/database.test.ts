import assert from "node:assert/strict";
import { existsSync, mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { DEFAULT_PERSISTED_SETTINGS } from "@musubi/contracts";
import { closeDatabase, initializeDatabase } from "../src/main/database.ts";
import {
  getDashboardSnapshot,
} from "../src/main/repositories/dashboardRepository.ts";
import {
  addExclusion,
  getExclusions,
  removeExclusion,
  setExclusionEnabled,
} from "../src/main/repositories/exclusionsRepository.ts";
import {
  getSettings,
  updateSettings,
} from "../src/main/repositories/settingsRepository.ts";

const temporaryDirectories = new Set<string>();
const openDatabases = new Set<DatabaseSync>();

function createUserDataDirectory(): string {
  const temporaryDirectory = mkdtempSync(join(tmpdir(), "musubi-database-test-"));
  temporaryDirectories.add(temporaryDirectory);
  return join(temporaryDirectory, "nested", "user-data");
}

function trackDatabase(database: DatabaseSync): DatabaseSync {
  openDatabases.add(database);
  return database;
}

function openTestDatabase(userDataDirectory: string): DatabaseSync {
  return trackDatabase(initializeDatabase(userDataDirectory));
}

function closeTestDatabase(database: DatabaseSync): void {
  closeDatabase(database);
  openDatabases.delete(database);
}

function insertTrackedFile(
  database: DatabaseSync,
  id: string,
  pathKey: string,
): void {
  database.prepare(`
    INSERT INTO tracked_files (
      id, path, path_key, file_name, size_bytes, status, created_at_ms, updated_at_ms
    )
    VALUES (?, ?, ?, ?, 0, 'not-backed-up', 1, 1)
  `).run(id, `C:\\Musubi\\${id}.txt`, pathKey, `${id}.txt`);
}

afterEach(() => {
  for (const database of openDatabases) {
    closeTestDatabase(database);
  }

  for (const directory of temporaryDirectories) {
    rmSync(directory, { recursive: true, force: true });
    temporaryDirectories.delete(directory);
  }
});

test("initializes under a recursively created userData directory with required pragmas", () => {
  const userDataDirectory = createUserDataDirectory();
  const database = openTestDatabase(userDataDirectory);

  assert.equal(existsSync(userDataDirectory), true);
  assert.equal(existsSync(join(userDataDirectory, "musubi.sqlite")), true);
  assert.equal(database.prepare("PRAGMA foreign_keys").get()?.foreign_keys, 1);
  assert.equal(database.prepare("PRAGMA journal_mode").get()?.journal_mode, "wal");
  assert.equal(database.prepare("PRAGMA busy_timeout").get()?.timeout, 5_000);
  assert.equal(database.prepare("PRAGMA synchronous").get()?.synchronous, 2);

  closeTestDatabase(database);
  closeTestDatabase(database);
});

test("applies the ordered migration once across repeated startups", () => {
  const userDataDirectory = createUserDataDirectory();
  const firstDatabase = openTestDatabase(userDataDirectory);
  const firstVersions = firstDatabase
    .prepare("SELECT version, name FROM schema_migrations ORDER BY version")
    .all()
    .map((row) => ({ version: row.version, name: row.name }));

  assert.deepEqual(firstVersions, [{ version: 1, name: "initial-schema" }]);
  closeTestDatabase(firstDatabase);

  const secondDatabase = openTestDatabase(userDataDirectory);
  const secondVersions = secondDatabase
    .prepare("SELECT version, name FROM schema_migrations ORDER BY version")
    .all()
    .map((row) => ({ version: row.version, name: row.name }));

  assert.deepEqual(secondVersions, firstVersions);
  assert.equal(
    secondDatabase.prepare("SELECT COUNT(*) AS count FROM settings").get()?.count,
    1,
  );
  closeTestDatabase(secondDatabase);
});

test("seeds settings from the shared defaults only when the row is absent", () => {
  const database = openTestDatabase(createUserDataDirectory());
  const settings = database.prepare("SELECT * FROM settings WHERE id = 1").get();

  assert.equal(settings?.backup_enabled, Number(DEFAULT_PERSISTED_SETTINGS.backupEnabled));
  assert.equal(settings?.watch_folder_path, DEFAULT_PERSISTED_SETTINGS.watchFolderPath);
  assert.equal(
    settings?.storage_allocation_bytes,
    DEFAULT_PERSISTED_SETTINGS.storageAllocationBytes,
  );
  assert.equal(
    settings?.deletion_sync_enabled,
    Number(DEFAULT_PERSISTED_SETTINGS.deletionSyncEnabled),
  );
  assert.equal(typeof settings?.updated_at_ms, "number");
  closeTestDatabase(database);
});

test("settings repository reads and updates validated settings", () => {
  const database = openTestDatabase(createUserDataDirectory());

  assert.deepEqual(getSettings(database), DEFAULT_PERSISTED_SETTINGS);

  const updated = updateSettings(database, {
    backupEnabled: true,
    watchFolderPath: "C:\\Musubi Downloads",
  });
  assert.equal(updated.backupEnabled, true);
  assert.equal(updated.watchFolderPath, "C:\\Musubi Downloads");
  assert.equal(
    updated.storageAllocationBytes,
    DEFAULT_PERSISTED_SETTINGS.storageAllocationBytes,
  );
  assert.throws(() => updateSettings(database, {
    deletionGracePeriodMs: 60_000,
  }));

  closeTestDatabase(database);
});

test("exclusions repository supports listing, adding, updating, and removing", () => {
  const database = openTestDatabase(createUserDataDirectory());
  const folder = addExclusion(database, {
    kind: "folder",
    path: "C:\\Musubi Downloads\\Temp",
  });
  const extension = addExclusion(database, {
    kind: "extension",
    extension: ".tmp",
  });

  assert.equal(folder.kind, "folder");
  assert.equal(folder.enabled, true);
  assert.equal(extension.kind, "extension");
  assert.equal(extension.enabled, true);
  assert.equal(getExclusions(database).length, 2);

  const disabledFolder = setExclusionEnabled(database, {
    id: folder.id,
    enabled: false,
  });
  assert.equal(disabledFolder.enabled, false);

  removeExclusion(database, { id: extension.id });
  assert.deepEqual(
    getExclusions(database).map((exclusion) => exclusion.id),
    [folder.id],
  );
  assert.throws(() => removeExclusion(database, { id: extension.id }), /not found/);

  closeTestDatabase(database);
});

test("dashboard repository reports stored totals without inventing Drive or activity data", () => {
  const database = openTestDatabase(createUserDataDirectory());
  const snapshot = getDashboardSnapshot(database, getSettings(database));

  assert.deepEqual(snapshot.driveConnection, {
    state: "disconnected",
    lastCheckedAt: null,
  });
  assert.deepEqual(snapshot.storage.driveQuota, { availability: "unknown" });
  assert.equal(snapshot.storage.usedBytes, 0);
  assert.deepEqual(snapshot.recentUploads, []);
  assert.deepEqual(snapshot.summary.uploads, {
    queued: 0,
    uploading: 0,
    retrying: 0,
    failed: 0,
    completed: 0,
  });

  closeTestDatabase(database);
});

test("enforces table constraints, unique keys, and foreign keys", () => {
  const database = openTestDatabase(createUserDataDirectory());

  assert.throws(() => database.prepare(`
    INSERT INTO upload_jobs (
      id, tracked_file_id, file_name_snapshot, status, total_bytes,
      transferred_bytes, created_at_ms, updated_at_ms
    ) VALUES ('job-missing', 'missing-file', 'missing.txt', 'queued', 1, 0, 1, 1)
  `).run(), /FOREIGN KEY constraint failed/);

  insertTrackedFile(database, "file-one", "c:\\musubi\\file-one.txt");
  assert.throws(
    () => insertTrackedFile(database, "file-two", "c:\\musubi\\file-one.txt"),
    /UNIQUE constraint failed/,
  );

  assert.throws(() => database.prepare(`
    INSERT INTO settings (
      id, backup_enabled, watch_folder_path, storage_allocation_bytes,
      deletion_sync_enabled, updated_at_ms
    ) VALUES (2, 2, NULL, 100, 0, 1)
  `).run(), /CHECK constraint failed/);

  closeTestDatabase(database);
});

test("preserves settings after closing and reopening the database", () => {
  const userDataDirectory = createUserDataDirectory();
  const database = openTestDatabase(userDataDirectory);
  database.prepare(`
    UPDATE settings
    SET backup_enabled = 1, watch_folder_path = ?, updated_at_ms = ?
    WHERE id = 1
  `).run("C:\\Musubi Downloads", 1234);
  closeTestDatabase(database);

  const reopenedDatabase = openTestDatabase(userDataDirectory);
  const settings = reopenedDatabase.prepare("SELECT * FROM settings WHERE id = 1").get();

  assert.equal(settings?.backup_enabled, 1);
  assert.equal(settings?.watch_folder_path, "C:\\Musubi Downloads");
  assert.equal(settings?.updated_at_ms, 1234);
  closeTestDatabase(reopenedDatabase);
});

test("does not reset a database when its migration version is unsupported", () => {
  const userDataDirectory = createUserDataDirectory();
  mkdirSync(userDataDirectory, { recursive: true });
  const databasePath = join(userDataDirectory, "musubi.sqlite");
  const existingDatabase = trackDatabase(new DatabaseSync(databasePath));
  existingDatabase.exec(`
    CREATE TABLE schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      applied_at_ms INTEGER NOT NULL
    );
    CREATE TABLE preserved_data (value TEXT NOT NULL);
  `);
  existingDatabase.prepare(
    "INSERT INTO schema_migrations (version, name, applied_at_ms) VALUES (?, ?, ?)",
  ).run(99, "future-schema", 1);
  existingDatabase.prepare("INSERT INTO preserved_data (value) VALUES (?)")
    .run("keep-me");
  closeTestDatabase(existingDatabase);

  assert.throws(
    () => initializeDatabase(userDataDirectory),
    /schema version 99 is not supported/,
  );

  const reopenedDatabase = trackDatabase(new DatabaseSync(databasePath));
  assert.equal(
    reopenedDatabase.prepare("SELECT value FROM preserved_data").get()?.value,
    "keep-me",
  );
  assert.equal(
    reopenedDatabase.prepare("SELECT version FROM schema_migrations").get()?.version,
    99,
  );
  closeTestDatabase(reopenedDatabase);
});

test("does not reset a database when an applied migration name does not match", () => {
  const userDataDirectory = createUserDataDirectory();
  mkdirSync(userDataDirectory, { recursive: true });
  const databasePath = join(userDataDirectory, "musubi.sqlite");
  const existingDatabase = trackDatabase(new DatabaseSync(databasePath));
  existingDatabase.exec(`
    CREATE TABLE schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      applied_at_ms INTEGER NOT NULL
    );
    CREATE TABLE preserved_data (value TEXT NOT NULL);
  `);
  existingDatabase.prepare(
    "INSERT INTO schema_migrations (version, name, applied_at_ms) VALUES (?, ?, ?)",
  ).run(1, "renamed-schema", 1);
  existingDatabase.prepare("INSERT INTO preserved_data (value) VALUES (?)")
    .run("keep-me");
  closeTestDatabase(existingDatabase);

  assert.throws(
    () => initializeDatabase(userDataDirectory),
    /Database migration 1 is named "renamed-schema", but this application expects "initial-schema"/,
  );

  const reopenedDatabase = trackDatabase(new DatabaseSync(databasePath));
  assert.equal(
    reopenedDatabase.prepare("SELECT value FROM preserved_data").get()?.value,
    "keep-me",
  );
  assert.equal(
    reopenedDatabase.prepare("SELECT name FROM schema_migrations").get()?.name,
    "renamed-schema",
  );
  closeTestDatabase(reopenedDatabase);
});
