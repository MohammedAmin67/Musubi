import { randomUUID } from "node:crypto";
import { normalize } from "node:path";
import {
  ExclusionSchema,
  ExclusionIdInputSchema,
  NewExclusionSchema,
  SetExclusionEnabledInputSchema,
  type Exclusion,
} from "@musubi/contracts";
import type { DatabaseSync } from "node:sqlite";

type DatabaseRow = Record<string, unknown>;

function readString(row: DatabaseRow, column: string): string {
  const value = row[column];
  if (typeof value !== "string") {
    throw new Error(`The database contains an invalid ${column} value.`);
  }
  return value;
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

function toIsoDateTime(epochMilliseconds: number): string {
  const date = new Date(epochMilliseconds);
  if (Number.isNaN(date.getTime())) {
    throw new Error("The database contains an invalid exclusion timestamp.");
  }
  return date.toISOString();
}

function toExclusion(row: DatabaseRow): Exclusion {
  const metadata = {
    id: readString(row, "id"),
    enabled: readBoolean(row, "enabled"),
    createdAt: toIsoDateTime(readInteger(row, "created_at_ms")),
  };
  const kind = readString(row, "kind");

  switch (kind) {
    case "folder":
    case "file":
      return ExclusionSchema.parse({
        ...metadata,
        kind,
        path: readString(row, "path"),
      });
    case "extension":
      return ExclusionSchema.parse({
        ...metadata,
        kind,
        extension: readString(row, "extension"),
      });
    default:
      throw new Error(`The database contains an unsupported exclusion kind "${kind}".`);
  }
}

function getExclusionById(database: DatabaseSync, id: string): Exclusion {
  const row = database.prepare("SELECT * FROM exclusions WHERE id = ?").get(id);
  if (!row) {
    throw new Error(`Exclusion "${id}" was not found.`);
  }
  return toExclusion(row);
}

function pathKey(path: string): string {
  const normalizedPath = normalize(path.trim());
  return process.platform === "win32"
    ? normalizedPath.toLocaleLowerCase("en-US")
    : normalizedPath;
}

export function getExclusions(database: DatabaseSync): Exclusion[] {
  const rows = database.prepare(`
    SELECT * FROM exclusions
    ORDER BY created_at_ms ASC, id ASC
  `).all();

  return ExclusionSchema.array().parse(rows.map(toExclusion));
}

export function addExclusion(database: DatabaseSync, input: unknown): Exclusion {
  const exclusion = NewExclusionSchema.parse(input);
  const id = randomUUID();
  const createdAt = Date.now();

  switch (exclusion.kind) {
    case "folder":
    case "file":
      database.prepare(`
        INSERT INTO exclusions (
          id, kind, path, path_key, enabled, created_at_ms
        ) VALUES (?, ?, ?, ?, ?, ?)
      `).run(
        id,
        exclusion.kind,
        exclusion.path,
        pathKey(exclusion.path),
        exclusion.enabled ? 1 : 0,
        createdAt,
      );
      break;
    case "extension":
      database.prepare(`
        INSERT INTO exclusions (
          id, kind, extension, extension_key, enabled, created_at_ms
        ) VALUES (?, 'extension', ?, ?, ?, ?)
      `).run(
        id,
        exclusion.extension,
        exclusion.extension.toLocaleLowerCase("en-US"),
        exclusion.enabled ? 1 : 0,
        createdAt,
      );
      break;
  }

  return getExclusionById(database, id);
}

export function removeExclusion(database: DatabaseSync, input: unknown): void {
  const { id } = ExclusionIdInputSchema.parse(input);
  const result = database.prepare("DELETE FROM exclusions WHERE id = ?").run(id);
  if (Number(result.changes) !== 1) {
    throw new Error(`Exclusion "${id}" was not found.`);
  }
}

export function setExclusionEnabled(
  database: DatabaseSync,
  input: unknown,
): Exclusion {
  const { id, enabled } = SetExclusionEnabledInputSchema.parse(input);
  const result = database.prepare(
    "UPDATE exclusions SET enabled = ? WHERE id = ?",
  ).run(enabled ? 1 : 0, id);

  if (Number(result.changes) !== 1) {
    throw new Error(`Exclusion "${id}" was not found.`);
  }

  return getExclusionById(database, id);
}
