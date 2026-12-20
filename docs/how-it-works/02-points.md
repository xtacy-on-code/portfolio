# 2. One shader for every point

**What it does.** Draws everything on the canvas: Earth, desk, tiles, lattice, bits.

**The idea.** Every scene is a cloud of points, drawn by one GLSL shader with a few
positioning modes (`#define`): a normal 3D camera, a laptop-screen homography, a flat
lattice, and a 0/1 glyph grid. After positioning, all modes share the same effects:

- Additive blending, so overlapping points glow like a LiDAR scan.
- Cursor stir: points near the pointer are pushed outward, scaled by pointer speed.
- Iris mask: only points inside a circle are drawn (used when the dot opens).
- Scan-line reveal on first load.
- Points smaller than one pixel keep one pixel but fade by their area, so they don't
  shimmer.
- Two colours only, bone and accent, read from CSS variables. Changing `--color-accent`
  recolours the whole canvas.

Points are shuffled when built, so drawing only the first N is an even sample. That is
how lower quality tiers draw fewer points without rebuilding anything.

**Files.** `src/engine/points-material.ts`, `src/engine/geometry/point-buffer.ts`.

**Likely questions.**
- *Why points and not meshes?* One look for the whole site, cheap to draw, and the
  pixels-to-tiles morph is just moving points.
- *Why three.js and not raw WebGL?* It handles the renderer, buffers and cameras; the
  interesting part is the custom shader.
