import { randomUUID } from "node:crypto";
import { accessSync, constants as fsConstants, lstatSync } from "node:fs";
import {
  basename,
  isAbsolute,
  normalize,
  posix,
  resolve,
  win32,
} from "node:path";
import type { DatabaseSync } from "node:sqlite";
import type { Exclusion } from "@musubi/contracts";

export interface CompletedFileSnapshot {
  path: string;
  pathKey: string;
  fileName: string;
  sizeBytes: number;
  modifiedAtMs: number;
  deviceId: number;
  inode: number;
  changeTimeMs: number;
}

export interface UploadQueueServiceOptions {
  readFileSnapshot?: (filePath: string) => CompletedFileSnapshot | null;
}

export type QueueCompletedFileResult =
  | {
      kind: "queued";
      trackedFileId: string;
      uploadJobId: string;
    }
  | {
      kind: "unchanged" | "excluded" | "unavailable" | "changed";
    };

interface TrackedFileRow {
  id: string;
  sizeBytes: number;
  modifiedAtMs: number | null;
  contentHash: string | null;
  status: string;
}

type DatabaseRow = Record<string, unknown>;

function getErrorCode(error: unknown): string | undefined {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string"
  ) {
    return error.code;
  }
  return undefined;
}

function isUnavailableFileError(error: unknown): boolean {
  return ["EACCES", "EBUSY", "EISDIR", "ENOENT", "ENOTDIR", "EPERM"].includes(
    getErrorCode(error) ?? "",
  );
}

function getPathKey(filePath: string): string {
  const normalizedPath = normalize(filePath.trim());
  return process.platform === "win32"
    ? normalizedPath.toLocaleLowerCase("en-US")
    : normalizedPath;
}

function readFileSnapshot(filePath: string): CompletedFileSnapshot | null {
  if (!isAbsolute(filePath)) {
    throw new TypeError("A completed file path must be absolute.");
  }

  const absolutePath = resolve(filePath);
  try {
    const fileInfo = lstatSync(absolutePath);
    if (!fileInfo.isFile()) {
      return null;
    }
    accessSync(absolutePath, fsConstants.R_OK);

    const sizeBytes = fileInfo.size;
    const modifiedAtMs = Math.trunc(fileInfo.mtimeMs);
    if (
      !Number.isSafeInteger(sizeBytes) ||
      sizeBytes < 0 ||
      !Number.isSafeInteger(modifiedAtMs) ||
      modifiedAtMs < 0
    ) {
      throw new Error("The completed file has unsupported filesystem metadata.");
    }

    return {
      path: absolutePath,
      pathKey: getPathKey(absolutePath),
      fileName: basename(absolutePath),
      sizeBytes,
      modifiedAtMs,
      deviceId: fileInfo.dev,
      inode: fileInfo.ino,
      changeTimeMs: fileInfo.ctimeMs,
    };
  } catch (error) {
    if (isUnavailableFileError(error)) {
      return null;
    }
    throw error;
  }
}

function snapshotsMatch(
  first: CompletedFileSnapshot,
  current: CompletedFileSnapshot | null,
): boolean {
  return (
    current !== null &&
    first.pathKey === current.pathKey &&
    first.sizeBytes === current.sizeBytes &&
    first.modifiedAtMs === current.modifiedAtMs &&
    first.deviceId === current.deviceId &&
    first.inode === current.inode &&
    first.changeTimeMs === current.changeTimeMs
  );
}

function isWindowsStylePath(filePath: string): boolean {
  return (
    /^[A-Za-z]:[\\/]/.test(filePath) ||
    filePath.startsWith("\\\\") ||
    /^\/\/[^/]/.test(filePath)
  );
}

function pathsMatch(
  filePath: string,
  exclusionPath: string,
  includeDescendants: boolean,
): boolean {
  const windowsPaths =
    process.platform === "win32" ||
    isWindowsStylePath(filePath) ||
    isWindowsStylePath(exclusionPath);
  const normalizePath = windowsPaths ? win32.resolve : posix.resolve;
  let normalizedFilePath = normalizePath(filePath.trim());
  let normalizedExclusionPath = normalizePath(exclusionPath.trim());
  const separator = windowsPaths ? win32.sep : posix.sep;

  if (windowsPaths) {
    normalizedFilePath = normalizedFilePath.toLowerCase();
    normalizedExclusionPath = normalizedExclusionPath.toLowerCase();
  }

  if (normalizedFilePath === normalizedExclusionPath) {
    return true;
  }
  if (!includeDescendants) {
    return false;
  }

  const folderPrefix = normalizedExclusionPath.endsWith(separator)
    ? normalizedExclusionPath
    : `${normalizedExclusionPath}${separator}`;
  return normalizedFilePath.startsWith(folderPrefix);
}

function isExcluded(filePath: string, exclusions: readonly Exclusion[]): boolean {
  return exclusions.some((exclusion) => {
    if (!exclusion.enabled) {
      return false;
    }

    switch (exclusion.kind) {
      case "folder":
        return pathsMatch(filePath, exclusion.path, true);
      case "file":
        return pathsMatch(filePath, exclusion.path, false);
      case "extension":
        return filePath.toLowerCase().endsWith(exclusion.extension.toLowerCase());
    }
  });
}

function readTrackedFile(row: DatabaseRow | undefined): TrackedFileRow | undefined {
  if (!row) {
    return undefined;
  }
  if (
    typeof row.id !== "string" ||
    typeof row.size_bytes !== "number" ||
    !Number.isSafeInteger(row.size_bytes) ||
    row.size_bytes < 0 ||
    (row.modified_at_ms !== null &&
      (typeof row.modified_at_ms !== "number" ||
        !Number.isSafeInteger(row.modified_at_ms) ||
        row.modified_at_ms < 0)) ||
    (row.content_hash !== null && typeof row.content_hash !== "string") ||
    typeof row.status !== "string"
  ) {
    throw new Error("The database contains an invalid tracked file record.");
  }

  return {
    id: row.id,
    sizeBytes: row.size_bytes,
    modifiedAtMs: row.modified_at_ms,
    contentHash: row.content_hash,
    status: row.status,
  };
}

function hasActiveJob(database: DatabaseSync, trackedFileId: string): boolean {
  return Boolean(database.prepare(`
    SELECT id
    FROM upload_jobs
    WHERE tracked_file_id = ?
      AND status IN ('queued', 'uploading', 'retrying')
    LIMIT 1
  `).get(trackedFileId));
}

function cancelActiveJobs(
  database: DatabaseSync,
  trackedFileId: string,
  updatedAtMs: number,
): void {
  database.prepare(`
    UPDATE upload_jobs
    SET status = 'cancelled',
        next_retry_at_ms = NULL,
        message = 'File changed before the previous upload completed.',
        updated_at_ms = ?
    WHERE tracked_file_id = ?
      AND status IN ('queued', 'uploading', 'retrying')
  `).run(updatedAtMs, trackedFileId);
}

function createUploadJob(
  database: DatabaseSync,
  trackedFileId: string,
  snapshot: CompletedFileSnapshot,
  createdAtMs: number,
): string {
  const uploadJobId = randomUUID();
  database.prepare(`
    INSERT INTO upload_jobs (
      id,
      tracked_file_id,
      file_name_snapshot,
      status,
      total_bytes,
      transferred_bytes,
      created_at_ms,
      updated_at_ms
    )
    VALUES (?, ?, ?, 'queued', ?, 0, ?, ?)
  `).run(
    uploadJobId,
    trackedFileId,
    snapshot.fileName,
    snapshot.sizeBytes,
    createdAtMs,
    createdAtMs,
  );
  return uploadJobId;
}

function updateTrackedFile(
  database: DatabaseSync,
  trackedFileId: string,
  snapshot: CompletedFileSnapshot,
  updatedAtMs: number,
  status: string,
  contentHash: string | null,
): void {
  database.prepare(`
    UPDATE tracked_files
    SET path = ?,
        file_name = ?,
        size_bytes = ?,
        modified_at_ms = ?,
        content_hash = ?,
        status = ?,
        last_seen_at_ms = ?,
        updated_at_ms = ?
    WHERE id = ?
  `).run(
    snapshot.path,
    snapshot.fileName,
    snapshot.sizeBytes,
    snapshot.modifiedAtMs,
    contentHash,
    status,
    updatedAtMs,
    updatedAtMs,
    trackedFileId,
  );
}

function insertTrackedFile(
  database: DatabaseSync,
  trackedFileId: string,
  snapshot: CompletedFileSnapshot,
  createdAtMs: number,
): void {
  database.prepare(`
    INSERT INTO tracked_files (
      id,
      path,
      path_key,
      file_name,
      size_bytes,
      modified_at_ms,
      content_hash,
      drive_file_id,
      status,
      last_seen_at_ms,
      created_at_ms,
      updated_at_ms
    )
    VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, 'queued', ?, ?, ?)
  `).run(
    trackedFileId,
    snapshot.path,
    snapshot.pathKey,
    snapshot.fileName,
    snapshot.sizeBytes,
    snapshot.modifiedAtMs,
    createdAtMs,
    createdAtMs,
    createdAtMs,
  );
}

export function queueCompletedFile(
  database: DatabaseSync,
  filePath: string,
  readExclusions: (database: DatabaseSync) => Exclusion[],
  options: UploadQueueServiceOptions = {},
): QueueCompletedFileResult {
  const inspectFile = options.readFileSnapshot ?? readFileSnapshot;
  const initialSnapshot = inspectFile(filePath);
  if (!initialSnapshot) {
    return { kind: "unavailable" };
  }

  database.exec("BEGIN IMMEDIATE");
  let transactionOpen = true;
  try {
    if (isExcluded(initialSnapshot.path, readExclusions(database))) {
      database.exec("COMMIT");
      transactionOpen = false;
      return { kind: "excluded" };
    }

    if (!snapshotsMatch(initialSnapshot, inspectFile(filePath))) {
      database.exec("COMMIT");
      transactionOpen = false;
      return { kind: "changed" };
    }

    const existing = readTrackedFile(database.prepare(`
      SELECT id, size_bytes, modified_at_ms, content_hash, status
      FROM tracked_files
      WHERE path_key = ?
    `).get(initialSnapshot.pathKey));
    const now = Date.now();
    let trackedFileId: string;
    let shouldQueue = false;
    let result: QueueCompletedFileResult = { kind: "unchanged" };
    let contentHash: string | null = null;

    if (!existing) {
      trackedFileId = randomUUID();
      insertTrackedFile(database, trackedFileId, initialSnapshot, now);
      shouldQueue = true;
    } else {
      trackedFileId = existing.id;
      const changed =
        existing.sizeBytes !== initialSnapshot.sizeBytes ||
        existing.modifiedAtMs !== initialSnapshot.modifiedAtMs;
      const activeJobExists = hasActiveJob(database, trackedFileId);

      if (changed) {
        cancelActiveJobs(database, trackedFileId, now);
        shouldQueue = true;
      } else {
        shouldQueue = existing.status !== "backed-up" && !activeJobExists;
      }

      contentHash = changed ? null : existing.contentHash;
      const nextStatus = shouldQueue ? "queued" : existing.status;
      updateTrackedFile(
        database,
        trackedFileId,
        initialSnapshot,
        now,
        nextStatus,
        contentHash,
      );
    }

    let uploadJobId: string | undefined;
    if (shouldQueue) {
      uploadJobId = createUploadJob(database, trackedFileId, initialSnapshot, now);
      result = { kind: "queued", trackedFileId, uploadJobId };
    }

    if (!snapshotsMatch(initialSnapshot, inspectFile(filePath))) {
      database.exec("ROLLBACK");
      transactionOpen = false;
      return { kind: "changed" };
    }

    database.exec("COMMIT");
    transactionOpen = false;
    return result;
  } catch (error) {
    if (transactionOpen) {
      try {
        database.exec("ROLLBACK");
      } catch (rollbackError) {
        throw new AggregateError(
          [error, rollbackError],
          "File tracking failed and its transaction could not be rolled back.",
        );
      }
    }
    throw error;
  }
}
