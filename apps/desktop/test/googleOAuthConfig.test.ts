import assert from "node:assert/strict";
import { test } from "node:test";
import { loadGoogleOAuthClientId } from "../src/main/services/googleOAuthConfig.ts";

const validClientId = "123456789012-example.apps.googleusercontent.com";

test("loads a valid Google OAuth client ID from the environment", () => {
  assert.equal(
    loadGoogleOAuthClientId({ GOOGLE_OAUTH_CLIENT_ID: validClientId }),
    validClientId,
  );
});

test("reports missing Google OAuth configuration without exposing a value", () => {
  assert.throws(
    () => loadGoogleOAuthClientId({}),
    {
      message:
        "Google OAuth configuration is missing. Set GOOGLE_OAUTH_CLIENT_ID in the local environment.",
    },
  );
});

test("rejects malformed client IDs without echoing the supplied value", () => {
  const invalidClientId = "not-a-google-client-id";
  assert.throws(
    () =>
      loadGoogleOAuthClientId({
        GOOGLE_OAUTH_CLIENT_ID: invalidClientId,
      }),
    (error: unknown) => {
      assert(error instanceof Error);
      assert.match(error.message, /Google OAuth configuration is invalid/);
      assert.equal(error.message.includes(invalidClientId), false);
      return true;
    },
  );
});
