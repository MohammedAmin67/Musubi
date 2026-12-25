const GOOGLE_OAUTH_CLIENT_ID_ENV = "GOOGLE_OAUTH_CLIENT_ID";
const GOOGLE_OAUTH_CLIENT_ID_PATTERN =
  /^[0-9]+-[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/;

export function loadGoogleOAuthClientId(
  environment: NodeJS.ProcessEnv = process.env,
): string {
  const clientId = environment[GOOGLE_OAUTH_CLIENT_ID_ENV]?.trim();

  if (!clientId) {
    throw new Error(
      `Google OAuth configuration is missing. Set ${GOOGLE_OAUTH_CLIENT_ID_ENV} in the local environment.`,
    );
  }

  if (!GOOGLE_OAUTH_CLIENT_ID_PATTERN.test(clientId)) {
    throw new Error(
      `Google OAuth configuration is invalid. ${GOOGLE_OAUTH_CLIENT_ID_ENV} must be a Google OAuth client ID ending in .apps.googleusercontent.com.`,
    );
  }

  return clientId;
}
