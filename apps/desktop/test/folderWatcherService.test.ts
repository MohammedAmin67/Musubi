import assert from "node:assert/strict";
import {
  mkdirSync,
  mkdtempSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { afterEach, test } from "node:test";
import {
  FolderWatcherService,
  type FolderWatcherServiceOptions,
} from "../src/main/services/folderWatcherService.ts";

const temporaryDirectories = new Set<string>();
const activeWatchers = new Set<FolderWatcherService>();

function createTemporaryDirectory(): string {
  const directory = mkdtempSync(join(tmpdir(), "musubi-folder-watcher-test-"));
  temporaryDirectories.add(directory);
  return directory;
}

function createWatcher(
  detectedPaths: string[],
  options: FolderWatcherServiceOptions = {},
  onFileDetected: (filePath: string) => void | Promise<void> = (filePath) => {
    detectedPaths.push(filePath);
  },
): FolderWatcherService {
  const watcher = new FolderWatcherService(
    onFileDetected,
    {
      stabilityPollIntervalMs: 15,
      stableChecksRequired: 2,
      ...options,
    },
  );
  activeWatchers.add(watcher);
  return watcher;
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
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}

function delay(milliseconds: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

afterEach(async () => {
  await Promise.all([...activeWatchers].map((watcher) => watcher.stop()));
  activeWatchers.clear();
  for (const directory of temporaryDirectories) {
    rmSync(directory, { recursive: true, force: true });
    temporaryDirectories.delete(directory);
  }
});

test("detects created and renamed files once while ignoring directories and temporary files", async () => {
  const root = createTemporaryDirectory();
  const watchedFolder = join(root, "Downloads");
  mkdirSync(watchedFolder);
  const detectedPaths: string[] = [];
  const watcher = createWatcher(detectedPaths);

  await watcher.configure({
    backupEnabled: true,
    watchFolderPath: watchedFolder,
  });

  const newFile = join(watchedFolder, "new-file.txt");
  writeFileSync(newFile, "new");
  await waitFor(() => detectedPaths.includes(newFile), "a newly created file");
  writeFileSync(newFile, "updated");

  const renamedFile = join(watchedFolder, "renamed-file.txt");
  renameSync(newFile, renamedFile);
  await waitFor(
    () => detectedPaths.includes(renamedFile),
    "a file renamed within the watched folder",
  );

  mkdirSync(join(watchedFolder, "nested-directory"));
  for (const extension of [".crdownload", ".part", ".tmp"]) {
    writeFileSync(join(watchedFolder, `temporary${extension}`), "partial");
  }
  await new Promise((resolve) => setTimeout(resolve, 150));

  assert.deepEqual(
    detectedPaths.map((filePath) => basename(filePath)).sort(),
    ["new-file.txt", "renamed-file.txt"],
  );
});

test("reconciles existing files when monitoring starts after disabled or unavailable settings", async () => {
  const root = createTemporaryDirectory();
  const firstFolder = join(root, "first");
  const secondFolder = join(root, "second");
  const missingFolder = join(root, "missing");
  mkdirSync(firstFolder);
  mkdirSync(secondFolder);
  const detectedPaths: string[] = [];
  const watcher = createWatcher(detectedPaths);

  await watcher.configure({
    backupEnabled: false,
    watchFolderPath: firstFolder,
  });
  const fileCreatedWhileDisabled = join(firstFolder, "disabled.txt");
  writeFileSync(fileCreatedWhileDisabled, "ignored while disabled");
  await watcher.configure({
    backupEnabled: true,
    watchFolderPath: missingFolder,
  });
  await watcher.configure({
    backupEnabled: true,
    watchFolderPath: firstFolder,
  });
  await waitFor(
    () => detectedPaths.includes(fileCreatedWhileDisabled),
    "a file created while monitoring was disabled",
  );
  const firstFile = join(firstFolder, "first.txt");
  writeFileSync(firstFile, "detected");
  await waitFor(() => detectedPaths.includes(firstFile), "the first configured folder");

  await watcher.configure({
    backupEnabled: true,
    watchFolderPath: secondFolder,
  });
  writeFileSync(join(firstFolder, "after-restart.txt"), "ignored");
  const secondFile = join(secondFolder, "second.txt");
  writeFileSync(secondFile, "detected");
  await waitFor(() => detectedPaths.includes(secondFile), "the restarted folder");

  assert.deepEqual(detectedPaths, [fileCreatedWhileDisabled, firstFile, secondFile]);
  await watcher.stop();
  writeFileSync(join(secondFolder, "after-stop.txt"), "ignored");
  await new Promise((resolve) => setTimeout(resolve, 150));
  assert.deepEqual(detectedPaths, [fileCreatedWhileDisabled, firstFile, secondFile]);
});

test("cancels scheduled delivery retries on deletion, reconfiguration, and stop", async () => {
  const root = createTemporaryDirectory();
  const firstFolder = join(root, "first");
  const secondFolder = join(root, "second");
  mkdirSync(firstFolder);
  mkdirSync(secondFolder);
  let attempts = 0;
  const watcher = createWatcher(
    [],
    { deliveryRetryDelaysMs: [250] },
    () => {
      attempts += 1;
      throw new Error("temporary registration failure");
    },
  );

  await watcher.configure({
    backupEnabled: true,
    watchFolderPath: firstFolder,
  });
  const deletedFile = join(firstFolder, "deleted.txt");
  writeFileSync(deletedFile, "retry should be cancelled");
  await waitFor(() => attempts === 1, "the first registration attempt");
  rmSync(deletedFile);
  await delay(300);
  assert.equal(attempts, 1);

  writeFileSync(join(firstFolder, "reconfigured.txt"), "retry should be cancelled");
  await waitFor(() => attempts === 2, "the second registration attempt");
  await watcher.configure({
    backupEnabled: true,
    watchFolderPath: secondFolder,
  });
  await delay(300);
  assert.equal(attempts, 2);

  writeFileSync(join(secondFolder, "stopped.txt"), "retry should be cancelled");
  await waitFor(() => attempts === 3, "the third registration attempt");
  await watcher.stop();
  await delay(300);
  assert.equal(attempts, 3);
});

test("rechecks file stability when it changes during a scheduled delivery retry", async () => {
  const root = createTemporaryDirectory();
  const watchedFolder = join(root, "Downloads");
  mkdirSync(watchedFolder);
  const filePath = join(watchedFolder, "changed-during-retry.txt");
  let attempts = 0;
  const watcher = createWatcher(
    [],
    {
      stabilityPollIntervalMs: 40,
      stableChecksRequired: 2,
      deliveryRetryDelaysMs: [1_000],
    },
    () => {
      attempts += 1;
      if (attempts === 1) {
        throw new Error("temporary registration failure");
      }
    },
  );

  await watcher.configure({
    backupEnabled: true,
    watchFolderPath: watchedFolder,
  });
  writeFileSync(filePath, "initial content");
  await waitFor(() => attempts === 1, "the initial registration failure");

  const changedAt = Date.now();
  writeFileSync(filePath, "changed content with a different size");
  await waitFor(() => attempts === 2, "registration after fresh stability checks");

  assert.ok(
    Date.now() - changedAt < 800,
    "the changed file should be rechecked before the old retry delay expires",
  );
});

test("a stale delivery completion cannot consume a replacement retry", async () => {
  const root = createTemporaryDirectory();
  const watchedFolder = join(root, "Downloads");
  mkdirSync(watchedFolder);
  const filePath = join(watchedFolder, "stale-delivery.txt");
  let attempts = 0;
  let resolveFirstDelivery: () => void = () => {
    assert.fail("The first delivery callback was not started.");
  };
  const firstDelivery = new Promise<void>((resolve) => {
    resolveFirstDelivery = resolve;
  });
  const watcher = createWatcher(
    [],
    {
      stabilityPollIntervalMs: 30,
      stableChecksRequired: 1,
      deliveryRetryDelaysMs: [200],
    },
    () => {
      attempts += 1;
      if (attempts === 1) {
        return firstDelivery;
      }
      if (attempts === 2) {
        throw new Error("replacement delivery should retry");
      }
    },
  );

  await watcher.configure({
    backupEnabled: true,
    watchFolderPath: watchedFolder,
  });
  writeFileSync(filePath, "initial content");
  await waitFor(() => attempts === 1, "the first in-flight delivery");

  writeFileSync(filePath, "updated content");
  await waitFor(() => attempts === 2, "the replacement delivery");
  resolveFirstDelivery();

  await waitFor(() => attempts === 3, "the replacement delivery retry");
});

test("reconciles files already in the folder when monitoring starts", async () => {
  const root = createTemporaryDirectory();
  const watchedFolder = join(root, "Downloads");
  mkdirSync(watchedFolder);
  const existingFile = join(watchedFolder, "existing.txt");
  writeFileSync(existingFile, "present before watcher startup");
  const detectedPaths: string[] = [];
  const watcher = createWatcher(detectedPaths);

  await watcher.configure({
    backupEnabled: true,
    watchFolderPath: watchedFolder,
  });
  await waitFor(
    () => detectedPaths.includes(existingFile),
    "an existing file during startup reconciliation",
  );
  assert.deepEqual(detectedPaths, [existingFile]);
});

test("resets the stability period whenever file size changes", async () => {
  const root = createTemporaryDirectory();
  const watchedFolder = join(root, "Downloads");
  mkdirSync(watchedFolder);
  const filePath = join(watchedFolder, "growing-file.bin");
  const detectedPaths: string[] = [];
  let observedSize = 1;
  let inspectionCount = 0;
  const watcher = createWatcher(detectedPaths, {
    stabilityPollIntervalMs: 100,
    stableChecksRequired: 2,
    inspectFile: async () => {
      inspectionCount += 1;
      return { size: observedSize };
    },
  });

  await watcher.configure({
    backupEnabled: true,
    watchFolderPath: watchedFolder,
  });
  writeFileSync(filePath, "x");

  await waitFor(() => inspectionCount >= 1, "the initial file size check");
  observedSize = 2;
  await waitFor(() => inspectionCount >= 2, "the first size increase");
  assert.equal(detectedPaths.length, 0);

  observedSize = 3;
  await waitFor(() => inspectionCount >= 3, "the second size increase");
  assert.equal(detectedPaths.length, 0);

  await waitFor(() => detectedPaths.includes(filePath), "the stable file");
});

test("cancels a pending check when the file is deleted", async () => {
  const root = createTemporaryDirectory();
  const watchedFolder = join(root, "Downloads");
  mkdirSync(watchedFolder);
  const filePath = join(watchedFolder, "deleted-file.bin");
  const detectedPaths: string[] = [];
  let inspectionCount = 0;
  const watcher = createWatcher(detectedPaths, {
    stableChecksRequired: 100,
    inspectFile: async () => {
      inspectionCount += 1;
      return { size: 1 };
    },
  });

  await watcher.configure({
    backupEnabled: true,
    watchFolderPath: watchedFolder,
  });
  writeFileSync(filePath, "x");
  await waitFor(() => inspectionCount >= 1, "the initial file size check");
  rmSync(filePath);
  await delay(80);

  assert.deepEqual(detectedPaths, []);
});

test("cancels a pending check when the file becomes inaccessible", async () => {
  const root = createTemporaryDirectory();
  const watchedFolder = join(root, "Downloads");
  mkdirSync(watchedFolder);
  const filePath = join(watchedFolder, "inaccessible-file.bin");
  const detectedPaths: string[] = [];
  let inspectionCount = 0;
  const inaccessibleError = Object.assign(new Error("Access denied"), {
    code: "EACCES",
  });
  const watcher = createWatcher(detectedPaths, {
    inspectFile: async () => {
      inspectionCount += 1;
      throw inaccessibleError;
    },
  });

  await watcher.configure({
    backupEnabled: true,
    watchFolderPath: watchedFolder,
  });
  writeFileSync(filePath, "x");
  await waitFor(() => inspectionCount >= 1, "the accessibility check");
  await delay(50);

  assert.deepEqual(detectedPaths, []);
  assert.equal(inspectionCount, 1);
});

test("a stale inspection failure does not cancel a recreated file at the same path", async () => {
  const root = createTemporaryDirectory();
  const watchedFolder = join(root, "Downloads");
  mkdirSync(watchedFolder);
  const filePath = join(watchedFolder, "recreated-file.bin");
  const detectedPaths: string[] = [];
  let rejectFirstInspection: (error: Error) => void = () => {
    assert.fail("The first file inspection was not started.");
  };
  let inspectionCount = 0;
  const firstInspection = new Promise<{ size: number }>((_resolve, reject) => {
    rejectFirstInspection = reject;
  });
  const watcher = createWatcher(detectedPaths, {
    stableChecksRequired: 1,
    inspectFile: async () => {
      inspectionCount += 1;
      if (inspectionCount === 1) {
        return firstInspection;
      }
      return { size: 1 };
    },
  });

  await watcher.configure({
    backupEnabled: true,
    watchFolderPath: watchedFolder,
  });
  writeFileSync(filePath, "old");
  await waitFor(() => inspectionCount === 1, "the original file inspection");

  rmSync(filePath);
  await delay(250);
  writeFileSync(filePath, "new");
  await waitFor(() => inspectionCount >= 2, "the recreated file inspection");

  rejectFirstInspection(new Error("The deleted file inspection failed."));
  await waitFor(
    () => detectedPaths.includes(filePath),
    "completion of the recreated file",
  );
  assert.deepEqual(detectedPaths, [filePath]);
});

test("cleans up pending checks when the watcher stops", async () => {
  const root = createTemporaryDirectory();
  const watchedFolder = join(root, "Downloads");
  mkdirSync(watchedFolder);
  const filePath = join(watchedFolder, "unfinished-file.bin");
  const detectedPaths: string[] = [];
  let inspectionCount = 0;
  const watcher = createWatcher(detectedPaths, {
    stableChecksRequired: 100,
    inspectFile: async () => {
      inspectionCount += 1;
      return { size: 1 };
    },
  });

  await watcher.configure({
    backupEnabled: true,
    watchFolderPath: watchedFolder,
  });
  writeFileSync(filePath, "x");
  await waitFor(() => inspectionCount >= 1, "the initial file size check");
  await watcher.stop();
  const inspectionsAtStop = inspectionCount;
  await delay(60);

  assert.deepEqual(detectedPaths, []);
  assert.equal(inspectionCount, inspectionsAtStop);
});

test("cleans up pending checks when the watched folder is reconfigured", async () => {
  const root = createTemporaryDirectory();
  const firstFolder = join(root, "first");
  const secondFolder = join(root, "second");
  mkdirSync(firstFolder);
  mkdirSync(secondFolder);
  const detectedPaths: string[] = [];
  let inspectionCount = 0;
  const watcher = createWatcher(detectedPaths, {
    stableChecksRequired: 100,
    inspectFile: async () => {
      inspectionCount += 1;
      return { size: 1 };
    },
  });

  await watcher.configure({
    backupEnabled: true,
    watchFolderPath: firstFolder,
  });
  writeFileSync(join(firstFolder, "unfinished-file.bin"), "x");
  await waitFor(() => inspectionCount >= 1, "the initial file size check");

  await watcher.configure({
    backupEnabled: true,
    watchFolderPath: secondFolder,
  });
  const inspectionsAfterReconfigure = inspectionCount;
  await delay(60);

  assert.deepEqual(detectedPaths, []);
  assert.equal(inspectionCount, inspectionsAfterReconfigure);
});

