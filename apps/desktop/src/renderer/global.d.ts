import type { DesktopApi } from "@musubi/contracts";

declare global {
  interface Window {
    musubi: DesktopApi;
  }
}

export {};
