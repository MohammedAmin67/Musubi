# Musubi 結び: website

Cinematic, scroll-driven site for the Musubi Windows app. React + TypeScript + Vite + Tailwind + GSAP/ScrollTrigger + Three.js (R3F) + Lenis.

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # strict typecheck + production build
```

Copy `.env.example` to `.env` to configure the download URL, version and release notes. Leave them empty and the site shows "Coming soon" with no download link.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the design direction and animation plan.
