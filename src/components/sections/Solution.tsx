import { Check, Cloud, FolderOpen } from 'lucide-react';
import { setupSolution } from '@/animations/solution';
import { FileChip } from '@/components/ui/FileChip';
import { demoFiles } from '@/data/files';
import { useGsapScope } from '@/hooks/useGsapScope';

const BEATS = [
  { title: 'Musubi brings them into one place.', body: 'Choose it as your browser’s download folder. That’s the whole setup.' },
  { title: 'Then it follows them to Google Drive.', body: 'Each finished download is uploaded in the background.' },
  { title: 'Reset Windows. Sign in. They’re still there.', body: 'Your backup lives in your own Google Drive account.' },
] as const;

export function Solution() {
  const ref = useGsapScope<HTMLElement>(setupSolution);

  return (
    <section ref={ref} id="solution" aria-label="The solution" className="story relative h-[100svh] min-h-[34rem] w-full overflow-hidden">
      <div className="story-decor absolute inset-0" aria-hidden="true">
        {demoFiles.map((f) => (
          <div
            key={f.name}
            data-file
            data-depth={f.depth}
            className={`absolute h-0 w-0 ${f.mobile ? '' : 'hidden md:block'}`}
            style={{ left: `${f.x}%`, top: `${f.y}%` }}
          >
            <div data-float className="absolute left-0 top-0">
              <FileChip name={f.name} kind={f.kind} depth={f.depth} />
            </div>
          </div>
        ))}

        <svg className="pointer-events-none absolute inset-0 h-full w-full" fill="none">
          <path data-link pathLength={1} stroke="rgb(var(--accent) / 0.45)" strokeWidth="1" strokeDasharray="1" strokeDashoffset="1" />
        </svg>

        {/* Zero-size anchors: left/top is the visual centre, so GSAP can scale them in place. */}
        <div data-folder className="absolute left-1/2 top-[38%] h-0 w-0 md:left-[26%] md:top-1/2">
          <div className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-3 text-fg">
            <FolderOpen size={92} strokeWidth={0.6} className="text-accent" />
            <span className="whitespace-nowrap text-sm">Musubi Downloads</span>
            <span className="block h-px w-28 bg-line">
              <span data-folder-fill className="block h-full origin-left bg-accent" />
            </span>
          </div>
        </div>

        <div data-cloud className="absolute left-1/2 top-[72%] h-0 w-0 md:left-[76%] md:top-[46%]">
          <div data-cloud-glow className="absolute left-0 top-0 opacity-0">
            <div className="cloud-glow h-72 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full" />
          </div>
          <div className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-3 text-fg">
            <Cloud size={104} strokeWidth={0.6} className="text-accent" />
            <span className="whitespace-nowrap text-sm">Google Drive</span>
            <span className="relative block h-5 w-40 text-center text-xs text-muted">
              <span data-status-waiting className="absolute inset-0">
                Waiting for files
              </span>
              <span data-status-done className="absolute inset-0 inline-flex items-center justify-center gap-1.5 text-accent opacity-0">
                <Check size={14} strokeWidth={1.5} /> Backed up
              </span>
            </span>
          </div>
        </div>

        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} data-particle className="absolute left-0 top-0 opacity-0">
            <div data-arc>
              <span className="block h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-[2px] bg-accent shadow-[0_0_12px_rgb(var(--accent)/0.8)]" />
            </div>
          </div>
        ))}
      </div>

      <div className="story-beats absolute inset-x-6 top-[10%] grid md:inset-x-16 md:top-[11%] md:max-w-[44rem]">
        {BEATS.map((b) => (
          <div key={b.title} data-beat className="col-start-1 row-start-1">
            <h2 className="beat-title">{b.title}</h2>
            <p className="mt-4 max-w-md text-base leading-relaxed text-muted md:text-lg">{b.body}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
