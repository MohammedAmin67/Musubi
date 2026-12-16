import { gsap } from '@/lib/gsap';

/** Gently bob each element forever. Returned tweens are paused/resumed by the caller when off-screen. */
export function createFloaters(els: readonly HTMLElement[], amplitude = 1): gsap.core.Tween[] {
  return els.map((el) =>
    gsap.to(el, {
      x: gsap.utils.random(-8, 8) * amplitude,
      y: gsap.utils.random(-14, 14) * amplitude,
      duration: gsap.utils.random(2.6, 4.6),
      ease: 'sine.inOut',
      yoyo: true,
      repeat: -1,
    }),
  );
}

export const setPlaying = (tweens: readonly gsap.core.Tween[], active: boolean): void => {
  tweens.forEach((t) => (active ? t.resume() : t.pause()));
};

/** Show each beat (a caption) in turn; all but the last fade out before the next arrives. */
export function addBeats(tl: gsap.core.Timeline, beats: readonly HTMLElement[], starts: readonly number[], hold = 2.3): void {
  beats.forEach((beat, i) => {
    const start = starts[i] ?? 0;
    tl.fromTo(beat, { autoAlpha: 0, y: 28 }, { autoAlpha: 1, y: 0, duration: 0.7, ease: 'power2.out' }, start);
    if (i < beats.length - 1) tl.to(beat, { autoAlpha: 0, y: -28, duration: 0.6, ease: 'power2.in' }, start + hold);
  });
}
