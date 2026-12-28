import {
  GoogleReauthenticationRequiredError,
  GoogleTokenRefreshError,
  type GoogleOAuthService,
} from "./googleOAuthService.ts";

const DRIVE_API_BASE_URL = "https://www.googleapis.com/drive/v3/";
const DEFAULT_REQUEST_TIMEOUT_MS = 15_000;

export interface GoogleDriveApiClientOptions {
  oauthService: Pick<GoogleOAuthService, "getAccessToken">;
  fetcher?: typeof fetch;
  requestTimeoutMs?: number;
}

export class GoogleDriveApiError extends Error {
  readonly status: number;

  constructor(
    status: number,
    message = `Google Drive rejected the request (HTTP ${status}).`,
  ) {
    super(message);
    this.name = "GoogleDriveApiError";
    this.status = status;
  }
}

export class GoogleDriveAuthenticationError extends GoogleDriveApiError {
  readonly reconnectionMayBeRequired = true;

  constructor() {
    super(401, "Google Drive authentication failed. Reconnecting may be required.");
    this.name = "GoogleDriveAuthenticationError";
  }
}

function createResourceUrl(
  resource: string,
  query: Readonly<Record<string, string>>,
): URL {
  if (
    !/^[A-Za-z0-9._~-]+(?:\/[A-Za-z0-9._~-]+)*$/.test(resource) ||
    resource.split("/").some((segment) => segment === "." || segment === "..")
  ) {
    throw new Error("Invalid Google Drive API resource.");
  }

  const url = new URL(resource, DRIVE_API_BASE_URL);
  if (
    url.origin !== "https://www.googleapis.com" ||
    !url.pathname.startsWith("/drive/v3/")
  ) {
    throw new Error("Invalid Google Drive API resource.");
  }

  for (const [key, value] of Object.entries(query)) {
    url.searchParams.set(key, value);
  }
  return url;
}

export class GoogleDriveApiClient {
  private readonly oauthService: Pick<GoogleOAuthService, "getAccessToken">;
  private readonly fetcher: typeof fetch;
  private readonly requestTimeoutMs: number;

  constructor(options: GoogleDriveApiClientOptions) {
    this.oauthService = options.oauthService;
    this.fetcher = options.fetcher ?? fetch;
    this.requestTimeoutMs =
      options.requestTimeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;
  }

  async get(
    resource: string,
    query: Readonly<Record<string, string>> = {},
  ): Promise<unknown> {
    const url = createResourceUrl(resource, query);
    const accessToken = await this.oauthService.getAccessToken();
    const controller = new AbortController();
    let timedOut = false;
    const timeout = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, this.requestTimeoutMs);

    try {
      const response = await this.fetcher(url, {
        method: "GET",
        headers: { Authorization: `Bearer ${accessToken}` },
        redirect: "error",
        signal: controller.signal,
      });
      if (!response.ok) {
        if (response.status === 401) {
          throw new GoogleDriveAuthenticationError();
        }
        throw new GoogleDriveApiError(response.status);
      }

      try {
        return await response.json();
      } catch {
        throw new Error("Google Drive returned an invalid response.");
      }
    } catch (error) {
      if (
        error instanceof GoogleDriveApiError ||
        error instanceof GoogleReauthenticationRequiredError ||
        error instanceof GoogleTokenRefreshError ||
        (error instanceof Error &&
          error.message === "Google Drive returned an invalid response.")
      ) {
        throw error;
      }
      if (timedOut) {
        throw new Error("Google Drive request timed out.");
      }
      throw new Error("Google Drive request failed.");
    } finally {
      clearTimeout(timeout);
    }
  }
}
