import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, test } from "node:test";
import { loadDevelopmentEnvironment } from "../src/main/services/developmentEnvironment.ts";

const temporaryDirectories = new Set<string>();
const environmentKeys = new Set<string>();

function createEnvironmentFile(contents: string): string {
  const directory = mkdtempSync(join(tmpdir(), "musubi-env-test-"));
  temporaryDirectories.add(directory);
  const environmentFile = join(directory, ".env");
  writeFileSync(environmentFile, contents);
  return environmentFile;
}

afterEach(() => {
  for (const key of environmentKeys) {
    delete process.env[key];
  }
  environmentKeys.clear();

  for (const directory of temporaryDirectories) {
    rmSync(directory, { recursive: true, force: true });
  }
  temporaryDirectories.clear();
});

test("loads values from a development environment file", () => {
  const key = "MUSUBI_TEST_ENV_FILE_VALUE";
  environmentKeys.add(key);
  delete process.env[key];
  const environmentFile = createEnvironmentFile(`${key}=from-file\n`);

  loadDevelopmentEnvironment(environmentFile, false);

  assert.equal(process.env[key], "from-file");
});

test("preserves values already provided by the shell", () => {
  const key = "MUSUBI_TEST_ENV_PRECEDENCE";
  environmentKeys.add(key);
  process.env[key] = "from-shell";
  const environmentFile = createEnvironmentFile(`${key}=from-file\n`);

  loadDevelopmentEnvironment(environmentFile, false);

  assert.equal(process.env[key], "from-shell");
});

test("does not fail when the development environment file is missing", () => {
  const directory = mkdtempSync(join(tmpdir(), "musubi-env-test-"));
  temporaryDirectories.add(directory);

  assert.doesNotThrow(() =>
    loadDevelopmentEnvironment(join(directory, ".env"), false),
  );
});

test("does not load an environment file in packaged builds", () => {
  const key = "MUSUBI_TEST_PACKAGED_ENV_FILE";
  environmentKeys.add(key);
  delete process.env[key];
  const environmentFile = createEnvironmentFile(`${key}=from-file\n`);

  loadDevelopmentEnvironment(environmentFile, true);

  assert.equal(process.env[key], undefined);
});
