import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);
// Mobile URL-bar show/hide must not trigger a full re-measure mid-scroll.
ScrollTrigger.config({ ignoreMobileResize: true });

export { gsap, ScrollTrigger };
export const MOTION_OK = '(prefers-reduced-motion: no-preference)';
