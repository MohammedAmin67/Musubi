import { gsap, MOTION_OK } from '@/lib/gsap';
import type { SectionSetup } from '@/hooks/useGsapScope';

export const setupDownload: SectionSetup = (root, mm) => {
  mm.add(MOTION_OK, () => {
    const q = gsap.utils.selector(root);

    gsap.timeline({ scrollTrigger: { trigger: root, start: 'top 60%', once: true } })
      .fromTo(q('[data-char]'), { yPercent: 110, autoAlpha: 0 }, { yPercent: 0, autoAlpha: 1, duration: 1.2, stagger: 0.025, ease: 'expo.out' })
      .fromTo(q('[data-dl-fade]'), { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: 0.9, stagger: 0.12, ease: 'power3.out' }, '-=0.7');

    // The mark behind the headline draws itself as the section arrives.
    gsap.fromTo(
      q('[data-download-mark]'),
      { strokeDashoffset: 1 },
      { strokeDashoffset: 0, ease: 'none', scrollTrigger: { trigger: root, start: 'top 85%', end: 'center center', scrub: true } },
    );
  });
};
