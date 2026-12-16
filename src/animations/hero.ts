import { gsap, MOTION_OK } from "@/lib/gsap";
import { heroScroll } from "@/state/scrollState";
import type { SectionSetup } from "@/hooks/useGsapScope";

/**
 * Hero choreography.
 *  1. Intro (time-based): the knot mark draws itself, dissolves, the scene fades in, the headline rises.
 *  2. Scroll (pinned, scrubbed): copy lifts away while the 3D knot comes undone via heroScroll.progress.
 */
export const setupHero: SectionSetup = (root, mm) => {
  const q = gsap.utils.selector(root);

  mm.add(MOTION_OK, () => {
    const intro = gsap.timeline({ defaults: { ease: "power3.out" } });
    intro
      .fromTo(
        q("[data-intro] [data-mark-stroke]"),
        { strokeDashoffset: 1 },
        { strokeDashoffset: 0, duration: 1.9, ease: "power2.inOut" },
      )
      .fromTo(
        q("[data-mark-kanji]"),
        { autoAlpha: 0, y: 10 },
        { autoAlpha: 1, y: 0, duration: 0.9 },
        "-=0.9",
      )
      .to(
        q("[data-intro]"),
        { autoAlpha: 0, scale: 0.9, duration: 0.9, ease: "power2.in" },
        "+=0.35",
      )
      .fromTo(
        q("[data-hero-canvas]"),
        { autoAlpha: 0 },
        { autoAlpha: 1, duration: 1.8, ease: "power1.out" },
        "-=0.5",
      )
      .fromTo(
        q("[data-char]"),
        { yPercent: 110, autoAlpha: 0 },
        {
          yPercent: 0,
          autoAlpha: 1,
          duration: 1.25,
          stagger: 0.02,
          ease: "expo.out",
        },
        "-=1.3",
      )
      .fromTo(
        q("[data-hero-fade]"),
        { autoAlpha: 0, y: 18 },
        { autoAlpha: 1, y: 0, duration: 1, stagger: 0.14 },
        "-=0.9",
      );

    const scroll = gsap.timeline({
      defaults: { ease: "none" },
      scrollTrigger: {
        trigger: root,
        start: "top top",
        end: "+=90%",
        pin: true,
        scrub: true,
        anticipatePin: 1,
        onUpdate: (self) => {
          heroScroll.progress = self.progress;
        },
      },
    });
    scroll
      .to(
        q("[data-hero-copy]"),
        { yPercent: -10, autoAlpha: 0, duration: 0.55 },
        0,
      )
      .to(q("[data-scroll-hint]"), { autoAlpha: 0, duration: 0.12 }, 0)
      .to(q("[data-hero-canvas]"), { scale: 1.22, duration: 1 }, 0);

    return () => {
      heroScroll.progress = 0;
    };
  });
};
