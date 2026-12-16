import { lazy, Suspense } from 'react';
import { setupHero } from '@/animations/hero';
import { LogoMark } from '@/components/brand/LogoMark';
import { DownloadButton } from '@/components/ui/DownloadButton';
import { SplitLines } from '@/components/ui/SplitLines';
import { site } from '@/config/site';
import { useGsapScope } from '@/hooks/useGsapScope';

// The 3D stack is the heaviest part of the page: it loads after first paint.
const HeroKnot = lazy(() => import('@/three/HeroKnot'));

const HEADLINE = ['Your downloads.', 'Always protected.'] as const;

export function Hero() {
  const ref = useGsapScope<HTMLElement>(setupHero);

  return (
    <section ref={ref} id="top" aria-labelledby="hero-title" className="hero relative h-[100svh] min-h-[34rem] w-full overflow-hidden">
      <div data-hero-canvas className="absolute inset-0">
        <div className="hero-glow absolute inset-0" aria-hidden="true" />
        <Suspense fallback={null}>
          <HeroKnot />
        </Suspense>
      </div>

      {/* Intro: the mark draws itself, then gives way to the scene. */}
      <div data-intro className="pointer-events-none absolute inset-0 z-20 grid place-items-center bg-bg" aria-hidden="true">
        <div className="flex flex-col items-center gap-6 text-fg">
          <LogoMark size={132} strokeWidth={1.4} />
          <span data-mark-kanji lang="ja" className="font-display text-2xl tracking-[0.4em] text-muted">
            {site.kanji}
          </span>
        </div>
      </div>

      <div data-hero-copy className="relative z-10 flex h-full flex-col justify-end px-6 pb-24 md:px-16 md:pb-28">
        <h1 id="hero-title" className="max-w-[16ch] font-display text-[clamp(2.9rem,8.2vw,8.4rem)] font-medium leading-[0.98] tracking-[-0.02em]">
          <span className="sr-only">Your downloads. Always protected.</span>
          <SplitLines lines={HEADLINE} />
        </h1>
        <p data-hero-fade className="mt-7 max-w-[34rem] text-[1.05rem] leading-relaxed text-muted md:text-lg">
          Musubi runs quietly on Windows and backs up everything you download to your own Google Drive. A reset, a crash or a new laptop never costs you a file.
        </p>
        <div data-hero-fade className="mt-9">
          <DownloadButton />
        </div>
      </div>

      <div data-scroll-hint className="absolute bottom-8 right-6 z-10 flex flex-col items-center gap-3 md:right-16" aria-hidden="true">
        <span className="text-xs tracking-wide text-muted [writing-mode:vertical-rl]">Scroll</span>
        <span className="relative block h-12 w-px overflow-hidden bg-line">
          <span className="hint-dot absolute inset-x-0 top-0 block h-1/2 bg-accent" />
        </span>
      </div>
    </section>
  );
}
