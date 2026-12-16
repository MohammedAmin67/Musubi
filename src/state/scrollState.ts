/**
 * Mutable scroll values shared between GSAP (writer) and the WebGL render loop (reader).
 * Deliberately outside React state so scrolling never triggers a re-render.
 */
export const heroScroll = { progress: 0 };
