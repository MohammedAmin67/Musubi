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
  { href: '#problem', label: 'Why' },
  { href: '#how-it-works', label: 'How it works' },
  { href: '#showcase', label: 'The app' },
  { href: '#features', label: 'Features' },
  { href: '#security', label: 'Security' },
  { href: '#download', label: 'Download' },
] as const;

/**
 * Security copy rule: only facts the product owner has verified may be rendered.
 * Every entry here comes from the original product brief. Do NOT add OAuth scopes,
 * encryption claims or credential-storage details until they are confirmed.
 * Set `verified: false` to hold an entry back without deleting it.
 */
export const securityFacts = [
  { title: 'Google OAuth', body: 'Musubi connects to Google Drive using Google OAuth.', verified: true },
  { title: 'Your own Drive', body: 'Backups are uploaded to your Google Drive account.', verified: true },
  { title: 'Deletion is your setting', body: 'Deletion Sync is a control you configure. You decide whether deleting a file on your PC also affects its Drive copy.', verified: true },
  { title: 'Exclusions are yours', body: 'You choose which files and games are left out of your backup.', verified: true },
] as const;
