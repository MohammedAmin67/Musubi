/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_DOWNLOAD_URL?: string;
  readonly VITE_APP_VERSION?: string;
  readonly VITE_RELEASE_NOTES_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
