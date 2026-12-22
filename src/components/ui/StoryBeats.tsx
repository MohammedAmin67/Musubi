export interface Beat {
  title: string;
  body?: string;
}

interface StoryBeatsProps {
  beats: readonly Beat[];
  /** Positioning classes for the caption block. */
  className: string;
  /** Show "n of N" above each beat. Only for genuinely sequential content. */
  stepCounter?: boolean;
}

/**
 * Stacked captions swapped by `addBeats`. All beats share one grid cell, so the block
 * keeps the height of the tallest one. Under reduced motion CSS lays them out as plain text.
 */
export function StoryBeats({ beats, className, stepCounter = false }: StoryBeatsProps) {
  return (
    <div className={`story-beats absolute grid ${className}`}>
      {beats.map((b, i) => (
        <div key={b.title} data-beat className="col-start-1 row-start-1">
          {stepCounter && <p className="mb-4 text-sm text-muted tabular-nums">{`${i + 1} of ${beats.length}`}</p>}
          <h2 className="beat-title">{b.title}</h2>
          {b.body && <p className="mt-4 max-w-md text-base leading-relaxed text-muted md:text-lg">{b.body}</p>}
        </div>
      ))}
    </div>
  );
}
