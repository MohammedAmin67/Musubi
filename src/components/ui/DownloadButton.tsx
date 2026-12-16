import { site } from '@/config/site';
import { WindowsGlyph } from './WindowsGlyph';

const base =
  'inline-flex items-center gap-3 rounded-full px-7 py-4 text-[0.95rem] font-medium transition-colors duration-300';

/**
 * With a configured https URL this is a real download link. Without one it is a disabled
 * control plus "Coming soon", and no href exists anywhere in the DOM.
 */
export function DownloadButton() {
  if (site.downloadUrl) {
    return (
      <a href={site.downloadUrl} className={`${base} bg-fg text-bg hover:bg-accent`}>
        <WindowsGlyph />
        Download for Windows
      </a>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
      <button
        type="button"
        disabled
        aria-describedby="coming-soon-note"
        className={`${base} cursor-not-allowed bg-fg/90 text-bg opacity-60`}
      >
        <WindowsGlyph />
        Download for Windows
      </button>
      <span id="coming-soon-note" className="text-sm text-muted">
        Coming soon. The installer isn’t released yet.
      </span>
    </div>
  );
}
