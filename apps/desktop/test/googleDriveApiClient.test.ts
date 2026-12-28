import assert from "node:assert/strict";
import { test } from "node:test";
import {
  GoogleDriveAuthenticationError,
  GoogleDriveApiClient,
  GoogleDriveApiError,
} from "../src/main/services/googleDriveApiClient.ts";

const accessToken = "main-process-only-access-token";

function createClient(
  fetcher: typeof fetch,
  requestTimeoutMs?: number,
): GoogleDriveApiClient {
  return new GoogleDriveApiClient({
    oauthService: {
      getAccessToken: async () => accessToken,
    },
    fetcher,
    requestTimeoutMs,
  });
}

test("sends a GET request with the stored OAuth access token", async () => {
  const client = createClient(async (input, init) => {
    const url = new URL(String(input));
    assert.equal(url.href, "https://www.googleapis.com/drive/v3/files?pageSize=10");
    assert.equal(init?.method, "GET");
    assert.equal(
      new Headers(init?.headers).get("Authorization"),
      `Bearer ${accessToken}`,
    );
    return new Response(JSON.stringify({ files: [] }), { status: 200 });
  });

  assert.deepEqual(await client.get("files", { pageSize: "10" }), {
    files: [],
  });
});

test("rejects resources that could escape the Drive API path", async () => {
  let fetchCalled = false;
  const client = createClient(async () => {
    fetchCalled = true;
    return new Response("{}", { status: 200 });
  });

  await assert.rejects(client.get("../oauth2/token"), /Invalid Google Drive API resource/);
  assert.equal(fetchCalled, false);
});

test("signals that a 401 authentication failure may require reconnection", async () => {
  const client = createClient(async () =>
    new Response(
      JSON.stringify({
        error: "invalid_token",
        error_description: `Rejected ${accessToken}`,
      }),
      { status: 401 },
    ),
  );

  await assert.rejects(
    client.get("files"),
    (error: unknown) =>
      error instanceof GoogleDriveAuthenticationError &&
      error.status === 401 &&
      error.reconnectionMayBeRequired &&
      !error.message.includes(accessToken) &&
      !error.message.includes("invalid_token"),
  );
});

test("keeps other HTTP failures as ordinary Drive API errors", async () => {
  const client = createClient(async () =>
    new Response(JSON.stringify({ error: "insufficientPermissions" }), {
      status: 403,
    }),
  );

  await assert.rejects(
    client.get("files"),
    (error: unknown) =>
      error instanceof GoogleDriveApiError &&
      !(error instanceof GoogleDriveAuthenticationError) &&
      error.status === 403,
  );
});

test("reports network failures without forwarding underlying error details", async () => {
  const client = createClient(async () => {
    throw new Error(`Network failure with ${accessToken}`);
  });

  await assert.rejects(
    client.get("files"),
    (error: unknown) =>
      error instanceof Error &&
      error.message === "Google Drive request failed." &&
      !error.message.includes(accessToken),
  );
});

test("times out Drive requests", async () => {
  const client = createClient(
    async (_input, init) =>
      await new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener(
          "abort",
          () => reject(new DOMException("aborted", "AbortError")),
          { once: true },
        );
      }),
    10,
  );

  await assert.rejects(client.get("files"), /Google Drive request timed out/);
});
