import { gsap, MOTION_OK } from '@/lib/gsap';
import type { SectionSetup } from '@/hooks/useGsapScope';
import { addBeats, createFloaters, setPlaying } from './storyShared';

const TOTAL_FILES = 1284;

/**
 * Pinned, scrubbed story (timeline units 0 to 10):
 *   0.2 to 2.6   files arrive, depth-sorted; the counter climbs
 *   0.2 to 8.6   continuous parallax drift by depth
 *   6.3 to 8.5   "Windows is reset": files wink out top to bottom; the counter falls to zero
 */
export const setupProblem: SectionSetup = (root, mm) => {
  mm.add(MOTION_OK, () => {
    const q = gsap.utils.selector(root);
    const files = q('[data-file]') as HTMLElement[];
    const floats = q('[data-float]') as HTMLElement[];
    const beats = q('[data-beat]') as HTMLElement[];
    const counterEl = q('[data-count]')[0] as HTMLElement | undefined;

    const state = { n: 0 };
    const render = (): void => {
      if (counterEl) counterEl.textContent = `${Math.round(state.n).toLocaleString('en-US')} files`;
    };
    render();

    const floaters = createFloaters(floats);

    const tl = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: {
        trigger: root,
        start: 'top top',
        end: '+=350%',
        pin: true,
        scrub: 0.6,
        anticipatePin: 1,
        onToggle: (self) => setPlaying(floaters, self.isActive),
      },
    });

    files.forEach((el, i) => {
      const depth = Number(el.dataset.depth ?? 1);
      const y = Number(el.dataset.y ?? 50);
      const alpha = Math.min(0.95, 0.35 + depth * 0.4);
      tl.fromTo(el, { autoAlpha: 0, scale: 0.6 }, { autoAlpha: alpha, scale: 1, duration: 0.8, ease: 'power2.out' }, 0.2 + (i / files.length) * 2.4)
        .fromTo(el, { y: 0 }, { y: -depth * 200, duration: 8.4 }, 0.2)
        .to(el, { autoAlpha: 0, scale: 0.7, duration: 0.5, ease: 'power2.in' }, 6.3 + (y / 100) * 1.9);
    });

    tl.fromTo(state, { n: 0 }, { n: TOTAL_FILES, duration: 2.6, ease: 'power1.out', onUpdate: render }, 0.2)
      .fromTo(state, { n: TOTAL_FILES }, { n: 0, duration: 2.4, ease: 'power2.in', onUpdate: render, immediateRender: false }, 6.3);

    addBeats(tl, beats, [0.1, 3.2, 5.6, 8.4]);
    tl.set({}, {}, 10);

    return () => floaters.forEach((t) => t.kill());
  });
};
