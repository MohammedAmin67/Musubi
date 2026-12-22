import { contextBridge, ipcRenderer } from "electron";
import { AppVersionSchema, type DesktopApi } from "@musubi/contracts";

const desktopApi = Object.freeze({
  async getAppVersion(): Promise<string> {
    return AppVersionSchema.parse(await ipcRenderer.invoke("app:get-version"));
  }
}) satisfies DesktopApi;

contextBridge.exposeInMainWorld("musubi", desktopApi);
