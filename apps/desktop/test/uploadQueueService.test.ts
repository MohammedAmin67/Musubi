import assert from "node:assert/strict";
import {
  appendFileSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, normalize, resolve } from "node:path";
import { afterEach, test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import {
  addExclusion,
  getExclusions,
} from "../src/main/repositories/exclusionsRepository.ts";
import { closeDatabase, initializeDatabase } from "../src/main/database.ts";
import { FolderWatcherService } from "../src/main/services/folderWatcherService.ts";
import {
  queueCompletedFile,
  type CompletedFileSnapshot,
} from "../src/main/services/uploadQueueService.ts";

const temporaryDirectories = new Set<string>();
const openDatabases = new Set<DatabaseSync>();
const activeWatchers = new Set<FolderWatcherService>();

function createTemporaryDirectory(): string {
  const directory = mkdtempSync(join(tmpdir(), "musubi-upload-queue-test-"));
  temporaryDirectories.add(directory);
  return directory;
}

function openTestDatabase(userDataDirectory: string): DatabaseSync {
  const database = initializeDatabase(userDataDirectory);
  openDatabases.add(database);
  return database;
}

function closeTestDatabase(database: DatabaseSync): void {
  closeDatabase(database);
  openDatabases.delete(database);
}

function createDatabaseFixture(): {
  root: string;
  userDataDirectory: string;
  database: DatabaseSync;
} {
  const root = createTemporaryDirectory();
  const userDataDirectory = join(root, "user-data");
  return {
    root,
    userDataDirectory,
    database: openTestDatabase(userDataDirectory),
  };
}

function makeSnapshot(filePath: string): CompletedFileSnapshot {
  const absolutePath = resolve(filePath);
  const fileInfo = lstatSync(absolutePath);
  return {
    path: absolutePath,
    pathKey: process.platform === "win32"
      ? normalize(absolutePath).toLocaleLowerCase("en-US")
      : normalize(absolutePath),
    fileName: basename(absolutePath),
    sizeBytes: fileInfo.size,
    modifiedAtMs: Math.trunc(fileInfo.mtimeMs),
    deviceId: fileInfo.dev,
    inode: fileInfo.ino,
    changeTimeMs: fileInfo.ctimeMs,
  };
}

function rowCount(
  database: DatabaseSync,
  table: "tracked_files" | "upload_jobs" | "upload_activity",
): number {
  const row = database.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get();
  if (typeof row?.count !== "number") {
    throw new Error(`Could not read the ${table} row count.`);
  }
  return row.count;
}

function registerCompletedFile(
  database: DatabaseSync,
  filePath: string,
  options?: Parameters<typeof queueCompletedFile>[3],
): ReturnType<typeof queueCompletedFile> {
  return queueCompletedFile(database, filePath, getExclusions, options);
}

async function waitFor(
  predicate: () => boolean,
  description: string,
): Promise<void> {
  const deadline = Date.now() + 5_000;
  while (!predicate()) {
    if (Date.now() >= deadline) {
      assert.fail(`Timed out waiting for ${description}.`);
    }
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 25));
  }
}

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolveDelay) => setTimeout(resolveDelay, milliseconds));
}

afterEach(async () => {
  await Promise.all([...activeWatchers].map((watcher) => watcher.stop()));
  activeWatchers.clear();
  for (const database of openDatabases) {
    closeTestDatabase(database);
  }
  for (const directory of temporaryDirectories) {
    rmSync(directory, { recursive: true, force: true });
    temporaryDirectories.delete(directory);
  }
});

test("registers a completed file and creates a queued upload job", () => {
  const { root, database } = createDatabaseFixture();
  const filePath = join(root, "document.txt");
  const contents = "a completed document";
  writeFileSync(filePath, contents);

  const result = registerCompletedFile(database, filePath);

  assert.equal(result.kind, "queued");
  assert.equal(rowCount(database, "tracked_files"), 1);
  assert.equal(rowCount(database, "upload_jobs"), 1);
  const trackedFile = database.prepare(`
    SELECT path, file_name, size_bytes, modified_at_ms, status, drive_file_id
    FROM tracked_files
  `).get();
  assert.equal(trackedFile?.path, resolve(filePath));
  assert.equal(trackedFile?.file_name, "document.txt");
  assert.equal(trackedFile?.size_bytes, Buffer.byteLength(contents));
  assert.equal(typeof trackedFile?.modified_at_ms, "number");
  assert.equal(trackedFile?.status, "queued");
  assert.equal(trackedFile?.drive_file_id, null);

  const uploadJob = database.prepare(`
    SELECT tracked_file_id, file_name_snapshot, status, total_bytes, transferred_bytes
    FROM upload_jobs
  `).get();
  assert.equal(uploadJob?.tracked_file_id, result.kind === "queued" ? result.trackedFileId : null);
  assert.equal(uploadJob?.file_name_snapshot, "document.txt");
  assert.equal(uploadJob?.status, "queued");
  assert.equal(uploadJob?.total_bytes, Buffer.byteLength(contents));
  assert.equal(uploadJob?.transferred_bytes, 0);
  assert.equal(rowCount(database, "upload_activity"), 0);
});

test("duplicate detection creates only one tracked file and one active job", () => {
  const { root, database } = createDatabaseFixture();
  const filePath = join(root, "duplicate.txt");
  writeFileSync(filePath, "same content");

  const firstResult = registerCompletedFile(database, filePath);
  const duplicateResult = registerCompletedFile(database, filePath);

  assert.equal(firstResult.kind, "queued");
  assert.equal(duplicateResult.kind, "unchanged");
  assert.equal(rowCount(database, "tracked_files"), 1);
  assert.equal(rowCount(database, "upload_jobs"), 1);
});

test("an unchanged backed-up file keeps its Drive metadata and creates no job", () => {
  const { root, database } = createDatabaseFixture();
  const filePath = join(root, "already-backed-up.txt");
  writeFileSync(filePath, "same content");
  const firstResult = registerCompletedFile(database, filePath);
  assert.equal(firstResult.kind, "queued");
  if (firstResult.kind !== "queued") {
    return;
  }

  database.prepare(`
    UPDATE tracked_files
    SET status = 'backed-up', drive_file_id = 'drive-file-1', content_hash = 'hash-1'
    WHERE id = ?
  `).run(firstResult.trackedFileId);
  database.prepare(`
    UPDATE upload_jobs
    SET status = 'completed', transferred_bytes = total_bytes
  `).run();

  const result = registerCompletedFile(database, filePath);
  const trackedFile = database.prepare(`
    SELECT status, drive_file_id, content_hash
    FROM tracked_files WHERE id = ?
  `).get(firstResult.trackedFileId);

  assert.equal(result.kind, "unchanged");
  assert.equal(rowCount(database, "upload_jobs"), 1);
  assert.equal(trackedFile?.status, "backed-up");
  assert.equal(trackedFile?.drive_file_id, "drive-file-1");
  assert.equal(trackedFile?.content_hash, "hash-1");
});

test("a changed file preserves tracked and Drive identity and queues a replacement job", () => {
  const { root, database } = createDatabaseFixture();
  const filePath = join(root, "changed.txt");
  writeFileSync(filePath, "before");
  const firstResult = registerCompletedFile(database, filePath);
  assert.equal(firstResult.kind, "queued");
  if (firstResult.kind !== "queued") {
    return;
  }

  database.prepare(`
    UPDATE tracked_files
    SET drive_file_id = 'drive-file-preserved', content_hash = 'old-hash'
    WHERE id = ?
  `).run(firstResult.trackedFileId);
  appendFileSync(filePath, " after");

  const changedResult = registerCompletedFile(database, filePath);
  const trackedFile = database.prepare(`
    SELECT id, size_bytes, content_hash, drive_file_id, status
    FROM tracked_files WHERE path_key = ?
  `).get(makeSnapshot(filePath).pathKey);
  const jobs = database.prepare(`
    SELECT status, total_bytes, tracked_file_id
    FROM upload_jobs ORDER BY rowid
  `).all();

  assert.equal(changedResult.kind, "queued");
  assert.equal(
    changedResult.kind === "queued" ? changedResult.trackedFileId : null,
    firstResult.trackedFileId,
  );
  assert.equal(rowCount(database, "tracked_files"), 1);
  assert.equal(trackedFile?.id, firstResult.trackedFileId);
  assert.equal(trackedFile?.size_bytes, Buffer.byteLength("before after"));
  assert.equal(trackedFile?.content_hash, null);
  assert.equal(trackedFile?.drive_file_id, "drive-file-preserved");
  assert.equal(trackedFile?.status, "queued");
  assert.deepEqual(jobs.map((job) => job.status), ["cancelled", "queued"]);
  assert.equal(jobs[0]?.tracked_file_id, firstResult.trackedFileId);
  assert.equal(jobs[1]?.total_bytes, Buffer.byteLength("before after"));
});

test("enabled exclusions prevent registration while disabled exclusions do not", () => {
  const { root, database } = createDatabaseFixture();
  const excludedFolder = join(root, "excluded-folder");
  mkdirSync(excludedFolder);
  const folderFile = join(excludedFolder, "nested.txt");
  const excludedFile = join(root, "private.txt");
  const excludedArchive = join(root, "archive.ZIP");
  const allowedFile = join(root, "allowed.txt");
  writeFileSync(folderFile, "excluded by folder");
  writeFileSync(excludedFile, "excluded by file");
  writeFileSync(excludedArchive, "excluded by extension");
  writeFileSync(allowedFile, "disabled rule");

  addExclusion(database, { kind: "folder", path: excludedFolder });
  addExclusion(database, { kind: "file", path: excludedFile });
  addExclusion(database, { kind: "extension", extension: ".zip" });
  addExclusion(database, {
    kind: "file",
    path: allowedFile,
    enabled: false,
  });

  assert.equal(registerCompletedFile(database, folderFile).kind, "excluded");
  assert.equal(registerCompletedFile(database, excludedFile).kind, "excluded");
  assert.equal(registerCompletedFile(database, excludedArchive).kind, "excluded");
  assert.equal(registerCompletedFile(database, allowedFile).kind, "queued");
  assert.equal(rowCount(database, "tracked_files"), 1);
  assert.equal(rowCount(database, "upload_jobs"), 1);
});

test("a file disappearing before commit leaves no tracking or job records", () => {
  const { root, database } = createDatabaseFixture();
  const filePath = join(root, "disappearing.txt");
  writeFileSync(filePath, "content");
  const snapshot = makeSnapshot(filePath);
  const snapshots = [snapshot, snapshot, null];

  const result = registerCompletedFile(database, filePath, {
    readFileSnapshot: () => snapshots.shift() ?? null,
  });

  assert.equal(result.kind, "changed");
  assert.equal(rowCount(database, "tracked_files"), 0);
  assert.equal(rowCount(database, "upload_jobs"), 0);
});

test("a failed job insert rolls back its tracked-file insert", () => {
  const { root, database } = createDatabaseFixture();
  const filePath = join(root, "rollback.txt");
  writeFileSync(filePath, "content");
  database.exec(`
    CREATE TRIGGER reject_upload_job
    BEFORE INSERT ON upload_jobs
    BEGIN
      SELECT RAISE(ABORT, 'forced upload job failure');
    END
  `);

  assert.throws(
    () => registerCompletedFile(database, filePath),
    /forced upload job failure/,
  );
  assert.equal(rowCount(database, "tracked_files"), 0);
  assert.equal(rowCount(database, "upload_jobs"), 0);
});

test("queued jobs persist across database reopen and remain idempotent", () => {
  const { root, userDataDirectory, database: firstDatabase } =
    createDatabaseFixture();
  const filePath = join(root, "persistent.txt");
  writeFileSync(filePath, "persistent content");

  const firstResult = registerCompletedFile(firstDatabase, filePath);
  assert.equal(firstResult.kind, "queued");
  closeTestDatabase(firstDatabase);

  const reopenedDatabase = openTestDatabase(userDataDirectory);
  const duplicateResult = registerCompletedFile(reopenedDatabase, filePath);

  assert.equal(duplicateResult.kind, "unchanged");
  assert.equal(rowCount(reopenedDatabase, "tracked_files"), 1);
  assert.equal(rowCount(reopenedDatabase, "upload_jobs"), 1);
  assert.equal(
    reopenedDatabase.prepare("SELECT status FROM upload_jobs").get()?.status,
    "queued",
  );
});

test("retries a transient SQLite registration failure and queues the file once", async () => {
  const { root, database } = createDatabaseFixture();
  const watchedFolder = join(root, "Downloads");
  mkdirSync(watchedFolder);
  let registrationAttempts = 0;
  database.exec(`
    CREATE TRIGGER fail_first_upload_job
    BEFORE INSERT ON upload_jobs
    BEGIN
      SELECT RAISE(ABORT, 'temporary SQLite failure');
    END
  `);
  const watcher = new FolderWatcherService(
    (filePath) => {
      registrationAttempts += 1;
      try {
        const result = registerCompletedFile(database, filePath);
        if (result.kind === "unavailable" || result.kind === "changed") {
          throw new Error(`Queue registration returned ${result.kind}.`);
        }
      } catch (error) {
        if (registrationAttempts === 1) {
          assert.equal(rowCount(database, "tracked_files"), 0);
          assert.equal(rowCount(database, "upload_jobs"), 0);
          database.exec("DROP TRIGGER fail_first_upload_job");
        }
        throw error;
      }
    },
    {
      stabilityPollIntervalMs: 15,
      stableChecksRequired: 1,
      deliveryRetryDelaysMs: [20],
    },
  );
  activeWatchers.add(watcher);

  await watcher.configure({
    backupEnabled: true,
    watchFolderPath: watchedFolder,
  });
  writeFileSync(join(watchedFolder, "retry-me.txt"), "queue after transient failure");

  await waitFor(
    () => registrationAttempts === 2,
    "the successful retry after SQLite recovers",
  );
  await delay(50);

  assert.equal(rowCount(database, "tracked_files"), 1);
  assert.equal(rowCount(database, "upload_jobs"), 1);
  assert.equal(registrationAttempts, 2);
  assert.equal(
    database.prepare("SELECT status FROM upload_jobs").get()?.status,
    "queued",
  );
});
