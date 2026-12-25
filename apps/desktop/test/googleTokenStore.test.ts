import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, test } from "node:test";
import {
  GoogleTokenStore,
  SecureStorageError,
  type GoogleOAuthTokens,
  type SecureStorage,
} from "../src/main/services/googleTokenStore.ts";

const temporaryDirectories = new Set<string>();

function createUserDataPath(): string {
  const directory = mkdtempSync(join(tmpdir(), "musubi-oauth-store-test-"));
  temporaryDirectories.add(directory);
  return directory;
}

function createSecureStorage(
  overrides: Partial<SecureStorage> = {},
): SecureStorage {
  return {
    isAsyncEncryptionAvailable: async () => true,
    getSelectedStorageBackend: () => "gnome_libsecret",
    encryptStringAsync: async (value) =>
      Buffer.from(`encrypted:${Buffer.from(value).toString("base64")}`),
    decryptStringAsync: async (value) => {
      const encrypted = value.toString("utf8");
      if (!encrypted.startsWith("encrypted:")) {
        throw new Error("Invalid encrypted value.");
      }
      return {
        result: Buffer.from(encrypted.slice("encrypted:".length), "base64")
          .toString("utf8"),
        shouldReEncrypt: false,
      };
    },
    ...overrides,
  };
}

function createTokens(): GoogleOAuthTokens {
  return {
    accessToken: "test-access-token",
    refreshToken: "test-refresh-token",
    expiresAt: Date.now() + 60_000,
    lastCheckedAt: new Date().toISOString(),
  };
}

afterEach(() => {
  for (const directory of temporaryDirectories) {
    rmSync(directory, { recursive: true, force: true });
  }
  temporaryDirectories.clear();
});

test("encrypts credentials before writing and decrypts them on load", async () => {
  const userDataPath = createUserDataPath();
  const store = new GoogleTokenStore(
    userDataPath,
    createSecureStorage(),
  );
  const tokens = createTokens();

  await store.save(tokens);

  const storedFile = join(userDataPath, "google-oauth-credentials.bin");
  const fileContents = readFileSync(storedFile, "utf8");
  assert.equal(fileContents.includes("test-access-token"), false);
  assert.equal(fileContents.includes("test-refresh-token"), false);
  assert.deepEqual(await store.load(), tokens);
});

test("fails safely when secure storage is unavailable", async () => {
  const store = new GoogleTokenStore(
    createUserDataPath(),
    createSecureStorage({ isAsyncEncryptionAvailable: async () => false }),
  );

  await assert.rejects(
    store.save(createTokens()),
    (error: unknown) =>
      error instanceof SecureStorageError &&
      /Secure storage is unavailable/.test(error.message),
  );
});

for (const backend of [
  "gnome_libsecret",
  "kwallet",
  "kwallet5",
  "kwallet6",
]) {
  test(`accepts Linux secure storage backend ${backend}`, async () => {
    const store = new GoogleTokenStore(
      createUserDataPath(),
      createSecureStorage({ getSelectedStorageBackend: () => backend }),
      "linux",
    );

    await assert.doesNotReject(store.assertEncryptionAvailable());
  });
}

test("rejects Linux storage when backend information is missing", async () => {
  const store = new GoogleTokenStore(
    createUserDataPath(),
    createSecureStorage({ getSelectedStorageBackend: () => undefined }),
    "linux",
  );

  await assert.rejects(
    store.assertEncryptionAvailable(),
    /Secure storage is unavailable/,
  );
});

test("rejects Linux storage when backend detection is unavailable", async () => {
  const secureStorage = createSecureStorage();
  assert.equal(
    Reflect.deleteProperty(secureStorage, "getSelectedStorageBackend"),
    true,
  );
  const store = new GoogleTokenStore(
    createUserDataPath(),
    secureStorage,
    "linux",
  );

  await assert.rejects(
    store.assertEncryptionAvailable(),
    /Secure storage is unavailable/,
  );
});

for (const backend of ["basic_text", "unknown", "unexpected_backend"]) {
  test(`rejects Linux storage backend ${backend}`, async () => {
    const store = new GoogleTokenStore(
      createUserDataPath(),
      createSecureStorage({ getSelectedStorageBackend: () => backend }),
      "linux",
    );

    await assert.rejects(
      store.assertEncryptionAvailable(),
      /Secure storage is unavailable/,
    );
  });
}

for (const platform of ["win32", "darwin"] as const) {
  test(`preserves encryption availability on ${platform}`, async () => {
    const store = new GoogleTokenStore(
      createUserDataPath(),
      createSecureStorage({ getSelectedStorageBackend: () => "basic_text" }),
      platform,
    );

    await assert.doesNotReject(store.assertEncryptionAvailable());
  });
}

test("does not write credentials when encryption fails", async () => {
  const userDataPath = createUserDataPath();
  const store = new GoogleTokenStore(
    userDataPath,
    createSecureStorage({
      encryptStringAsync: async () => {
        throw new Error("Encryption failed.");
      },
    }),
  );

  await assert.rejects(
    store.save(createTokens()),
    (error: unknown) =>
      error instanceof SecureStorageError &&
      /could not be encrypted securely/.test(error.message),
  );
  assert.equal(
    existsSync(join(userDataPath, "google-oauth-credentials.bin")),
    false,
  );
});

test("re-encrypts credentials when safeStorage indicates key rotation", async () => {
  const userDataPath = createUserDataPath();
  let encryptCount = 0;
  const secureStorage = createSecureStorage({
    encryptStringAsync: async (value) => {
      encryptCount += 1;
      return Buffer.from(`encrypted:${Buffer.from(value).toString("base64")}`);
    },
    decryptStringAsync: async (value) => ({
      result: Buffer.from(
        value.toString("utf8").slice("encrypted:".length),
        "base64",
      ).toString("utf8"),
      shouldReEncrypt: true,
    }),
  });
  const store = new GoogleTokenStore(userDataPath, secureStorage);
  const tokens = createTokens();
  await store.save(tokens);

  assert.deepEqual(await store.load(), tokens);
  assert.equal(encryptCount, 2);
});

test("deletes stored credentials on disconnect", async () => {
  const userDataPath = createUserDataPath();
  const store = new GoogleTokenStore(
    userDataPath,
    createSecureStorage(),
  );
  await store.save(createTokens());

  await store.clear();

  assert.equal(
    existsSync(join(userDataPath, "google-oauth-credentials.bin")),
    false,
  );
  assert.equal(await store.load(), null);
});

test("reports an unreadable encrypted store without returning credentials", async () => {
  const userDataPath = createUserDataPath();
  const store = new GoogleTokenStore(
    userDataPath,
    createSecureStorage({
      decryptStringAsync: async () => {
        throw new Error("Decryption failed.");
      },
    }),
  );
  await store.save(createTokens());

  await assert.rejects(
    store.load(),
    (error: unknown) =>
      error instanceof SecureStorageError &&
      /could not be decrypted/.test(error.message),
  );
});
