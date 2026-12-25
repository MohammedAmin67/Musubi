import { randomUUID } from "node:crypto";
import {
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";

export interface GoogleOAuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  lastCheckedAt: string;
}

export interface SecureStorage {
  isAsyncEncryptionAvailable(): Promise<boolean>;
  encryptStringAsync(value: string): Promise<Buffer>;
  decryptStringAsync(
    value: Buffer,
  ): Promise<{ result: string; shouldReEncrypt: boolean }>;
  getSelectedStorageBackend(): string | undefined;
}

const SECURE_LINUX_STORAGE_BACKENDS = new Set([
  "gnome_libsecret",
  "kwallet",
  "kwallet5",
  "kwallet6",
]);

export class SecureStorageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SecureStorageError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseTokens(value: unknown): GoogleOAuthTokens {
  if (
    !isRecord(value) ||
    typeof value.accessToken !== "string" ||
    value.accessToken.length === 0 ||
    typeof value.refreshToken !== "string" ||
    value.refreshToken.length === 0 ||
    typeof value.expiresAt !== "number" ||
    !Number.isFinite(value.expiresAt) ||
    typeof value.lastCheckedAt !== "string" ||
    !Number.isFinite(Date.parse(value.lastCheckedAt))
  ) {
    throw new SecureStorageError(
      "Stored Google OAuth credentials are invalid.",
    );
  }

  return {
    accessToken: value.accessToken,
    refreshToken: value.refreshToken,
    expiresAt: value.expiresAt,
    lastCheckedAt: value.lastCheckedAt,
  };
}

function isMissingFile(error: unknown): boolean {
  return (
    error instanceof Error &&
    "code" in error &&
    error.code === "ENOENT"
  );
}

export class GoogleTokenStore {
  private readonly credentialsPath: string;
  private readonly secureStorage: SecureStorage;
  private readonly platform: NodeJS.Platform;

  constructor(
    userDataPath: string,
    secureStorage: SecureStorage,
    platform: NodeJS.Platform = process.platform,
  ) {
    this.secureStorage = secureStorage;
    this.platform = platform;
    this.credentialsPath = join(userDataPath, "google-oauth-credentials.bin");
  }

  async assertEncryptionAvailable(): Promise<void> {
    let available: boolean;
    try {
      available = await this.secureStorage.isAsyncEncryptionAvailable();
      if (available && this.platform === "linux") {
        const getBackend = this.secureStorage.getSelectedStorageBackend;
        const backend =
          typeof getBackend === "function"
            ? getBackend.call(this.secureStorage)
            : undefined;
        available =
          typeof backend === "string" &&
          SECURE_LINUX_STORAGE_BACKENDS.has(backend);
      }
    } catch {
      throw new SecureStorageError(
        "Secure storage is unavailable. Google credentials were not accessed.",
      );
    }

    if (!available) {
      throw new SecureStorageError(
        "Secure storage is unavailable. Google credentials were not accessed.",
      );
    }
  }

  async load(): Promise<GoogleOAuthTokens | null> {
    let encrypted: Buffer;
    try {
      encrypted = readFileSync(this.credentialsPath);
    } catch (error) {
      if (isMissingFile(error)) {
        return null;
      }
      throw new SecureStorageError(
        "Stored Google OAuth credentials could not be read.",
      );
    }

    await this.assertEncryptionAvailable();

    let serialized: string;
    let shouldReEncrypt: boolean;
    try {
      const decrypted = await this.secureStorage.decryptStringAsync(encrypted);
      if (
        typeof decrypted.result !== "string" ||
        typeof decrypted.shouldReEncrypt !== "boolean"
      ) {
        throw new Error("Secure storage returned invalid decrypted data.");
      }
      serialized = decrypted.result;
      shouldReEncrypt = decrypted.shouldReEncrypt;
    } catch {
      throw new SecureStorageError(
        "Stored Google OAuth credentials could not be decrypted.",
      );
    }

    let value: unknown;
    try {
      value = JSON.parse(serialized);
    } catch {
      throw new SecureStorageError(
        "Stored Google OAuth credentials are invalid.",
      );
    }

    const tokens = parseTokens(value);
    if (shouldReEncrypt) {
      await this.save(tokens);
    }
    return tokens;
  }

  async save(tokens: GoogleOAuthTokens): Promise<void> {
    const validTokens = parseTokens(tokens);
    await this.assertEncryptionAvailable();

    let encrypted: Buffer;
    try {
      encrypted = await this.secureStorage.encryptStringAsync(
        JSON.stringify(validTokens),
      );
    } catch {
      throw new SecureStorageError(
        "Google OAuth credentials could not be encrypted securely.",
      );
    }

    const temporaryPath = join(
      dirname(this.credentialsPath),
      `.${randomUUID()}.google-oauth.tmp`,
    );

    try {
      mkdirSync(dirname(this.credentialsPath), { recursive: true });
      writeFileSync(temporaryPath, encrypted, {
        flag: "wx",
        mode: 0o600,
      });
      renameSync(temporaryPath, this.credentialsPath);
    } catch {
      try {
        rmSync(temporaryPath, { force: true });
      } catch {
        // Preserve the original safe-storage error.
      }
      throw new SecureStorageError(
        "Google OAuth credentials could not be saved securely.",
      );
    }
  }

  async clear(): Promise<void> {
    try {
      rmSync(this.credentialsPath, { force: true });
    } catch {
      throw new SecureStorageError(
        "Stored Google OAuth credentials could not be removed.",
      );
    }
  }
}
