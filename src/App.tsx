import { useEffect } from 'react';
import { Footer } from '@/components/layout/Footer';
import { Nav } from '@/components/layout/Nav';
import { Download } from '@/components/sections/Download';
import { Hero } from '@/components/sections/Hero';
import { Problem } from '@/components/sections/Problem';
import { Solution } from '@/components/sections/Solution';
import { useSmoothScroll } from '@/hooks/useSmoothScroll';
import { ScrollTrigger } from '@/lib/gsap';

export default function App() {
  useSmoothScroll();

  // Web fonts change text metrics; re-measure every trigger once they have loaded.
  useEffect(() => {
    let cancelled = false;
    void document.fonts?.ready.then(() => {
      if (!cancelled) ScrollTrigger.refresh();
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-full focus:bg-fg focus:px-4 focus:py-2 focus:text-bg">
        Skip to content
      </a>
      <Nav />
      <main id="main">
        <Hero />
        <Problem />
        <Solution />
        {/* TODO next: HowItWorks, Showcase (pinned app mockup), Features, Security. Order matters: pinned sections must mount in document order. */}
        <Download />
      </main>
      <Footer />
    </>
  );
}
