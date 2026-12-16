import { useLayoutEffect, useRef, type RefObject } from 'react';
import { gsap } from '@/lib/gsap';

export type SectionSetup = (root: HTMLElement, mm: gsap.MatchMedia) => void;

/**
 * Runs a section's animation setup inside a scoped gsap.matchMedia().
 * Everything created inside (tweens, ScrollTriggers, pins) is reverted on unmount,
 * and every `mm.add` branch re-runs automatically when its media query changes.
 */
export function useGsapScope<T extends HTMLElement>(setup: SectionSetup): RefObject<T> {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const mm = gsap.matchMedia(root);
    setup(root, mm);
    return () => mm.revert();
    // `setup` is a module-level function; the scope is created once per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return ref;
}
