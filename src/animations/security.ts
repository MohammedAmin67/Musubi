import { gsap, MOTION_OK } from '@/lib/gsap';
import type { SectionSetup } from '@/hooks/useGsapScope';

export const setupSecurity: SectionSetup = (root, mm) => {
  mm.add(MOTION_OK, () => {
    const q = gsap.utils.selector(root);

    gsap.fromTo(q('[data-char]'), { yPercent: 110, autoAlpha: 0 }, { yPercent: 0, autoAlpha: 1, duration: 1.1, stagger: 0.02, ease: 'expo.out', scrollTrigger: { trigger: root, start: 'top 65%', once: true } });

    // Each rule draws, then its text arrives.
    gsap.utils.toArray<HTMLElement>('[data-fact]', root).forEach((fact) => {
      const f = gsap.utils.selector(fact);
      gsap.timeline({ scrollTrigger: { trigger: fact, start: 'top 82%', once: true } })
        .fromTo(f('[data-rule]'), { scaleX: 0 }, { scaleX: 1, duration: 0.9, ease: 'power2.out' })
        .fromTo(f('[data-fade]'), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.8 }, '-=0.5');
    });
  });
};
