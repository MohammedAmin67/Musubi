import { gsap, MOTION_OK } from '@/lib/gsap';
import type { SectionSetup } from '@/hooks/useGsapScope';

/**
 * Per row: the headline lifts out of its mask once, the copy fades in, and the visual is
 * scrubbed with scroll (lines grow, ticks and states appear, toggles slide).
 * Elements only need the data-v-* hooks documented in FeatureVisuals.tsx.
 */
export const setupFeatures: SectionSetup = (root, mm) => {
  mm.add(MOTION_OK, () => {
    const rows = gsap.utils.toArray<HTMLElement>('[data-feature]', root);

    rows.forEach((row) => {
      const q = gsap.utils.selector(row);

      gsap.timeline({ scrollTrigger: { trigger: row, start: 'top 75%', once: true } })
        .fromTo(q('[data-char]'), { yPercent: 110, autoAlpha: 0 }, { yPercent: 0, autoAlpha: 1, duration: 1.1, stagger: 0.02, ease: 'expo.out' })
        .fromTo(q('[data-fade]'), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.9, ease: 'power1.out' }, '-=0.7');

      const vis = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: { trigger: row, start: 'top 70%', end: 'center 45%', scrub: 0.5 },
      });
      vis.fromTo(q('[data-v-scale]'), { scaleX: 0 }, { scaleX: 1, duration: 1, stagger: 0.25 }, 0)
        .fromTo(q('[data-v-in]'), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.5, stagger: 0.25 }, 0.3)
        .fromTo(q('[data-v-thumb]'), { x: 0 }, { x: 24, duration: 0.6, ease: 'power2.inOut' }, 0.5);
    });
  });
};
