export function loadDevelopmentEnvironment(
  envFilePath: string,
  isPackaged: boolean,
): void {
  if (isPackaged) {
    return;
  }

  try {
    process.loadEnvFile(envFilePath);
  } catch (error) {
    if (
      error instanceof Error &&
      "code" in error &&
      error.code === "ENOENT"
    ) {
      return;
    }
    throw error;
  }
}
