import { contextBridge, ipcRenderer } from "electron";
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
  type DesktopApi,
  type GoogleOAuthApi,
  type Exclusion,
  type ExclusionIdInput,
  type DriveConnection,
  type NewExclusion,
  type SetExclusionEnabledInput,
  type Settings,
  type SettingsPatch,
} from "@musubi/contracts";

const desktopApi = Object.freeze({
  async getAppVersion(): Promise<string> {
    return AppVersionSchema.parse(await ipcRenderer.invoke("app:get-version"));
  },
  async getAppInfo() {
    return AppInfoSchema.parse(await ipcRenderer.invoke("app:get-info"));
  },
  async getDashboardSnapshot() {
    return DashboardSnapshotSchema.parse(
      await ipcRenderer.invoke("dashboard:get-snapshot"),
    );
  },
  async getGoogleDriveConnection(): Promise<DriveConnection> {
    NoInputSchema.parse(undefined);
    return DriveConnectionSchema.parse(
      await ipcRenderer.invoke("drive:get-connection"),
    );
  },
  async connectGoogleDrive(): Promise<DriveConnection> {
    NoInputSchema.parse(undefined);
    return DriveConnectionSchema.parse(
      await ipcRenderer.invoke("drive:connect"),
    );
  },
  async cancelGoogleDriveAuthorization(): Promise<DriveConnection> {
    NoInputSchema.parse(undefined);
    return DriveConnectionSchema.parse(
      await ipcRenderer.invoke("drive:cancel-authorization"),
    );
  },
  async disconnectGoogleDrive(): Promise<DriveConnection> {
    NoInputSchema.parse(undefined);
    return DriveConnectionSchema.parse(
      await ipcRenderer.invoke("drive:disconnect"),
    );
  },
  async getSettings(): Promise<Settings> {
    return SettingsSchema.parse(await ipcRenderer.invoke("settings:get"));
  },
  async updateSettings(patch: SettingsPatch): Promise<Settings> {
    const input = SettingsPatchSchema.parse(patch);
    return SettingsSchema.parse(
      await ipcRenderer.invoke("settings:update", input),
    );
  },
  async getExclusions(): Promise<Exclusion[]> {
    return ExclusionSchema.array().parse(
      await ipcRenderer.invoke("exclusions:list"),
    );
  },
  async addExclusion(input: NewExclusion): Promise<Exclusion> {
    const parsedInput = NewExclusionSchema.parse(input);
    return ExclusionSchema.parse(
      await ipcRenderer.invoke("exclusions:add", parsedInput),
    );
  },
  async removeExclusion(input: ExclusionIdInput): Promise<void> {
    const parsedInput = ExclusionIdInputSchema.parse(input);
    await ipcRenderer.invoke("exclusions:remove", parsedInput);
  },
  async setExclusionEnabled(
    input: SetExclusionEnabledInput,
  ): Promise<Exclusion> {
    const parsedInput = SetExclusionEnabledInputSchema.parse(input);
    return ExclusionSchema.parse(
      await ipcRenderer.invoke("exclusions:set-enabled", parsedInput),
    );
  },
}) satisfies DesktopApi & GoogleOAuthApi;

contextBridge.exposeInMainWorld("musubi", desktopApi);
