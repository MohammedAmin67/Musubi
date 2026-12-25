import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  safeStorage,
  shell,
  type IpcMainInvokeEvent
} from "electron";
import { basename, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { DatabaseSync } from "node:sqlite";
import {
  AppInfoSchema,
  AppVersionSchema,
  DashboardSnapshotSchema,
  ExclusionIdInputSchema,
  ExclusionSchema,
  DriveConnectionSchema,
  NoInputSchema,
  NewExclusionSchema,
  SetExclusionEnabledInputSchema,
  SettingsPatchSchema,
  SettingsSchema,
} from "@musubi/contracts";
import { closeDatabase, initializeDatabase } from "./database";
import { loadDevelopmentEnvironment } from "./services/developmentEnvironment";
import { FolderWatcherService } from "./services/folderWatcherService";
import { loadGoogleOAuthClientId } from "./services/googleOAuthConfig";
import { GoogleOAuthService } from "./services/googleOAuthService";
import { GoogleTokenStore } from "./services/googleTokenStore";
import { queueCompletedFile } from "./services/uploadQueueService";
import { getDashboardSnapshot } from "./repositories/dashboardRepository";
import {
  addExclusion,
  getExclusions,
  removeExclusion,
  setExclusionEnabled,
} from "./repositories/exclusionsRepository";
import { getSettings, updateSettings } from "./repositories/settingsRepository";

const rendererPath = join(__dirname, "../renderer/index.html");
let rendererTarget: URL | undefined;
let mainWindow: BrowserWindow | null = null;
let database: DatabaseSync | undefined;
let googleOAuthClientId: string | undefined;
let googleOAuthService: GoogleOAuthService | undefined;
let shutdownStarted = false;
const folderWatcher = new FolderWatcherService((filePath) => {
  const result = queueCompletedFile(requireDatabase(), filePath, getExclusions);
  if (result.kind === "unavailable" || result.kind === "changed") {
    throw new Error(
      `The completed file could not be safely queued (${result.kind}).`,
    );
  }
  if (result.kind === "queued") {
    console.info(`Queued completed file: ${basename(filePath)}`);
  }
});

function isLoopbackHost(hostname: string): boolean {
  return ["localhost", "127.0.0.1", "[::1]"].includes(hostname);
}

function resolveRendererTarget(): URL {
  const rendererUrl = app.isPackaged
    ? undefined
    : process.env.ELECTRON_RENDERER_URL;

  if (rendererUrl) {
    const target = new URL(rendererUrl);
    if (
      target.protocol !== "http:" ||
      !isLoopbackHost(target.hostname) ||
      target.username.length > 0 ||
      target.password.length > 0
    ) {
      throw new Error("The development renderer URL must be a local HTTP URL.");
    }

    return target;
  }

  return pathToFileURL(rendererPath);
}

function isTrustedRendererUrl(candidateUrl: string): boolean {
  if (!rendererTarget) {
    return false;
  }

  let candidate: URL;
  try {
    candidate = new URL(candidateUrl);
  } catch {
    return false;
  }

  if (candidate.username.length > 0 || candidate.password.length > 0) {
    return false;
  }

  if (rendererTarget.protocol === "file:") {
    return (
      candidate.protocol === "file:" &&
      candidate.host === rendererTarget.host &&
      candidate.pathname === rendererTarget.pathname
    );
  }

  return candidate.origin === rendererTarget.origin;
}

function isTrustedIpcSender(event: IpcMainInvokeEvent): boolean {
  const window = mainWindow;
  if (
    !window ||
    window.isDestroyed() ||
    event.sender !== window.webContents ||
    event.senderFrame !== event.sender.mainFrame
  ) {
    return false;
  }

  return isTrustedRendererUrl(event.senderFrame.url);
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function requireDatabase(): DatabaseSync {
  if (!database) {
    throw new Error("The Musubi database has not been initialized.");
  }
  return database;
}

function requireGoogleOAuthService(): GoogleOAuthService {
  if (!googleOAuthService) {
    throw new Error("Google sign-in has not been initialized.");
  }
  return googleOAuthService;
}

function assertTrustedIpc(event: IpcMainInvokeEvent): void {
  if (!isTrustedIpcSender(event)) {
    throw new Error("Rejected IPC request from an untrusted renderer.");
  }
}

function createWindow(): void {
  if (!rendererTarget) {
    throw new Error("The renderer target has not been initialized.");
  }

  const target = rendererTarget;
  const window = new BrowserWindow({
    width: 1100,
    height: 760,
    webPreferences: {
      preload: join(__dirname, "../preload/index.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  mainWindow = window;

  window.webContents.on("will-frame-navigate", (event) => {
    if (!isTrustedRendererUrl(event.url)) {
      event.preventDefault();
    }
  });

  window.webContents.on("will-redirect", (event) => {
    if (!isTrustedRendererUrl(event.url)) {
      event.preventDefault();
    }
  });

  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));

  window.on("closed", () => {
    if (mainWindow === window) {
      mainWindow = null;
    }
  });

  const loadPromise =
    target.protocol === "file:"
      ? window.loadFile(rendererPath)
      : window.loadURL(target.href);

  void loadPromise.catch((error: unknown) => {
    if (window.isDestroyed() || mainWindow !== window) {
      return;
    }

    const message = describeError(error);
    console.error(`Failed to load renderer from ${target.href}:`, error);
    window.destroy();
    dialog.showErrorBox(
      "Musubi failed to start",
      `The application window could not be loaded.\n\n${message}`
    );
    app.quit();
  });
}

ipcMain.handle("app:get-version", (event) => {
  assertTrustedIpc(event);
  return AppVersionSchema.parse(app.getVersion());
});

ipcMain.handle("app:get-info", (event) => {
  assertTrustedIpc(event);
  return AppInfoSchema.parse({
    name: "Musubi",
    version: app.getVersion(),
    platform: process.platform,
  });
});

ipcMain.handle("dashboard:get-snapshot", async (event) => {
  assertTrustedIpc(event);
  const activeDatabase = requireDatabase();
  const snapshot = getDashboardSnapshot(
    activeDatabase,
    getSettings(activeDatabase),
  );
  snapshot.driveConnection = DriveConnectionSchema.parse(
    await requireGoogleOAuthService().getConnection(),
  );
  return DashboardSnapshotSchema.parse(snapshot);
});

ipcMain.handle("drive:get-connection", async (event, input: unknown) => {
  assertTrustedIpc(event);
  NoInputSchema.parse(input);
  return DriveConnectionSchema.parse(
    await requireGoogleOAuthService().getConnection(),
  );
});

ipcMain.handle("drive:connect", (event, input: unknown) => {
  assertTrustedIpc(event);
  NoInputSchema.parse(input);
  return requireGoogleOAuthService().connect().then((connection) =>
    DriveConnectionSchema.parse(connection),
  );
});

ipcMain.handle("drive:cancel-authorization", (event, input: unknown) => {
  assertTrustedIpc(event);
  NoInputSchema.parse(input);
  return requireGoogleOAuthService()
    .cancelAuthorization()
    .then((connection) => DriveConnectionSchema.parse(connection));
});

ipcMain.handle("drive:disconnect", (event, input: unknown) => {
  assertTrustedIpc(event);
  NoInputSchema.parse(input);
  return requireGoogleOAuthService()
    .disconnect()
    .then((connection) => DriveConnectionSchema.parse(connection));
});

ipcMain.handle("settings:get", (event) => {
  assertTrustedIpc(event);
  return SettingsSchema.parse(getSettings(requireDatabase()));
});

ipcMain.handle("settings:update", async (event, input: unknown) => {
  assertTrustedIpc(event);
  const patch = SettingsPatchSchema.parse(input);
  const activeDatabase = requireDatabase();
  const previousSettings = getSettings(activeDatabase);
  const settings = updateSettings(activeDatabase, patch);
  if (
    previousSettings.backupEnabled !== settings.backupEnabled ||
    previousSettings.watchFolderPath !== settings.watchFolderPath
  ) {
    await folderWatcher.configure(settings);
  }
  return SettingsSchema.parse(settings);
});

ipcMain.handle("exclusions:list", (event) => {
  assertTrustedIpc(event);
  return ExclusionSchema.array().parse(getExclusions(requireDatabase()));
});

ipcMain.handle("exclusions:add", (event, input: unknown) => {
  assertTrustedIpc(event);
  const exclusion = NewExclusionSchema.parse(input);
  return ExclusionSchema.parse(addExclusion(requireDatabase(), exclusion));
});

ipcMain.handle("exclusions:remove", (event, input: unknown) => {
  assertTrustedIpc(event);
  const exclusionId = ExclusionIdInputSchema.parse(input);
  removeExclusion(requireDatabase(), exclusionId);
});

ipcMain.handle("exclusions:set-enabled", (event, input: unknown) => {
  assertTrustedIpc(event);
  const exclusionUpdate = SetExclusionEnabledInputSchema.parse(input);
  return ExclusionSchema.parse(
    setExclusionEnabled(requireDatabase(), exclusionUpdate),
  );
});

app.whenReady().then(async () => {
  loadDevelopmentEnvironment(
    resolve(app.getAppPath(), "..", "..", ".env"),
    app.isPackaged,
  );
  googleOAuthClientId = loadGoogleOAuthClientId();
  googleOAuthService = new GoogleOAuthService({
    clientId: googleOAuthClientId,
    tokenStore: new GoogleTokenStore(app.getPath("userData"), safeStorage),
    openExternal: (url) => shell.openExternal(url),
  });
  database = initializeDatabase(app.getPath("userData"));
  await folderWatcher.configure(getSettings(database));
  rendererTarget = resolveRendererTarget();
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
}).catch((error: unknown) => {
  console.error("Failed to initialize the Musubi window:", error);
  dialog.showErrorBox(
    "Musubi failed to start",
    `The application could not be initialized.\n\n${describeError(error)}`
  );
  app.quit();
});

app.on("before-quit", (event) => {
  if (shutdownStarted) {
    return;
  }

  event.preventDefault();
  shutdownStarted = true;
  void Promise.all([
    folderWatcher.stop(),
    googleOAuthService?.shutdown() ?? Promise.resolve(),
  ]).then(() => {
    const activeDatabase = database;
    database = undefined;
    if (activeDatabase) {
      try {
        closeDatabase(activeDatabase);
      } catch (error) {
        const message = describeError(error);
        console.error("Failed to close the Musubi database:", error);
        dialog.showErrorBox(
          "Musubi database shutdown error",
          `The application could not close its database cleanly.\n\n${message}`,
        );
      }
    }
    app.quit();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
