import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, test } from "node:test";
import {
  createLoopbackCallbackSession,
  createOAuthState,
  createPkcePair,
  GoogleReauthenticationRequiredError,
  GoogleTokenRefreshError,
  GoogleOAuthService,
} from "../src/main/services/googleOAuthService.ts";
import {
  GoogleTokenStore,
  type SecureStorage,
} from "../src/main/services/googleTokenStore.ts";

const temporaryDirectories = new Set<string>();

function createUserDataPath(): string {
  const directory = mkdtempSync(join(tmpdir(), "musubi-oauth-flow-test-"));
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
    decryptStringAsync: async (value) => ({
      result: Buffer.from(
        value.toString("utf8").slice("encrypted:".length),
        "base64",
      ).toString("utf8"),
      shouldReEncrypt: false,
    }),
    ...overrides,
  };
}

function createTestStore(
  secureStorage: SecureStorage = createSecureStorage(),
): GoogleTokenStore {
  return new GoogleTokenStore(createUserDataPath(), secureStorage);
}

interface TestHarnessOptions {
  fetcher?: typeof fetch;
  openExternal?: (url: string) => Promise<void>;
  callbackTimeoutMs?: number;
  tokenExchangeTimeoutMs?: number;
  tokenRefreshTimeoutMs?: number;
  secureStorage?: SecureStorage;
}

function createHarness(options: TestHarnessOptions = {}) {
  let authorizationUrl: URL | undefined;
  let tokenRequestCount = 0;
  const tokenStore = createTestStore(options.secureStorage);
  const fetcher =
    options.fetcher ??
    (async () => {
      tokenRequestCount += 1;
      return new Response(
        JSON.stringify({
          access_token: "test-access-token",
          refresh_token: "test-refresh-token",
          expires_in: 3_600,
          token_type: "Bearer",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });
  const service = new GoogleOAuthService({
    clientId: "123456789012-test.apps.googleusercontent.com",
    tokenStore,
    openExternal: async (url) => {
      authorizationUrl = new URL(url);
      await options.openExternal?.(url);
    },
    fetcher,
    callbackTimeoutMs: options.callbackTimeoutMs,
    tokenExchangeTimeoutMs: options.tokenExchangeTimeoutMs,
    tokenRefreshTimeoutMs: options.tokenRefreshTimeoutMs,
  });

  return {
    service,
    tokenStore,
    get authorizationUrl() {
      return authorizationUrl;
    },
    get tokenRequestCount() {
      return tokenRequestCount;
    },
  };
}

async function waitForAuthorizationUrl(
  harness: ReturnType<typeof createHarness>,
): Promise<URL> {
  const deadline = Date.now() + 2_000;
  while (!harness.authorizationUrl && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  assert(harness.authorizationUrl, "Expected the consent URL to be opened.");
  return harness.authorizationUrl;
}

function callbackUrl(
  redirectUri: string,
  parameters: Array<[string, string]>,
  path?: string,
): string {
  const url = new URL(redirectUri);
  if (path) {
    url.pathname = path;
  }
  for (const [key, value] of parameters) {
    url.searchParams.append(key, value);
  }
  return url.href;
}

async function sendCallback(
  redirectUri: string,
  parameters: Array<[string, string]>,
  path?: string,
): Promise<Response> {
  return fetch(callbackUrl(redirectUri, parameters, path), {
    redirect: "manual",
  });
}

afterEach(() => {
  for (const directory of temporaryDirectories) {
    rmSync(directory, { recursive: true, force: true });
  }
  temporaryDirectories.clear();
});

test("generates high-entropy OAuth state and a valid S256 PKCE pair", () => {
  const state = createOAuthState();
  const anotherState = createOAuthState();
  const pkce = createPkcePair();

  assert.match(state, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(state, anotherState);
  assert.match(pkce.verifier, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(
    pkce.challenge,
    createHash("sha256").update(pkce.verifier, "ascii").digest("base64url"),
  );
  assert.match(pkce.challenge, /^[A-Za-z0-9_-]{43}$/);
});

test("uses only drive.file, offline access, PKCE, and no desktop client secret", async () => {
  const harness = createHarness();
  const pendingConnection = harness.service.connect();
  const authorizationUrl = await waitForAuthorizationUrl(harness);
  const state = authorizationUrl.searchParams.get("state");
  const redirectUri = authorizationUrl.searchParams.get("redirect_uri");

  assert.equal(authorizationUrl.hostname, "accounts.google.com");
  assert.equal(
    authorizationUrl.searchParams.get("scope"),
    "https://www.googleapis.com/auth/drive.file",
  );
  assert.equal(authorizationUrl.searchParams.get("access_type"), "offline");
  assert.equal(authorizationUrl.searchParams.get("prompt"), "consent");
  assert.equal(
    authorizationUrl.searchParams.get("code_challenge_method"),
    "S256",
  );
  assert.equal(authorizationUrl.searchParams.has("client_secret"), false);
  assert(redirectUri);
  assert.equal(new URL(redirectUri).hostname, "127.0.0.1");
  assert.equal(redirectUri.endsWith("/"), false);
  assert(state);

  const callbackResponse = await sendCallback(redirectUri, [
    ["state", state],
    ["code", "test-authorization-code"],
  ]);
  assert.equal(callbackResponse.status, 200);

  const connection = await pendingConnection;
  assert.equal(connection.state, "connected");
  assert.equal(harness.tokenRequestCount, 1);
  assert.equal((await harness.service.getConnection()).state, "connected");
  await assert.rejects(fetch(redirectUri));
});

test("validates callback path and state before accepting a code", async () => {
  const harness = createHarness();
  const pendingConnection = harness.service.connect();
  const authorizationUrl = await waitForAuthorizationUrl(harness);
  const state = authorizationUrl.searchParams.get("state");
  const redirectUri = authorizationUrl.searchParams.get("redirect_uri");
  assert(state && redirectUri);

  const wrongPath = await sendCallback(
    redirectUri,
    [
      ["state", state],
      ["code", "ignored-code"],
    ],
    "/wrong/path",
  );
  assert.equal(wrongPath.status, 404);

  const changedState = `${state[0] === "A" ? "B" : "A"}${state.slice(1)}`;
  const wrongState = await sendCallback(redirectUri, [
    ["state", changedState],
    ["code", "ignored-code"],
  ]);
  assert.equal(wrongState.status, 400);

  const duplicateCode = await sendCallback(redirectUri, [
    ["state", state],
    ["code", "first-code"],
    ["code", "second-code"],
  ]);
  assert.equal(duplicateCode.status, 400);

  const duplicateState = await sendCallback(redirectUri, [
    ["state", state],
    ["state", state],
    ["code", "ignored-code"],
  ]);
  assert.equal(duplicateState.status, 400);

  const accepted = await sendCallback(redirectUri, [
    ["state", state],
    ["code", "valid-code"],
  ]);
  assert.equal(accepted.status, 200);
  assert.equal((await pendingConnection).state, "connected");
  assert.equal(harness.tokenRequestCount, 1);
});

test("exchanges the authorization code with its PKCE verifier and stores tokens", async () => {
  let tokenForm: URLSearchParams | undefined;
  const harness = createHarness({
    fetcher: async (input, init) => {
      assert.equal(String(input), "https://oauth2.googleapis.com/token");
      assert.equal(init?.method, "POST");
      assert(init?.body instanceof URLSearchParams);
      tokenForm = init.body;
      return new Response(
        JSON.stringify({
          access_token: "exchanged-access-token",
          refresh_token: "exchanged-refresh-token",
          expires_in: 1_800,
          token_type: "Bearer",
        }),
        { status: 200 },
      );
    },
  });
  const pendingConnection = harness.service.connect();
  const authorizationUrl = await waitForAuthorizationUrl(harness);
  const state = authorizationUrl.searchParams.get("state");
  const redirectUri = authorizationUrl.searchParams.get("redirect_uri");
  const challenge = authorizationUrl.searchParams.get("code_challenge");
  assert(state && redirectUri && challenge);

  await sendCallback(redirectUri, [
    ["state", state],
    ["code", "test-code"],
  ]);

  assert.equal((await pendingConnection).state, "connected");
  assert(tokenForm);
  assert.equal(tokenForm.get("grant_type"), "authorization_code");
  assert.equal(tokenForm.get("code"), "test-code");
  assert.equal(tokenForm.get("redirect_uri"), redirectUri);
  assert.equal(tokenForm.get("client_id"), "123456789012-test.apps.googleusercontent.com");
  assert.equal(tokenForm.has("client_secret"), false);
  assert.equal(
    createHash("sha256")
      .update(tokenForm.get("code_verifier") ?? "", "ascii")
      .digest("base64url"),
    challenge,
  );
});

test("treats user denial as cancellation without exchanging a code", async () => {
  const harness = createHarness();
  const pendingConnection = harness.service.connect();
  const authorizationUrl = await waitForAuthorizationUrl(harness);
  const state = authorizationUrl.searchParams.get("state");
  const redirectUri = authorizationUrl.searchParams.get("redirect_uri");
  assert(state && redirectUri);

  const response = await sendCallback(redirectUri, [
    ["state", state],
    ["error", "access_denied"],
  ]);

  assert.equal(response.status, 200);
  assert.equal((await pendingConnection).state, "disconnected");
  assert.equal(harness.tokenRequestCount, 0);
});

test("reports provider errors without forwarding provider descriptions", async () => {
  const harness = createHarness();
  const pendingConnection = harness.service.connect();
  const failure = assert.rejects(
    pendingConnection,
    (error: unknown) =>
      error instanceof Error &&
      error.message === "Google sign-in could not be completed." &&
      !error.message.includes("sensitive provider detail"),
  );
  const authorizationUrl = await waitForAuthorizationUrl(harness);
  const state = authorizationUrl.searchParams.get("state");
  const redirectUri = authorizationUrl.searchParams.get("redirect_uri");
  assert(state && redirectUri);

  await sendCallback(redirectUri, [
    ["state", state],
    ["error", "server_error"],
    ["error_description", "sensitive provider detail"],
  ]);

  await failure;
  assert.equal(harness.tokenRequestCount, 0);
  assert(redirectUri);
  await assert.rejects(fetch(redirectUri));
});

test("times out and closes the callback server", async () => {
  const harness = createHarness({ callbackTimeoutMs: 25 });
  const pendingConnection = harness.service.connect();
  const authorizationUrl = await waitForAuthorizationUrl(harness);
  const redirectUri = authorizationUrl.searchParams.get("redirect_uri");
  assert(redirectUri);

  await assert.rejects(pendingConnection, /Google sign-in timed out/);
  await assert.rejects(fetch(redirectUri));
});

test("cancels before the browser opens when requested during setup", async () => {
  const harness = createHarness();
  const pendingConnection = harness.service.connect();
  const cancellation = harness.service.cancelAuthorization();

  assert.equal((await cancellation).state, "disconnected");
  assert.equal((await pendingConnection).state, "disconnected");
  assert.equal(harness.authorizationUrl, undefined);
});

test("cancels a pending flow, closes the callback server, and does not exchange tokens", async () => {
  const harness = createHarness();
  const pendingConnection = harness.service.connect();
  const authorizationUrl = await waitForAuthorizationUrl(harness);
  const redirectUri = authorizationUrl.searchParams.get("redirect_uri");
  assert(redirectUri);

  const connection = await harness.service.cancelAuthorization();
  assert.equal(connection.state, "disconnected");
  assert.equal((await pendingConnection).state, "disconnected");
  assert.equal(harness.tokenRequestCount, 0);
  await assert.rejects(fetch(redirectUri));
});

test("closes the callback server when the system browser cannot be opened", async () => {
  const harness = createHarness({
    openExternal: async () => {
      throw new Error("Underlying shell error must not reach the renderer.");
    },
  });
  const pendingConnection = harness.service.connect();
  const failure = assert.rejects(
    pendingConnection,
    /Could not open Google sign-in in the system browser/,
  );
  const authorizationUrl = await waitForAuthorizationUrl(harness);
  const redirectUri = authorizationUrl.searchParams.get("redirect_uri");
  assert(redirectUri);

  await failure;
  await assert.rejects(fetch(redirectUri));
});

test("rejects repeated callbacks without processing a second code", async () => {
  const state = createOAuthState();
  const callback = await createLoopbackCallbackSession(state, 1_000);
  try {
    const first = await sendCallback(callback.redirectUri, [
      ["state", state],
      ["code", "first-code"],
    ]);
    assert.equal(first.status, 200);
    assert.deepEqual(await callback.result, {
      kind: "authorized",
      code: "first-code",
    });

    const duplicate = await sendCallback(callback.redirectUri, [
      ["state", state],
      ["code", "second-code"],
    ]);
    assert.equal(duplicate.status, 409);
    assert.deepEqual(await callback.result, {
      kind: "authorized",
      code: "first-code",
    });
  } finally {
    await callback.close();
  }
});

test("rejects invalid and failed token exchanges without storing credentials", async () => {
  const harness = createHarness({
    fetcher: async () => new Response("{}", { status: 400 }),
  });
  const pendingConnection = harness.service.connect();
  const failure = assert.rejects(
    pendingConnection,
    /Google rejected the authorization code/,
  );
  const authorizationUrl = await waitForAuthorizationUrl(harness);
  const state = authorizationUrl.searchParams.get("state");
  const redirectUri = authorizationUrl.searchParams.get("redirect_uri");
  assert(state && redirectUri);

  await sendCallback(redirectUri, [
    ["state", state],
    ["code", "test-code"],
  ]);

  await failure;
  assert.equal((await harness.service.getConnection()).state, "disconnected");
});

test("does not start authorization when secure storage is unavailable", async () => {
  let browserOpened = false;
  const harness = createHarness({
    secureStorage: createSecureStorage({
      isAsyncEncryptionAvailable: async () => false,
    }),
    openExternal: async () => {
      browserOpened = true;
    },
  });

  await assert.rejects(
    harness.service.connect(),
    /Secure storage is unavailable/,
  );
  assert.equal(browserOpened, false);
});

test("disconnect removes stored credentials and cancels any active flow", async () => {
  const harness = createHarness();
  const pendingConnection = harness.service.connect();
  const authorizationUrl = await waitForAuthorizationUrl(harness);
  const redirectUri = authorizationUrl.searchParams.get("redirect_uri");
  assert(redirectUri);

  const connection = await harness.service.disconnect();
  assert.equal(connection.state, "disconnected");
  assert.equal((await pendingConnection).state, "disconnected");
  await assert.rejects(fetch(redirectUri));
});

test("refreshes expired access tokens and persists them through the token store", async () => {
  let tokenForm: URLSearchParams | undefined;
  const harness = createHarness({
    fetcher: async (input, init) => {
      assert.equal(String(input), "https://oauth2.googleapis.com/token");
      assert.equal(init?.method, "POST");
      assert(init?.body instanceof URLSearchParams);
      tokenForm = init.body;
      return new Response(
        JSON.stringify({
          access_token: "refreshed-access-token",
          expires_in: 3_600,
          token_type: "Bearer",
        }),
        { status: 200 },
      );
    },
  });
  await harness.tokenStore.save({
    accessToken: "expired-access-token",
    refreshToken: "stored-refresh-token",
    expiresAt: Date.now() - 1_000,
    lastCheckedAt: new Date().toISOString(),
  });

  assert.equal(await harness.service.getAccessToken(), "refreshed-access-token");
  assert(tokenForm);
  assert.equal(tokenForm.get("grant_type"), "refresh_token");
  assert.equal(tokenForm.get("refresh_token"), "stored-refresh-token");
  assert.equal(
    tokenForm.get("client_id"),
    "123456789012-test.apps.googleusercontent.com",
  );
  assert.equal(tokenForm.has("client_secret"), false);

  const savedTokens = await harness.tokenStore.load();
  assert(savedTokens);
  assert.equal(savedTokens.accessToken, "refreshed-access-token");
  assert.equal(savedTokens.refreshToken, "stored-refresh-token");
  assert(savedTokens.expiresAt > Date.now());
});

test("coalesces concurrent expired-token requests into one refresh", async () => {
  let resolveResponse!: (response: Response) => void;
  let requestCount = 0;
  const harness = createHarness({
    fetcher: async () => {
      requestCount += 1;
      return await new Promise<Response>((resolve) => {
        resolveResponse = resolve;
      });
    },
  });
  await harness.tokenStore.save({
    accessToken: "expired-access-token",
    refreshToken: "stored-refresh-token",
    expiresAt: Date.now() - 1_000,
    lastCheckedAt: new Date().toISOString(),
  });

  const firstRequest = harness.service.getAccessToken();
  const secondRequest = harness.service.getAccessToken();
  const deadline = Date.now() + 1_000;
  while (requestCount === 0 && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 1));
  }
  assert.equal(requestCount, 1);
  resolveResponse(
    new Response(
      JSON.stringify({
        access_token: "single-refreshed-access-token",
        expires_in: 3_600,
        token_type: "Bearer",
      }),
      { status: 200 },
    ),
  );

  assert.deepEqual(await Promise.all([firstRequest, secondRequest]), [
    "single-refreshed-access-token",
    "single-refreshed-access-token",
  ]);
  assert.equal(requestCount, 1);
});

test("requires reconnection when Google revokes the stored refresh token", async () => {
  const harness = createHarness({
    fetcher: async () =>
      new Response(
        JSON.stringify({
          error: "invalid_grant",
          error_description: "private provider detail",
        }),
        { status: 400 },
      ),
  });
  await harness.tokenStore.save({
    accessToken: "expired-access-token",
    refreshToken: "revoked-refresh-token",
    expiresAt: Date.now() - 1_000,
    lastCheckedAt: new Date().toISOString(),
  });

  await assert.rejects(
    harness.service.getAccessToken(),
    (error: unknown) =>
      error instanceof GoogleReauthenticationRequiredError &&
      !error.message.includes("private provider detail") &&
      !error.message.includes("revoked-refresh-token"),
  );
  assert.equal((await harness.service.getConnection()).state, "reauth-required");
});

test("reports token refresh network failures without exposing credentials", async () => {
  const harness = createHarness({
    fetcher: async () => {
      throw new Error("network error included secret-refresh-value");
    },
  });
  await harness.tokenStore.save({
    accessToken: "expired-access-token",
    refreshToken: "secret-refresh-value",
    expiresAt: Date.now() - 1_000,
    lastCheckedAt: new Date().toISOString(),
  });

  await assert.rejects(
    harness.service.getAccessToken(),
    (error: unknown) =>
      error instanceof GoogleTokenRefreshError &&
      !error.message.includes("secret-refresh-value") &&
      !error.message.includes("network error"),
  );
});

for (const [responseLabel, responseBody] of [
  ["malformed", "not-json"],
  [
    "incomplete",
    JSON.stringify({
      access_token: "invalid-refreshed-access-token",
      expires_in: 3_600,
    }),
  ],
] as const) {
  test(`does not persist ${responseLabel} token refresh responses`, async () => {
    const harness = createHarness({
      fetcher: async () =>
        new Response(responseBody, {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
    });
    const storedTokens = {
      accessToken: "expired-access-token",
      refreshToken: "stored-refresh-token",
      expiresAt: Date.now() - 1_000,
      lastCheckedAt: new Date().toISOString(),
    };
    await harness.tokenStore.save(storedTokens);

    await assert.rejects(
      harness.service.getAccessToken(),
      (error: unknown) => error instanceof GoogleTokenRefreshError,
    );
    assert.deepEqual(await harness.tokenStore.load(), storedTokens);
  });
}

test("times out token refresh requests safely", async () => {
  const harness = createHarness({
    tokenRefreshTimeoutMs: 10,
    fetcher: async (_input, init) =>
      await new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener(
          "abort",
          () => reject(new DOMException("aborted", "AbortError")),
          { once: true },
        );
      }),
  });
  await harness.tokenStore.save({
    accessToken: "expired-access-token",
    refreshToken: "stored-refresh-token",
    expiresAt: Date.now() - 1_000,
    lastCheckedAt: new Date().toISOString(),
  });

  await assert.rejects(
    harness.service.getAccessToken(),
    (error: unknown) =>
      error instanceof GoogleTokenRefreshError &&
      error.message === "Google access-token refresh timed out.",
  );
});
