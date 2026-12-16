import { setupDownload } from '@/animations/download';
import { trefoilPath } from '@/components/brand/knotPath';
import { DownloadButton } from '@/components/ui/DownloadButton';
import { SplitLines } from '@/components/ui/SplitLines';
import { site } from '@/config/site';
import { useGsapScope } from '@/hooks/useGsapScope';

const mark = trefoilPath(64);

export function Download() {
  const ref = useGsapScope<HTMLElement>(setupDownload);

  return (
    <section ref={ref} id="download" aria-labelledby="download-title" className="download relative flex min-h-[100svh] items-center overflow-hidden px-6 py-32 md:px-16">
      <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className="pointer-events-none absolute -right-[12vw] top-1/2 h-[90vmin] w-[90vmin] -translate-y-1/2 text-accent opacity-25">
        <path data-download-mark d={mark} pathLength={1} stroke="currentColor" strokeWidth={0.18} style={{ strokeDasharray: 1 }} />
      </svg>

      <div className="relative z-10 mx-auto w-full max-w-[110rem]">
        <h2 id="download-title" className="font-display text-[clamp(3rem,10.5vw,10.5rem)] font-medium leading-[0.95] tracking-[-0.02em]">
          <span className="sr-only">Keep what matters.</span>
          <SplitLines lines={['Keep what', 'matters.']} />
        </h2>

        <div data-dl-fade className="mt-12">
          <DownloadButton />
        </div>

        <dl data-dl-fade className="mt-16 grid max-w-3xl gap-x-12 gap-y-6 border-t border-line pt-8 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-muted">Works on</dt>
            <dd className="mt-1">{site.compatibility}</dd>
          </div>
          <div>
            <dt className="text-muted">Version</dt>
            <dd className="mt-1">{site.version ?? 'Not released yet'}</dd>
          </div>
          <div>
            <dt className="text-muted">Release notes</dt>
            <dd className="mt-1">
              {site.releaseNotesUrl ? (
                <a href={site.releaseNotesUrl} className="underline decoration-line underline-offset-4 hover:decoration-accent">
                  Read the notes
                </a>
              ) : (
                'Published with the first release'
              )}
            </dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
