import { Check, Cloud, FileText, FolderOpen } from 'lucide-react';
import { setupHowItWorks } from '@/animations/howItWorks';
import { FileChip } from '@/components/ui/FileChip';
import { StoryBeats, type Beat } from '@/components/ui/StoryBeats';
import { useGsapScope } from '@/hooks/useGsapScope';

const BEATS: readonly Beat[] = [
  { title: 'Choose Musubi Downloads as your download location.', body: 'Set it once in your browser’s settings.' },
  { title: 'Download files the way you always do.', body: 'Nothing about how you browse changes.' },
  { title: 'Musubi detects each completed download.', body: 'There is no button to press.' },
  { title: 'The file goes to Google Drive.', body: 'It is uploaded automatically, in the background.' },
  { title: 'Your cloud copy stays put.', body: 'The file now exists in two places: your PC and your Drive.' },
];

const OLD_PATH = 'C:\\Users\\You\\Downloads';
const NEW_PATH = 'C:\\Users\\You\\Musubi Downloads';
const SAMPLE = 'invoice_2026.pdf';

export function HowItWorks() {
  const ref = useGsapScope<HTMLElement>(setupHowItWorks);

  return (
    <section ref={ref} id="how-it-works" aria-label="How it works" className="story relative h-[100svh] min-h-[36rem] w-full overflow-hidden">
      <div className="story-decor absolute inset-0" aria-hidden="true">
        {/* Step 1 and 2: a generic browser download-settings panel. */}
        <div data-hiw-panel className="absolute left-6 right-6 top-[37%] rounded-xl border border-line bg-surface/80 p-5 md:left-[46%] md:right-16 md:top-[20%] md:p-6">
          <p className="text-sm text-muted">Browser settings · Downloads</p>
          <div className="mt-4 flex items-center justify-between gap-4 border-b border-line pb-4">
            <div className="min-w-0 flex-1">
              <p className="text-xs text-muted">Location</p>
              <div className="relative mt-1 h-5 text-sm">
                <span data-loc-old className="absolute inset-0 truncate">{OLD_PATH}</span>
                <span data-loc-new className="absolute inset-0 truncate text-accent opacity-0">{NEW_PATH}</span>
              </div>
            </div>
            <span className="shrink-0 rounded-full border border-line px-3 py-1 text-xs text-muted">Change</span>
          </div>
          <div data-dl-row className="mt-4 flex items-center gap-3 text-sm">
            <FileText size={16} strokeWidth={1.25} className="shrink-0 text-accent" />
            <span className="shrink-0">{SAMPLE}</span>
            <span className="block h-px flex-1 bg-line">
              <span data-dl-bar className="block h-full origin-left bg-accent" />
            </span>
          </div>
        </div>

        <svg className="pointer-events-none absolute inset-0 h-full w-full" fill="none">
          <path data-link pathLength={1} stroke="rgb(var(--accent) / 0.45)" strokeWidth="1" strokeDasharray="1" strokeDashoffset="1" />
        </svg>

        {/* Folder (zero-size anchor: left/top is its centre). */}
        <div data-folder className="absolute left-[27%] top-[80%] h-0 w-0 md:left-[58%] md:top-[72%]">
          <div data-detect-ring className="absolute left-0 top-0">
            <div className="h-28 w-28 -translate-x-1/2 -translate-y-1/2 rounded-full border border-accent/60" />
          </div>
          <div className="absolute -translate-x-1/2 -translate-y-[6.5rem]">
            <span data-detect-badge className="whitespace-nowrap rounded-full border border-line bg-surface px-3 py-1 text-xs text-fg">Download complete</span>
          </div>
          <div className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-2 text-fg">
            <FolderOpen size={72} strokeWidth={0.6} className="text-accent" />
            <span className="whitespace-nowrap text-sm">Musubi Downloads</span>
            <span data-folder-file className="flex items-center gap-1.5 whitespace-nowrap text-xs text-muted">
              <FileText size={12} strokeWidth={1.5} /> {SAMPLE}
            </span>
          </div>
        </div>

        <div data-cloud className="absolute left-[73%] top-[80%] h-0 w-0 md:left-[86%] md:top-[72%]">
          <div data-cloud-glow className="absolute left-0 top-0 opacity-0">
            <div className="cloud-glow h-60 w-60 -translate-x-1/2 -translate-y-1/2 rounded-full" />
          </div>
          <div className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-2 text-fg">
            <Cloud size={80} strokeWidth={0.6} className="text-accent" />
            <span className="whitespace-nowrap text-sm">Google Drive</span>
            <span data-cloud-file className="flex items-center gap-1.5 whitespace-nowrap text-xs text-accent">
              <Check size={12} strokeWidth={1.75} /> {SAMPLE}
            </span>
          </div>
        </div>

        {/* Travelling files: downloaded file (panel to folder) and uploaded copy (folder to cloud). */}
        <div data-hiw-file className="absolute left-0 top-0 opacity-0">
          <FileChip name={SAMPLE} kind="doc" depth={0.8} />
        </div>
        <div data-hiw-copy className="absolute left-0 top-0 opacity-0">
          <FileChip name={SAMPLE} kind="doc" depth={0.8} />
        </div>

        {/* Progress rail: five steps, one segment each. */}
        <div className="absolute bottom-8 left-6 flex gap-2 md:left-16">
          {BEATS.map((b) => (
            <span key={b.title} className="block h-px w-10 bg-line">
              <span data-rail-fill className="block h-full origin-left bg-accent" />
            </span>
          ))}
        </div>
      </div>

      <StoryBeats beats={BEATS} stepCounter className="inset-x-6 top-[9%] md:inset-x-16 md:top-1/2 md:-translate-y-1/2 md:max-w-[28rem]" />
    </section>
  );
}
