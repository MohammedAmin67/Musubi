import { gsap, MOTION_OK, ScrollTrigger } from '@/lib/gsap';
import type { SectionSetup } from '@/hooks/useGsapScope';
import { addBeats, createFloaters, setPlaying } from './storyShared';

/**
 * Pinned, scrubbed story (timeline units 0 to 10):
 *   0.4 to 4.6   scattered files converge into the "Musubi Downloads" folder; its fill bar advances
 *   3.8 to 7.6   the link to Google Drive draws, particles travel folder to cloud along an arc
 *   6.0 to 7.8   the cloud receives them (glow, pulse) and its status flips to "Backed up"
 * Folder and cloud are measured at refresh time, so the same timeline serves both the
 * horizontal (desktop) and vertical (mobile) layouts.
 */
export const setupSolution: SectionSetup = (root, mm) => {
  mm.add(MOTION_OK, () => {
    const q = gsap.utils.selector(root);
    const files = q('[data-file]') as HTMLElement[];
    const floats = q('[data-float]') as HTMLElement[];
    const beats = q('[data-beat]') as HTMLElement[];
    const particles = q('[data-particle]') as HTMLElement[];
    const arcs = q('[data-arc]') as HTMLElement[];
    const folder = q('[data-folder]')[0] as HTMLElement | undefined;
    const cloud = q('[data-cloud]')[0] as HTMLElement | undefined;
    const link = root.querySelector<SVGPathElement>('[data-link]');

    // Anchors are zero-size wrappers positioned by left/top, so offsetLeft/Top is their centre.
    const centre = (el: HTMLElement) => ({ x: el.offsetLeft, y: el.offsetTop });

    if (!folder || !cloud || !link) return;

    const drawLink = (): void => {
      const f = centre(folder);
      const c = centre(cloud);
      const dx = c.x - f.x;
      const dy = c.y - f.y;
      const horizontal = Math.abs(dx) >= Math.abs(dy);
      const c1 = horizontal ? [f.x + dx * 0.35, f.y - 120] : [f.x + 120, f.y + dy * 0.35];
      const c2 = horizontal ? [c.x - dx * 0.35, c.y - 120] : [c.x + 120, c.y - dy * 0.35];
      link.setAttribute('d', `M ${f.x} ${f.y} C ${c1[0]} ${c1[1]}, ${c2[0]} ${c2[1]}, ${c.x} ${c.y}`);
    };
    drawLink();
    ScrollTrigger.addEventListener('refreshInit', drawLink);

    const floaters = createFloaters(floats, 0.8);
    const horizontal = (): boolean => {
      const f = centre(folder);
      const c = centre(cloud);
      return Math.abs(c.x - f.x) >= Math.abs(c.y - f.y);
    };

    const tl = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: {
        trigger: root,
        start: 'top top',
        end: '+=300%',
        pin: true,
        scrub: 0.6,
        anticipatePin: 1,
        invalidateOnRefresh: true,
        onToggle: (self) => setPlaying(floaters, self.isActive),
      },
    });

    // Closest files travel first.
    const order = [...files].sort(
      (a, b) =>
        Math.hypot(a.offsetLeft - folder.offsetLeft, a.offsetTop - folder.offsetTop) -
        Math.hypot(b.offsetLeft - folder.offsetLeft, b.offsetTop - folder.offsetTop),
    );
    order.forEach((el, i) => {
      const depth = Number(el.dataset.depth ?? 1);
      tl.fromTo(
        el,
        { x: 0, y: 0, scale: 1, autoAlpha: Math.min(0.9, 0.4 + depth * 0.35) },
        {
          x: () => folder.offsetLeft - el.offsetLeft,
          y: () => folder.offsetTop - el.offsetTop,
          scale: 0.2,
          autoAlpha: 0,
          duration: 2.2,
          ease: 'power2.in',
        },
        0.4 + (i / order.length) * 1.8,
      );
    });

    tl.fromTo('[data-folder-fill]', { scaleX: 0 }, { scaleX: 1, duration: 3.8 }, 0.8)
      .fromTo(folder, { scale: 1 }, { scale: 1.06, duration: 0.25, yoyo: true, repeat: 1, ease: 'sine.inOut' }, 4.6)
      .fromTo(link, { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 1.4, ease: 'power1.inOut' }, 3.8);

    particles.forEach((p, i) => {
      const start = 4.4 + i * 0.3;
      const flight = 1.6;
      const arc = arcs[i];
      tl.fromTo(p, { x: () => folder.offsetLeft, y: () => folder.offsetTop, autoAlpha: 0 }, { x: () => cloud.offsetLeft, y: () => cloud.offsetTop, autoAlpha: 1, duration: flight, ease: 'power1.inOut' }, start)
        .to(p, { autoAlpha: 0, duration: 0.25 }, start + flight - 0.25);
      if (arc) {
        const prop = horizontal() ? 'y' : 'x';
        tl.fromTo(arc, { [prop]: 0 }, { [prop]: horizontal() ? -70 : 70, duration: flight / 2, ease: 'sine.out' }, start)
          .to(arc, { [prop]: 0, duration: flight / 2, ease: 'sine.in' }, start + flight / 2);
      }
    });

    tl.fromTo('[data-cloud-glow]', { autoAlpha: 0, scale: 0.6 }, { autoAlpha: 1, scale: 1, duration: 1.8, ease: 'power2.out' }, 6.0)
      .fromTo(cloud, { scale: 1 }, { scale: 1.08, duration: 0.3, yoyo: true, repeat: 1, ease: 'sine.inOut' }, 7.0)
      .to('[data-status-waiting]', { autoAlpha: 0, duration: 0.3 }, 7.2)
      .fromTo('[data-status-done]', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.4 }, 7.4);

    addBeats(tl, beats, [0.1, 4.0, 7.6], 3.0);
    tl.set({}, {}, 10);

    return () => {
      ScrollTrigger.removeEventListener('refreshInit', drawLink);
      floaters.forEach((t) => t.kill());
    };
  });
};
