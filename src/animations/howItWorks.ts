import { gsap, MOTION_OK, ScrollTrigger } from '@/lib/gsap';
import type { SectionSetup } from '@/hooks/useGsapScope';
import { addBeats } from './storyShared';

const STARTS = [0.2, 2.2, 4.2, 6.2, 8.2] as const;

/**
 * Pinned, scrubbed five-step story (timeline units 0 to 10, two units per step):
 *   1  location text changes to Musubi Downloads; the folder wakes up
 *   2  a file downloads, then flies into the folder
 *   3  a detection ring pulses and "Download complete" appears
 *   4  the link draws and a copy travels folder to cloud
 *   5  the cloud shows the file; the folder still shows it too (two copies)
 * Positions are measured at refresh, so the same timeline serves desktop and mobile.
 */
export const setupHowItWorks: SectionSetup = (root, mm) => {
  mm.add(MOTION_OK, () => {
    const q = gsap.utils.selector(root);
    const one = <T extends Element>(sel: string): T | undefined => root.querySelector<T>(sel) ?? undefined;
    const beats = q('[data-beat]') as HTMLElement[];
    const rails = q('[data-rail-fill]') as HTMLElement[];

    const panel = one<HTMLElement>('[data-hiw-panel]');
    const folder = one<HTMLElement>('[data-folder]');
    const cloud = one<HTMLElement>('[data-cloud]');
    const link = root.querySelector<SVGPathElement>('[data-link]');
    const file = one<HTMLElement>('[data-hiw-file]');
    const copy = one<HTMLElement>('[data-hiw-copy]');
    if (!panel || !folder || !cloud || !link || !file || !copy) return;

    const drawLink = (): void => {
      link.setAttribute('d', `M ${folder.offsetLeft} ${folder.offsetTop} L ${cloud.offsetLeft} ${cloud.offsetTop}`);
    };
    drawLink();
    ScrollTrigger.addEventListener('refreshInit', drawLink);

    const tl = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: {
        trigger: root,
        start: 'top top',
        end: '+=400%',
        pin: true,
        scrub: 0.6,
        anticipatePin: 1,
        invalidateOnRefresh: true,
      },
    });

    // Progress rail
    rails.forEach((r, i) => tl.fromTo(r, { scaleX: 0 }, { scaleX: 1, duration: 1.8 }, STARTS[i] ?? 0));

    // Step 1: location changes
    tl.fromTo(panel, { autoAlpha: 0, y: 24 }, { autoAlpha: 1, y: 0, duration: 0.8, ease: 'power2.out' }, 0.1)
      .fromTo(folder, { autoAlpha: 0.35 }, { autoAlpha: 1, duration: 0.6 }, 1.0)
      .to('[data-loc-old]', { autoAlpha: 0, duration: 0.3 }, 1.0)
      .fromTo('[data-loc-new]', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.4 }, 1.1);

    // Step 2: a normal download, then the file lands in the folder
    const startX = (): number => panel.offsetLeft + panel.offsetWidth / 2;
    const startY = (): number => panel.offsetTop + panel.offsetHeight - 20;
    tl.fromTo('[data-dl-row]', { autoAlpha: 0, y: 8 }, { autoAlpha: 1, y: 0, duration: 0.4, ease: 'power2.out' }, 2.3)
      .fromTo('[data-dl-bar]', { scaleX: 0 }, { scaleX: 1, duration: 1.0 }, 2.6)
      .fromTo(file, { x: startX, y: startY, autoAlpha: 0, scale: 0.9 }, { x: () => folder.offsetLeft, y: () => folder.offsetTop - 12, autoAlpha: 1, scale: 0.8, duration: 0.8, ease: 'power2.inOut' }, 3.4)
      .to(file, { autoAlpha: 0, duration: 0.2 }, 4.25)
      .fromTo('[data-folder-file]', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.4 }, 4.3);

    // Step 3: detection
    tl.fromTo('[data-detect-ring]', { scale: 0.5, autoAlpha: 0.9 }, { scale: 2.4, autoAlpha: 0, duration: 1.1, ease: 'power2.out' }, 4.3)
      .fromTo('[data-detect-badge]', { autoAlpha: 0, y: 6 }, { autoAlpha: 1, y: 0, duration: 0.4, ease: 'power2.out' }, 4.5)
      .to('[data-detect-badge]', { autoAlpha: 0, duration: 0.3 }, 5.9);

    // Step 4: upload
    tl.fromTo(link, { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.6, ease: 'power1.inOut' }, 6.2)
      .fromTo(cloud, { autoAlpha: 0.35 }, { autoAlpha: 1, duration: 0.5 }, 6.2)
      .fromTo(copy, { x: () => folder.offsetLeft, y: () => folder.offsetTop - 12, autoAlpha: 0, scale: 0.8 }, { x: () => cloud.offsetLeft, y: () => cloud.offsetTop - 12, autoAlpha: 1, duration: 1.1, ease: 'power1.inOut' }, 6.5)
      .to(copy, { autoAlpha: 0, duration: 0.2 }, 7.5)
      .fromTo('[data-cloud-glow]', { autoAlpha: 0, scale: 0.6 }, { autoAlpha: 1, scale: 1, duration: 1.2, ease: 'power2.out' }, 7.3);

    // Step 5: both copies exist
    tl.fromTo('[data-cloud-file]', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.4 }, 8.3)
      .fromTo(cloud, { scale: 1 }, { scale: 1.07, duration: 0.3, yoyo: true, repeat: 1, ease: 'sine.inOut' }, 8.3);

    addBeats(tl, beats, STARTS, 1.7);
    tl.set({}, {}, 10);

    return () => ScrollTrigger.removeEventListener('refreshInit', drawLink);
  });
};
