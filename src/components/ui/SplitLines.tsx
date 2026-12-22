import { Fragment } from 'react';

interface SplitLinesProps {
  lines: readonly string[];
}

/**
 * Renders text as masked lines of per-character spans for GSAP reveals.
 * Parent should provide an accessible name (e.g. an sr-only copy); these spans are aria-hidden.
 */
export function SplitLines({ lines }: SplitLinesProps) {
  return (
    <span aria-hidden="true">
      {lines.map((line, li) => {
        const words = line.split(' ');
        return (
          <span key={li} className="block overflow-hidden pb-[0.14em]">
            {words.map((word, wi) => (
              <Fragment key={wi}>
                <span className="inline-block whitespace-nowrap">
                  {[...word].map((char, ci) => (
                    <span key={ci} data-char className="inline-block will-change-transform">
                      {char}
                    </span>
                  ))}
                </span>
                {/* A normal space between words, so long lines wrap on narrow screens instead of being clipped by the mask. */}
                {wi < words.length - 1 ? ' ' : null}
              </Fragment>
            ))}
          </span>
        );
      })}
    </span>
  );
}
