import { access, lstat } from "node:fs/promises";
import { constants as fsConstants } from "node:fs";
import { extname, isAbsolute, resolve } from "node:path";
import { watch, type FSWatcher } from "chokidar";
import type { Settings } from "@musubi/contracts";

const ignoredTemporaryExtensions = new Set([".crdownload", ".part", ".tmp"]);
const DEFAULT_STABILITY_POLL_INTERVAL_MS = 500;
const DEFAULT_STABLE_CHECKS_REQUIRED = 3;
const DEFAULT_DELIVERY_RETRY_DELAYS_MS = [1_000, 2_000, 4_000];

export interface InspectedFile {
  size: number;
}

export interface FolderWatcherServiceOptions {
  stabilityPollIntervalMs?: number;
  stableChecksRequired?: number;
  inspectFile?: (filePath: string) => Promise<InspectedFile | null>;
  deliveryRetryDelaysMs?: readonly number[];
}

interface PendingFileCheck {
  key: string;
  filePath: string;
  timer: ReturnType<typeof setInterval>;
  previousSize: number | undefined;
  stableChecks: number;
  checking: boolean;
}

interface PendingDelivery {
  key: string;
  filePath: string;
  attempts: number;
  timer: ReturnType<typeof setTimeout> | undefined;
  inFlight: boolean;
}

async function inspectRegularFile(filePath: string): Promise<InspectedFile | null> {
  const fileInfo = await lstat(filePath);
  if (!fileInfo.isFile()) {
    return null;
  }

  await access(filePath, fsConstants.R_OK);
  return { size: fileInfo.size };
}

function pathKey(filePath: string): string {
  const normalizedPath = resolve(filePath);
  return process.platform === "win32"
    ? normalizedPath.toLowerCase()
    : normalizedPath;
}

function isTemporaryFile(filePath: string): boolean {
  return ignoredTemporaryExtensions.has(extname(filePath).toLowerCase());
}

export class FolderWatcherService {
  private watcher: FSWatcher | undefined;
  private readonly completedPaths = new Set<string>();
  private readonly pendingChecks = new Map<string, PendingFileCheck>();
  private readonly pendingDeliveries = new Map<string, PendingDelivery>();
  private lifecycle: Promise<void> = Promise.resolve();
  private readonly onFileDetected: (filePath: string) => void | Promise<void>;
  private readonly stabilityPollIntervalMs: number;
  private readonly stableChecksRequired: number;
  private readonly inspectFile: (filePath: string) => Promise<InspectedFile | null>;
  private readonly deliveryRetryDelaysMs: readonly number[];

  constructor(
    onFileDetected: (filePath: string) => void | Promise<void>,
    options: FolderWatcherServiceOptions = {},
  ) {
    this.onFileDetected = onFileDetected;
    this.stabilityPollIntervalMs =
      options.stabilityPollIntervalMs ?? DEFAULT_STABILITY_POLL_INTERVAL_MS;
    this.stableChecksRequired =
      options.stableChecksRequired ?? DEFAULT_STABLE_CHECKS_REQUIRED;
    this.inspectFile = options.inspectFile ?? inspectRegularFile;
    this.deliveryRetryDelaysMs =
      options.deliveryRetryDelaysMs ?? DEFAULT_DELIVERY_RETRY_DELAYS_MS;

    if (
      !Number.isSafeInteger(this.stabilityPollIntervalMs) ||
      this.stabilityPollIntervalMs < 1 ||
      !Number.isSafeInteger(this.stableChecksRequired) ||
      this.stableChecksRequired < 1 ||
      this.deliveryRetryDelaysMs.some(
        (delay) => !Number.isSafeInteger(delay) || delay < 1,
      )
    ) {
      throw new RangeError("Folder watcher stability timing must use positive integers.");
    }
  }

  configure(settings: Pick<Settings, "backupEnabled" | "watchFolderPath">): Promise<void> {
    const operation = this.lifecycle.then(() => this.applyConfiguration(settings));
    this.lifecycle = operation.catch((error: unknown) => {
      console.error("Failed to configure the Musubi folder watcher:", error);
    });
    return this.lifecycle;
  }

  stop(): Promise<void> {
    const operation = this.lifecycle.then(() => this.stopCurrentWatcher());
    this.lifecycle = operation.catch((error: unknown) => {
      console.error("Failed to stop the Musubi folder watcher:", error);
    });
    return this.lifecycle;
  }

  private async applyConfiguration(
    settings: Pick<Settings, "backupEnabled" | "watchFolderPath">,
  ): Promise<void> {
    await this.stopCurrentWatcher();
    this.completedPaths.clear();

    const configuredPath = settings.watchFolderPath?.trim();
    if (!settings.backupEnabled || !configuredPath) {
      return;
    }

    if (!isAbsolute(configuredPath)) {
      console.warn("The configured Musubi Downloads folder path is not absolute.");
      return;
    }

    const folderPath = resolve(configuredPath);
    try {
      await access(folderPath, fsConstants.R_OK | fsConstants.X_OK);
      if (!(await lstat(folderPath)).isDirectory()) {
        console.warn("The configured Musubi Downloads path is not a directory.");
        return;
      }
    } catch (error) {
      console.warn("The configured Musubi Downloads folder is unavailable:", error);
      return;
    }

    try {
      const watcher = watch(folderPath, {
        ignoreInitial: false,
        persistent: true,
        followSymlinks: false,
      });
      this.watcher = watcher;
      const ready = new Promise<void>((resolveReady, rejectReady) => {
        watcher.once("ready", resolveReady);
        watcher.once("error", rejectReady);
      });
      watcher.on("add", (filePath) => {
        if (this.watcher === watcher) {
          this.handleAddedFile(filePath);
        }
      });
      watcher.on("unlink", (filePath) => {
        if (this.watcher !== watcher) {
          return;
        }
        const key = pathKey(filePath);
        this.cancelPendingCheck(key);
        this.cancelPendingDelivery(key);
        this.completedPaths.delete(key);
      });
      watcher.on("change", (filePath) => {
        if (this.watcher !== watcher) {
          return;
        }
        const key = pathKey(filePath);
        this.cancelPendingCheck(key);
        this.cancelPendingDelivery(key);
        this.completedPaths.delete(key);
        this.handleAddedFile(filePath);
      });
      watcher.on("error", (error: unknown) => {
        console.error("Musubi folder watcher error:", error);
      });
      try {
        await ready;
      } catch (error) {
        console.error("Musubi could not initialize the folder watcher:", error);
        await this.stopCurrentWatcher();
      }
    } catch (error) {
      console.error("Could not start the Musubi folder watcher:", error);
    }
  }

  private handleAddedFile(filePath: string): void {
    if (isTemporaryFile(filePath)) {
      return;
    }

    const key = pathKey(filePath);
    if (
      this.completedPaths.has(key) ||
      this.pendingChecks.has(key) ||
      this.pendingDeliveries.has(key)
    ) {
      return;
    }

    const pendingCheck: PendingFileCheck = {
      key,
      filePath: resolve(filePath),
      timer: setInterval(
        () => void this.checkFileStability(pendingCheck),
        this.stabilityPollIntervalMs,
      ),
      previousSize: undefined,
      stableChecks: 0,
      checking: false,
    };
    this.pendingChecks.set(key, pendingCheck);
    void this.checkFileStability(pendingCheck);
  }

  private async checkFileStability(pendingCheck: PendingFileCheck): Promise<void> {
    if (
      pendingCheck.checking ||
      this.pendingChecks.get(pendingCheck.key) !== pendingCheck
    ) {
      return;
    }

    pendingCheck.checking = true;
    try {
      const fileInfo = await this.inspectFile(pendingCheck.filePath);
      if (this.pendingChecks.get(pendingCheck.key) !== pendingCheck) {
        return;
      }

      if (!fileInfo) {
        this.cancelPendingCheck(pendingCheck.key);
        return;
      }

      if (
        pendingCheck.previousSize === undefined ||
        pendingCheck.previousSize !== fileInfo.size
      ) {
        pendingCheck.previousSize = fileInfo.size;
        pendingCheck.stableChecks = 0;
        return;
      }

      pendingCheck.stableChecks += 1;
      if (pendingCheck.stableChecks < this.stableChecksRequired) {
        return;
      }

      this.cancelPendingCheck(pendingCheck.key);
      this.startDelivery(pendingCheck.key, pendingCheck.filePath);
    } catch (error) {
      if (this.pendingChecks.get(pendingCheck.key) === pendingCheck) {
        this.cancelPendingCheck(pendingCheck.key);
      }
      console.warn("Could not verify a Musubi Downloads file is ready:", error);
    } finally {
      pendingCheck.checking = false;
    }
  }

  private startDelivery(key: string, filePath: string): void {
    const pendingDelivery: PendingDelivery = {
      key,
      filePath,
      attempts: 0,
      timer: undefined,
      inFlight: false,
    };
    this.pendingDeliveries.set(key, pendingDelivery);
    void this.attemptDelivery(pendingDelivery);
  }

  private async attemptDelivery(pendingDelivery: PendingDelivery): Promise<void> {
    if (
      pendingDelivery.inFlight ||
      this.pendingDeliveries.get(pendingDelivery.key) !== pendingDelivery
    ) {
      return;
    }

    pendingDelivery.inFlight = true;
    try {
      await this.onFileDetected(pendingDelivery.filePath);
      if (this.pendingDeliveries.get(pendingDelivery.key) === pendingDelivery) {
        this.pendingDeliveries.delete(pendingDelivery.key);
        this.completedPaths.add(pendingDelivery.key);
      }
    } catch (error) {
      if (this.pendingDeliveries.get(pendingDelivery.key) !== pendingDelivery) {
        return;
      }

      if (pendingDelivery.attempts >= this.deliveryRetryDelaysMs.length) {
        this.pendingDeliveries.delete(pendingDelivery.key);
        console.error(
          "Musubi could not register a completed file after retrying:",
          error,
        );
        return;
      }

      const delayMs = this.deliveryRetryDelaysMs[pendingDelivery.attempts];
      pendingDelivery.attempts += 1;
      console.warn(
        `Musubi will retry completed file registration in ${delayMs} ms:`,
        error,
      );
      pendingDelivery.timer = setTimeout(() => {
        pendingDelivery.timer = undefined;
        void this.attemptDelivery(pendingDelivery);
      }, delayMs);
    } finally {
      pendingDelivery.inFlight = false;
    }
  }

  private cancelPendingCheck(key: string): void {
    const pendingCheck = this.pendingChecks.get(key);
    if (!pendingCheck) {
      return;
    }

    clearInterval(pendingCheck.timer);
    this.pendingChecks.delete(key);
  }

  private cancelPendingDelivery(key: string): void {
    const pendingDelivery = this.pendingDeliveries.get(key);
    if (!pendingDelivery) {
      return;
    }

    if (pendingDelivery.timer) {
      clearTimeout(pendingDelivery.timer);
    }
    this.pendingDeliveries.delete(key);
  }

  private async stopCurrentWatcher(): Promise<void> {
    for (const key of this.pendingChecks.keys()) {
      this.cancelPendingCheck(key);
    }
    for (const key of this.pendingDeliveries.keys()) {
      this.cancelPendingDelivery(key);
    }
    this.completedPaths.clear();

    const watcher = this.watcher;
    this.watcher = undefined;
    if (watcher) {
      try {
        await watcher.close();
      } catch (error) {
        console.error("Could not close the Musubi folder watcher:", error);
      }
    }
  }
}
