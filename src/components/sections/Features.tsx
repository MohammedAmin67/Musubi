import type { ReactNode } from 'react';
import { setupFeatures } from '@/animations/features';
import { BackupVisual, DeletionVisual, GamesVisual, RecoveryVisual, StorageVisual } from '@/components/ui/FeatureVisuals';
import { SplitLines } from '@/components/ui/SplitLines';
import { useGsapScope } from '@/hooks/useGsapScope';

interface Feature {
  id: string;
  lines: readonly string[];
  body: string;
  visual: ReactNode;
}

const FEATURES: readonly Feature[] = [
  { id: 'backups', lines: ['Backed up the moment', 'a download finishes.'], body: 'Musubi detects completed downloads and uploads them to Google Drive automatically.', visual: <BackupVisual /> },
  { id: 'storage', lines: ['Backups inside a', 'space you can see.'], body: 'Keep backups within a storage allocation, and see how much of it they use.', visual: <StorageVisual /> },
  { id: 'games', lines: ['Games stay out', 'of your backup.'], body: 'Exclude game files, and anything else you would rather not back up.', visual: <GamesVisual /> },
  { id: 'deletion', lines: ['What happens on delete', 'is your call.'], body: 'Deletion Sync is configurable: choose whether deleting a file on your PC also removes its copy from Google Drive.', visual: <DeletionVisual /> },
  { id: 'recovery', lines: ['Format Windows.', 'Keep your files.'], body: 'Your backups sit in your own Google Drive, so they are still there after a reset or on a new computer.', visual: <RecoveryVisual /> },
];

export function Features() {
  const ref = useGsapScope<HTMLElement>(setupFeatures);

  return (
    <section ref={ref} id="features" aria-label="Features" className="features relative px-6 py-32 md:px-16 md:py-44">
      <div className="mx-auto max-w-[110rem]">
        {FEATURES.map((f) => (
          <article key={f.id} data-feature className="grid items-center gap-10 border-t border-line py-14 md:grid-cols-12 md:gap-12 md:py-20">
            <h3 className="font-display text-[clamp(1.9rem,3.8vw,3.6rem)] font-medium leading-[1.05] tracking-[-0.015em] md:col-span-6">
              <span className="sr-only">{f.lines.join(' ')}</span>
              <SplitLines lines={f.lines} />
            </h3>
            <p data-fade className="max-w-md text-base leading-relaxed text-muted md:col-span-3 md:text-lg">
              {f.body}
            </p>
            <div data-visual aria-hidden="true" className="md:col-span-3">
              {f.visual}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
