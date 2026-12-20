# Orbit to Opcode

Vedant Zala's portfolio. One continuous Powers of Ten zoom, drawn as glowing points: from
Earth orbit, into India at night, down into one light that opens onto a desk, into the
laptop screen where the projects live, and down to the bits.

- Design rules: [DESIGN.md](DESIGN.md)
- How each part works, in short notes: [docs/how-it-works](docs/how-it-works/README.md)

## Run it

```bash
npm install
npm run dev        # local dev server
npm run build      # static site in dist/ (relative paths, works on any static host)
npm test           # unit tests (zoom map, homography)
npm run typecheck
```

Debug flags: `?still` (reduced motion), `?nogl` (no WebGL), `?z=0` (freeze the zoom).

## Stack

Vite and TypeScript, no framework. three.js with one custom GLSL point shader. Lenis for
smooth scrolling. Tailwind v4 for tokens. Web Audio for sound. Content is typed data in
`src/content/site.ts`, rendered to static HTML at build time.

## Content

Edit `src/content/site.ts`. The site email and résumé link are `null` until they are set;
the contact block hides them while they are empty.
