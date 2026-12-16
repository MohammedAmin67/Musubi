/**
 * Central, configurable site data.
 *
 * The installer does not exist yet. Nothing here may ever produce a fake download link:
 * every URL is optional and only accepted when it is a valid https URL.
 */
function parseHttpsUrl(value: string | undefined): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    return url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

export const site = {
  name: 'Musubi',
  kanji: '結び',
  /** null until a real installer is published. Set VITE_DOWNLOAD_URL to enable the button. */
  downloadUrl: parseHttpsUrl(import.meta.env.VITE_DOWNLOAD_URL),
  releaseNotesUrl: parseHttpsUrl(import.meta.env.VITE_RELEASE_NOTES_URL),
  version: import.meta.env.VITE_APP_VERSION?.trim() || null,
  // TODO(owner): confirm the supported Windows versions before launch.
  compatibility: 'Windows 10 and Windows 11',
} as const;

export const navLinks = [
  { href: '#problem', label: 'The problem' },
  { href: '#solution', label: 'The solution' },
  { href: '#download', label: 'Download' },
] as const;
