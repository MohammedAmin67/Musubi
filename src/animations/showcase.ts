import { gsap, MOTION_OK } from '@/lib/gsap';
import type { SectionSetup } from '@/hooks/useGsapScope';
import { addBeats } from './storyShared';

const STARTS = [0.1, 2.9, 5.6, 8.0] as const;
const HOLD = 2.4;

/**
 * Pinned, scrubbed tour of the app window (timeline units 0 to 10):
 *   0 to 1.6   the window swings in from a tilt and settles flat; one light sweep crosses it
 *   1.6 to 10  a slow push-in
 *   per beat   the panel crossfades, the sidebar highlight follows, and that panel animates in
 */
export const setupShowcase: SectionSetup = (root, mm) => {
  mm.add(MOTION_OK, () => {
    const q = gsap.utils.selector(root);
    const win = root.querySelector<HTMLElement>('[data-window]');
    if (!win) return;
    const beats = q('[data-beat]') as HTMLElement[];
    const panels = q('[data-panel]') as HTMLElement[];
    const hls = q('[data-nav-hl]') as HTMLElement[];

    gsap.set(win, { transformOrigin: '50% 60%' });

    const tl = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: { trigger: root, start: 'top top', end: '+=350%', pin: true, scrub: 0.6, anticipatePin: 1 },
    });

    tl.fromTo(win, { rotateX: 16, rotateY: -14, scale: 0.88, y: 60, autoAlpha: 0 }, { rotateX: 0, rotateY: 0, scale: 1, y: 0, autoAlpha: 1, duration: 1.6, ease: 'power2.out' }, 0)
      .fromTo('[data-sweep]', { xPercent: -120, autoAlpha: 1 }, { xPercent: 520, duration: 1.4, ease: 'power1.inOut' }, 0.9)
      .to('[data-sweep]', { autoAlpha: 0, duration: 0.1 }, 2.3)
      .to(win, { scale: 1.03, duration: 8.4 }, 1.6);

    // Panels and sidebar highlight
    panels.forEach((panel, i) => {
      const at = i === 0 ? 1.0 : STARTS[i] ?? 0;
      if (i === 0) tl.fromTo(panel, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.5 }, at);
      else tl.fromTo(panel, { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.5, ease: 'power2.out' }, at);
      if (i < panels.length - 1) tl.to(panel, { autoAlpha: 0, duration: 0.4 }, (STARTS[i + 1] ?? 0) - 0.05);

      const hl = hls[i];
      if (hl) {
        if (i === 0) tl.fromTo(hl, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.4 }, 1.0);
        else tl.fromTo(hl, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.4 }, at);
        if (i < hls.length - 1) tl.to(hl, { autoAlpha: 0, duration: 0.4 }, STARTS[i + 1] ?? 0);
      }
    });

    // Inside each panel
    tl.fromTo('[data-ov-stat]', { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: 0.5, stagger: 0.12, ease: 'power2.out' }, 1.2)
      .fromTo('[data-store-fill]', { scaleX: 0 }, { scaleX: 1, duration: 1.4, ease: 'power2.out' }, 3.1)
      .fromTo('[data-store-row]', { scaleX: 0 }, { scaleX: 1, duration: 1.0, stagger: 0.2, ease: 'power2.out' }, 3.4)
      .fromTo('[data-act-bar]', { scaleX: 0 }, { scaleX: 1, duration: 0.8, stagger: 0.25, ease: 'power1.out' }, 5.8)
      .fromTo('[data-toggle-thumb]', { x: 0 }, { x: 24, duration: 0.5, ease: 'power2.inOut' }, 8.5)
      .fromTo('[data-toggle-on]', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.5 }, 8.5)
      .fromTo('[data-ex-row]', { autoAlpha: 0, x: -10 }, { autoAlpha: 1, x: 0, duration: 0.5, stagger: 0.15, ease: 'power2.out' }, 8.4);

    addBeats(tl, beats, STARTS, HOLD);
    tl.set({}, {}, 10);
  });
};
