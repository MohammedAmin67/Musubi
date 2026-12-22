import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  type IpcMainInvokeEvent
} from "electron";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { AppVersionSchema } from "@musubi/contracts";

const rendererPath = join(__dirname, "../renderer/index.html");
let rendererTarget: URL | undefined;
let mainWindow: BrowserWindow | null = null;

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
  if (!isTrustedIpcSender(event)) {
    throw new Error("Rejected IPC request from an untrusted renderer.");
  }

  return AppVersionSchema.parse(app.getVersion());
});

app.whenReady().then(() => {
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

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
