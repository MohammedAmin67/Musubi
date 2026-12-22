import { setupShowcase } from '@/animations/showcase';
import { AppWindow } from '@/components/showcase/AppWindow';
import { StoryBeats, type Beat } from '@/components/ui/StoryBeats';
import { useGsapScope } from '@/hooks/useGsapScope';

const BEATS: readonly Beat[] = [
  { title: 'See everything at a glance.', body: 'Drive connection, today’s backups and what is waiting, in one calm window.' },
  { title: 'Know how much space it uses.', body: 'Backups live inside a storage allocation you can see.' },
  { title: 'Watch uploads as they happen.', body: 'Every finished download appears with its status.' },
  { title: 'Decide what happens on delete.', body: 'Switch Deletion Sync on or off, and keep chosen files out of your backup.' },
];

export function Showcase() {
  const ref = useGsapScope<HTMLElement>(setupShowcase);

  return (
    <section ref={ref} id="showcase" aria-label="The app" className="story showcase relative h-[100svh] min-h-[38rem] w-full overflow-hidden">
      {/* Captions come first in the DOM so they read before the mockup under reduced motion. */}
      <StoryBeats beats={BEATS} className="inset-x-6 top-[11%] md:inset-x-16 md:top-[11%] md:max-w-[40rem]" />

      <div className="story-decor absolute inset-0 flex flex-col items-center justify-end gap-3 pb-[4%]" style={{ perspective: '1400px' }}>
        <AppWindow />
        <p className="px-6 text-center text-xs text-muted">Illustrative interface with sample data. The released app may look different.</p>
      </div>
    </section>
  );
}
