# Musubi website: architecture and animation plan

## Visual direction
Musubi (結び) means "to tie". The identity is one idea: a **knot**. The logo is a trefoil; the hero's 3D object is the same trefoil knot, made of ~15k luminous points that come undone as you scroll.

- **Palette**: sumi ink `#0A0C12`, washi `#EEEAE3`, one accent thread `#6ED6D6` (light theme: paper `#F1EEE7`, ink `#14161E`, accent `#0E747A`). All driven by CSS variables.
- **Type**: Shippori Mincho B1 (display, Japanese serif that carries 結び natively) and Hanken Grotesk (UI/body).
- **Motion**: one orchestrated intro, then scroll-scrubbed storytelling. No hover-card or fade-up-everywhere effects.
- **Boldness is spent in one place**: the knot. Everything else is quiet.

## Section structure
| # | Section | Technique | Status |
|---|---------|-----------|--------|
| 1 | Hero | Intro timeline, pinned + scrubbed exit, R3F knot | Built |
| 2 | Problem | Pinned scrub, depth parallax, file counter | Built |
| 3 | Solution | Pinned scrub, convergence, folder to Drive transfer | Built |
| 4 | How it works | Pinned five-step transfer sequence | Next |
| 5 | Product showcase | Pinned app mockup, feature panels swap on scroll | Next |
| 6 | Features | Editorial layouts, no card grid | Next |
| 7 | Security | Factual, claim-light copy | Next |
| 8 | Download | Reveal + scrubbed mark; config-driven, Coming Soon | Built |

## Code layout
```
src/
  animations/   One module per section: pure `(root, mm) => void` timelines
  components/   brand/ layout/ sections/ ui/
  config/       site.ts: download URL, version, nav (env-driven)
  data/         Demo file list shared by Problem and Solution
  hooks/        useGsapScope, useSmoothScroll (Lenis<->GSAP), useMediaQuery
  lib/          gsap.ts (plugin registration), lenis.ts (singleton accessor)
  state/        scrollState.ts: mutable values shared GSAP -> WebGL, outside React
  theme/        ThemeContext (dark default, persisted)
  three/        HeroKnot.tsx (lazy chunk)
```

## Animation architecture
- Every section calls `useGsapScope(setup)`, which creates a scoped `gsap.matchMedia(root)`. All tweens, ScrollTriggers and pins live inside it and are reverted on unmount (StrictMode-safe).
- Motion lives inside `mm.add('(prefers-reduced-motion: no-preference)')`. Initial hidden states in CSS exist **only** under that same media query, so reduced-motion users get plain readable content (Lenis is also disabled; the story sections collapse to stacked text).
- Lenis is driven by `gsap.ticker` and calls `ScrollTrigger.update` on scroll. Touch scrolling stays native; there is no scroll hijacking.
- Pinned sections mount in document order (required for correct trigger positions).
- The WebGL loop reads `heroScroll.progress` (a plain object), so scrolling causes zero React renders.

## Performance rules
- Three.js loads lazily (own chunk) after first paint; the canvas stops rendering when off-screen (IntersectionObserver); DPR capped at 1.75 (1.5 mobile); mobile uses 1/3 of the points; no antialiasing; no post-processing.
- Story sections are DOM + transforms/opacity only (no filters, no backdrop-blur on moving elements). Mobile shows 7 of 18 files.
- Idle "floating" tweens are paused whenever their section is not active.
- Folder/cloud positions are measured at refresh, so one timeline serves desktop and mobile layouts.

## Download rules
`VITE_DOWNLOAD_URL` must be a valid `https://` URL, otherwise it is treated as absent. When absent, the DOM contains **no** download href: a disabled button and "Coming soon". Same for version and release notes.

## Open items for the owner
- Confirm supported Windows versions (`site.compatibility`).
- Confirm exact product behaviour before writing How it works, Showcase and Security copy (OAuth scopes, credential storage mechanism, deletion-sync semantics).
