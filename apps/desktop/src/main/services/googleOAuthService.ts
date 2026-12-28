import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from "node:http";
import type { DriveConnection } from "@musubi/contracts";
import type {
  GoogleOAuthTokens,
  GoogleTokenStore,
} from "./googleTokenStore.ts";
import { SecureStorageError } from "./googleTokenStore.ts";

const AUTHORIZATION_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const DRIVE_FILE_SCOPE = "https://www.googleapis.com/auth/drive.file";
const CALLBACK_PATH = "/";
const DEFAULT_CALLBACK_TIMEOUT_MS = 5 * 60 * 1_000;
const DEFAULT_TOKEN_EXCHANGE_TIMEOUT_MS = 30_000;
const DEFAULT_TOKEN_REFRESH_TIMEOUT_MS = 15_000;
const ACCESS_TOKEN_REFRESH_SKEW_MS = 60_000;

type CallbackOutcome =
  | { kind: "authorized"; code: string }
  | { kind: "cancelled" };

interface CallbackSession {
  redirectUri: string;
  result: Promise<CallbackOutcome>;
  cancel(): void;
  close(): Promise<void>;
}

interface ActiveFlow {
  cancelled: boolean;
  controller: AbortController;
  callback?: CallbackSession;
  finished: Promise<void>;
  finish(): void;
}

interface PkcePair {
  verifier: string;
  challenge: string;
}

interface GoogleTokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  token_type: string;
}

export interface GoogleOAuthServiceOptions {
  clientId: string;
  tokenStore: GoogleTokenStore;
  openExternal(url: string): Promise<void>;
  fetcher?: typeof fetch;
  callbackTimeoutMs?: number;
  tokenExchangeTimeoutMs?: number;
  tokenRefreshTimeoutMs?: number;
}

export class GoogleReauthenticationRequiredError extends Error {
  constructor(message = "Google Drive authorization is required.") {
    super(message);
    this.name = "GoogleReauthenticationRequiredError";
  }
}

export class GoogleTokenRefreshError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GoogleTokenRefreshError";
  }
}

function writeCallbackResponse(
  response: ServerResponse,
  statusCode: number,
  message: string,
): void {
  response.writeHead(statusCode, {
    "Cache-Control": "no-store",
    "Content-Type": "text/plain; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
  });
  response.end(message);
}

function isStateMatch(expectedState: string, suppliedState: string): boolean {
  const expected = Buffer.from(expectedState, "utf8");
  const supplied = Buffer.from(suppliedState, "utf8");
  return (
    expected.length === supplied.length &&
    timingSafeEqual(expected, supplied)
  );
}

function hasSingleValue(url: URL, key: string): boolean {
  return url.searchParams.getAll(key).length === 1;
}

function isAuthorizationCode(value: string): boolean {
  return (
    value.length > 0 &&
    value.length <= 4_096 &&
    !/[^\x21-\x7e]/.test(value)
  );
}

function getCallbackUrl(request: IncomingMessage): URL | null {
  const target = request.url;
  if (
    !target ||
    target.length > 8_192 ||
    !target.startsWith("/") ||
    target.startsWith("//")
  ) {
    return null;
  }

  try {
    return new URL(target, "http://127.0.0.1");
  } catch {
    return null;
  }
}

export function createPkcePair(): PkcePair {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256")
    .update(verifier, "ascii")
    .digest("base64url");
  return { verifier, challenge };
}

export function createOAuthState(): string {
  return randomBytes(32).toString("base64url");
}

export async function createLoopbackCallbackSession(
  expectedState: string,
  timeoutMs = DEFAULT_CALLBACK_TIMEOUT_MS,
): Promise<CallbackSession> {
  let resolveResult!: (result: CallbackOutcome) => void;
  let rejectResult!: (error: Error) => void;
  let settled = false;
  let timeout: NodeJS.Timeout | undefined;
  let closePromise: Promise<void> | undefined;

  const result = new Promise<CallbackOutcome>((resolve, reject) => {
    resolveResult = resolve;
    rejectResult = reject;
  });
  void result.catch(() => {});

  const settle = (outcome: CallbackOutcome): void => {
    if (settled) {
      return;
    }
    settled = true;
    if (timeout) {
      clearTimeout(timeout);
      timeout = undefined;
    }
    resolveResult(outcome);
  };

  const fail = (error: Error): void => {
    if (settled) {
      return;
    }
    settled = true;
    if (timeout) {
      clearTimeout(timeout);
      timeout = undefined;
    }
    rejectResult(error);
  };

  const server: Server = createServer((request, response) => {
    if (settled) {
      writeCallbackResponse(response, 409, "This sign-in request is complete.");
      return;
    }

    if (request.method !== "GET") {
      writeCallbackResponse(response, 405, "Only GET is supported.");
      return;
    }

    const callbackUrl = getCallbackUrl(request);
    if (!callbackUrl || callbackUrl.pathname !== CALLBACK_PATH) {
      writeCallbackResponse(response, 404, "Callback path not found.");
      return;
    }

    if (!hasSingleValue(callbackUrl, "state")) {
      writeCallbackResponse(response, 400, "Invalid sign-in response.");
      return;
    }

    const suppliedState = callbackUrl.searchParams.get("state");
    if (
      !suppliedState ||
      !isStateMatch(expectedState, suppliedState)
    ) {
      writeCallbackResponse(response, 400, "Invalid sign-in response.");
      return;
    }

    const providerErrors = callbackUrl.searchParams.getAll("error");
    const codes = callbackUrl.searchParams.getAll("code");
    if (providerErrors.length > 0) {
      if (providerErrors.length !== 1 || codes.length !== 0) {
        writeCallbackResponse(response, 400, "Invalid sign-in response.");
        return;
      }

      const providerError = providerErrors[0];
      if (providerError === "access_denied") {
        writeCallbackResponse(
          response,
          200,
          "Sign-in was cancelled. You can return to Musubi.",
        );
        settle({ kind: "cancelled" });
        return;
      }

      writeCallbackResponse(
        response,
        400,
        "Google sign-in could not be completed. You can return to Musubi.",
      );
      fail(new Error("Google sign-in could not be completed."));
      return;
    }

    if (
      codes.length !== 1 ||
      !codes[0] ||
      !isAuthorizationCode(codes[0])
    ) {
      writeCallbackResponse(response, 400, "Invalid sign-in response.");
      return;
    }

    writeCallbackResponse(
      response,
      200,
      "Sign-in is complete. You can return to Musubi.",
    );
    settle({ kind: "authorized", code: codes[0] });
  });

  try {
    await new Promise<void>((resolve, reject) => {
      const onError = (error: Error): void => {
        server.off("listening", onListening);
        reject(error);
      };
      const onListening = (): void => {
        server.off("error", onError);
        resolve();
      };
      server.once("error", onError);
      server.once("listening", onListening);
      server.listen(0, "127.0.0.1");
    });
  } catch {
    if (server.listening) {
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
      });
    }
    throw new Error("Could not start the local Google sign-in callback.");
  }

  server.on("error", () => {
    fail(new Error("The local Google sign-in callback failed."));
  });

  const address = server.address();
  if (!address || typeof address === "string" || address.address !== "127.0.0.1") {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
    throw new Error("Could not bind the sign-in callback to localhost.");
  }

  timeout = setTimeout(() => {
    fail(new Error("Google sign-in timed out. Please try again."));
  }, timeoutMs);
  timeout.unref();

  return {
    redirectUri: `http://127.0.0.1:${address.port}`,
    result,
    cancel: () => settle({ kind: "cancelled" }),
    close: () => {
      if (timeout) {
        clearTimeout(timeout);
        timeout = undefined;
      }
      if (closePromise) {
        return closePromise;
      }
      closePromise = new Promise<void>((resolve, reject) => {
        if (!server.listening) {
          resolve();
          return;
        }
        server.close((error) => {
          if (error) {
            reject(
              new Error("Could not close the local Google sign-in callback."),
            );
          } else {
            resolve();
          }
        });
      });
      return closePromise;
    },
  };
}

function parseTokenResponse(value: unknown): GoogleTokenResponse {
  if (!isRecord(value)) {
    throw new Error("Google returned an invalid token response.");
  }

  if (
    typeof value.access_token !== "string" ||
    value.access_token.length === 0 ||
    (value.refresh_token !== undefined &&
      (typeof value.refresh_token !== "string" ||
        value.refresh_token.length === 0)) ||
    typeof value.expires_in !== "number" ||
    !Number.isSafeInteger(value.expires_in) ||
    value.expires_in <= 0 ||
    value.token_type !== "Bearer"
  ) {
    throw new Error("Google returned an invalid token response.");
  }

  return {
    access_token: value.access_token,
    refresh_token:
      typeof value.refresh_token === "string"
        ? value.refresh_token
        : undefined,
    expires_in: value.expires_in,
    token_type: value.token_type,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function connectionFromTokens(tokens: GoogleOAuthTokens | null): DriveConnection {
  return tokens
    ? { state: "connected", lastCheckedAt: tokens.lastCheckedAt }
    : { state: "disconnected", lastCheckedAt: null };
}

export class GoogleOAuthService {
  private readonly fetcher: typeof fetch;
  private readonly callbackTimeoutMs: number;
  private readonly tokenExchangeTimeoutMs: number;
  private readonly tokenRefreshTimeoutMs: number;
  private readonly options: GoogleOAuthServiceOptions;
  private activeFlow: ActiveFlow | undefined;
  private refreshPromise: Promise<string> | undefined;
  private reauthenticationRequired = false;
  private disconnecting = false;

  constructor(options: GoogleOAuthServiceOptions) {
    this.options = options;
    this.fetcher = options.fetcher ?? fetch;
    this.callbackTimeoutMs =
      options.callbackTimeoutMs ?? DEFAULT_CALLBACK_TIMEOUT_MS;
    this.tokenExchangeTimeoutMs =
      options.tokenExchangeTimeoutMs ?? DEFAULT_TOKEN_EXCHANGE_TIMEOUT_MS;
    this.tokenRefreshTimeoutMs =
      options.tokenRefreshTimeoutMs ?? DEFAULT_TOKEN_REFRESH_TIMEOUT_MS;
  }

  async getConnection(): Promise<DriveConnection> {
    if (this.activeFlow) {
      return { state: "connecting", lastCheckedAt: null };
    }
    if (this.reauthenticationRequired) {
      return { state: "reauth-required", lastCheckedAt: null };
    }
    return this.getStoredConnection();
  }

  private async getStoredConnection(): Promise<DriveConnection> {
    if (this.reauthenticationRequired) {
      return { state: "reauth-required", lastCheckedAt: null };
    }
    try {
      return connectionFromTokens(await this.options.tokenStore.load());
    } catch (error) {
      if (error instanceof Error && error.name === "SecureStorageError") {
        return { state: "error", lastCheckedAt: null };
      }
      throw error;
    }
  }

  async connect(): Promise<DriveConnection> {
    if (this.activeFlow) {
      throw new Error("Google sign-in is already in progress.");
    }

    let finish!: () => void;
    const activeFlow: ActiveFlow = {
      cancelled: false,
      controller: new AbortController(),
      finished: new Promise<void>((resolve) => {
        finish = resolve;
      }),
      finish: () => finish(),
    };
    this.activeFlow = activeFlow;

    let callback: CallbackSession | undefined;
    try {
      await this.options.tokenStore.assertEncryptionAvailable();
      const existingTokens = await this.options.tokenStore.load();
      if (activeFlow.cancelled) {
        return await this.getStoredConnection();
      }

      const state = createOAuthState();
      const pkce = createPkcePair();
      callback = await createLoopbackCallbackSession(
        state,
        this.callbackTimeoutMs,
      );
      activeFlow.callback = callback;
      if (activeFlow.cancelled) {
        callback.cancel();
        return await this.getConnection();
      }

      const authorizationUrl = new URL(AUTHORIZATION_ENDPOINT);
      authorizationUrl.searchParams.set("client_id", this.options.clientId);
      authorizationUrl.searchParams.set("redirect_uri", callback.redirectUri);
      authorizationUrl.searchParams.set("response_type", "code");
      authorizationUrl.searchParams.set("scope", DRIVE_FILE_SCOPE);
      authorizationUrl.searchParams.set("access_type", "offline");
      authorizationUrl.searchParams.set("prompt", "consent");
      authorizationUrl.searchParams.set("state", state);
      authorizationUrl.searchParams.set("code_challenge", pkce.challenge);
      authorizationUrl.searchParams.set("code_challenge_method", "S256");

      const openPromise = Promise.resolve()
        .then(() => this.options.openExternal(authorizationUrl.href))
        .then(
          () => ({ kind: "opened" as const }),
          () => ({ kind: "open-failed" as const }),
        );
      const callbackPromise = callback.result.then(
        (outcome) => ({ kind: "callback" as const, outcome }),
        (error: unknown) => ({ kind: "callback-failed" as const, error }),
      );
      const first = await Promise.race([openPromise, callbackPromise]);

      let outcome: CallbackOutcome;
      if (first.kind === "callback") {
        outcome = first.outcome;
      } else if (first.kind === "callback-failed") {
        throw first.error instanceof Error
          ? first.error
          : new Error("Google sign-in could not be completed.");
      } else if (first.kind === "open-failed") {
        throw new Error("Could not open Google sign-in in the system browser.");
      } else {
        outcome = await callback.result;
      }

      await callback.close();
      activeFlow.callback = undefined;

      if (outcome.kind === "cancelled" || activeFlow.cancelled) {
        return await this.getStoredConnection();
      }

      const exchangedTokens = await this.exchangeAuthorizationCode(
        outcome.code,
        callback.redirectUri,
        pkce.verifier,
        activeFlow,
      );
      if (!exchangedTokens || activeFlow.cancelled) {
        return await this.getStoredConnection();
      }

      const refreshToken =
        exchangedTokens.refresh_token ?? existingTokens?.refreshToken;
      if (!refreshToken) {
        throw new Error(
          "Google did not provide offline access. Please try connecting again.",
        );
      }

      await this.options.tokenStore.save({
        accessToken: exchangedTokens.access_token,
        refreshToken,
        expiresAt: Date.now() + exchangedTokens.expires_in * 1_000,
        lastCheckedAt: new Date().toISOString(),
      });
      this.reauthenticationRequired = false;
      return await this.getStoredConnection();
    } catch (error) {
      if (activeFlow.cancelled) {
        return await this.getStoredConnection();
      }
      throw error;
    } finally {
      try {
        await callback?.close();
      } finally {
        if (this.activeFlow === activeFlow) {
          this.activeFlow = undefined;
        }
        activeFlow.finish();
      }
    }
  }

  async cancelAuthorization(): Promise<DriveConnection> {
    const activeFlow = this.activeFlow;
    if (activeFlow) {
      activeFlow.cancelled = true;
      activeFlow.controller.abort();
      activeFlow.callback?.cancel();
      await activeFlow.finished;
    }
    return await this.getConnection();
  }

  async disconnect(): Promise<DriveConnection> {
    await this.cancelAuthorization();
    this.disconnecting = true;
    try {
      const refreshPromise = this.refreshPromise;
      if (refreshPromise) {
        await refreshPromise.catch(() => undefined);
      }
      await this.options.tokenStore.clear();
      this.reauthenticationRequired = false;
      return await this.getConnection();
    } finally {
      this.disconnecting = false;
    }
  }

  async shutdown(): Promise<void> {
    const activeFlow = this.activeFlow;
    if (activeFlow) {
      activeFlow.cancelled = true;
      activeFlow.controller.abort();
      activeFlow.callback?.cancel();
      await activeFlow.finished;
    }
  }

  async getAccessToken(): Promise<string> {
    if (this.reauthenticationRequired || this.disconnecting) {
      throw new GoogleReauthenticationRequiredError();
    }

    const tokens = await this.options.tokenStore.load();
    if (!tokens || this.disconnecting) {
      throw new GoogleReauthenticationRequiredError();
    }
    if (tokens.expiresAt > Date.now() + ACCESS_TOKEN_REFRESH_SKEW_MS) {
      return tokens.accessToken;
    }

    return this.refreshAccessToken(tokens);
  }

  private refreshAccessToken(tokens: GoogleOAuthTokens): Promise<string> {
    if (this.refreshPromise) {
      return this.refreshPromise;
    }

    const refreshPromise = this.refreshStoredTokens(tokens);
    this.refreshPromise = refreshPromise;
    void refreshPromise.then(
      () => {
        if (this.refreshPromise === refreshPromise) {
          this.refreshPromise = undefined;
        }
      },
      () => {
        if (this.refreshPromise === refreshPromise) {
          this.refreshPromise = undefined;
        }
      },
    );
    return refreshPromise;
  }

  private async refreshStoredTokens(
    tokens: GoogleOAuthTokens,
  ): Promise<string> {
    const controller = new AbortController();
    let timedOut = false;
    const timeout = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, this.tokenRefreshTimeoutMs);
    const body = new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: tokens.refreshToken,
      client_id: this.options.clientId,
    });

    try {
      const response = await this.fetcher(TOKEN_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
        redirect: "error",
        signal: controller.signal,
      });

      if (!response.ok) {
        let responseBody: unknown;
        try {
          responseBody = await response.json();
        } catch {
          responseBody = undefined;
        }
        if (isRecord(responseBody) && responseBody.error === "invalid_grant") {
          this.reauthenticationRequired = true;
          throw new GoogleReauthenticationRequiredError(
            "Google Drive authorization expired. Please reconnect your account.",
          );
        }
        throw new GoogleTokenRefreshError(
          "Google rejected the access-token refresh request.",
        );
      }

      let responseBody: unknown;
      try {
        responseBody = await response.json();
      } catch {
        throw new GoogleTokenRefreshError(
          "Google returned an invalid token response.",
        );
      }
      const refreshedTokens = parseTokenResponse(responseBody);
      const newTokens: GoogleOAuthTokens = {
        accessToken: refreshedTokens.access_token,
        refreshToken: refreshedTokens.refresh_token ?? tokens.refreshToken,
        expiresAt: Date.now() + refreshedTokens.expires_in * 1_000,
        lastCheckedAt: new Date().toISOString(),
      };
      await this.options.tokenStore.save(newTokens);
      this.reauthenticationRequired = false;
      return newTokens.accessToken;
    } catch (error) {
      if (
        error instanceof GoogleReauthenticationRequiredError ||
        error instanceof GoogleTokenRefreshError ||
        error instanceof SecureStorageError
      ) {
        throw error;
      }
      if (timedOut) {
        throw new GoogleTokenRefreshError(
          "Google access-token refresh timed out.",
        );
      }
      throw new GoogleTokenRefreshError(
        "Google access-token refresh failed.",
      );
    } finally {
      clearTimeout(timeout);
    }
  }

  private async exchangeAuthorizationCode(
    code: string,
    redirectUri: string,
    verifier: string,
    activeFlow: ActiveFlow,
  ): Promise<GoogleTokenResponse | null> {
    const body = new URLSearchParams({
      grant_type: "authorization_code",
      code,
      client_id: this.options.clientId,
      redirect_uri: redirectUri,
      code_verifier: verifier,
    });

    const timeout = setTimeout(
      () => activeFlow.controller.abort(),
      this.tokenExchangeTimeoutMs,
    );
    try {
      const response = await this.fetcher(TOKEN_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
        redirect: "error",
        signal: activeFlow.controller.signal,
      });
      if (!response.ok) {
        throw new Error("Google rejected the authorization code.");
      }

      let responseBody: unknown;
      try {
        responseBody = await response.json();
      } catch {
        throw new Error("Google returned an invalid token response.");
      }
      return parseTokenResponse(responseBody);
    } catch (error) {
      if (activeFlow.cancelled) {
        return null;
      }
      if (error instanceof Error && error.message.startsWith("Google ")) {
        throw error;
      }
      throw new Error("Google token exchange failed or timed out.");
    } finally {
      clearTimeout(timeout);
    }
  }
}
