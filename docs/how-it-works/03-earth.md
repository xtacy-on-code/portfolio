# 3. The Earth and India

**What it does.** The opening shot: Earth as dots, city lights glowing, India lit in the
accent colour.

**The idea.** A small Python script (`scripts/build_earth_data.py`) bakes two PNGs:
NASA's night-lights map in the red channel and a land mask (Natural Earth) in green. In
the browser a Web Worker samples points from them:

- Land: a Fibonacci lattice on the sphere (evenly spread points), kept where the mask
  says land.
- Lights: sampled by brightness (a CDF over the lights map), so bright cities get more
  points. Lights near India are tinted accent.
- A thin atmosphere shell that only shows at the rim.
- Extra detail for India and a made-up cluster around the dot. No real town is drawn.

The camera follows keyframes; its altitude is blended in log space so each decade of zoom
moves it by the same ratio.

**Files.** `src/engine/scenes/earth.ts`, `src/engine/geometry/earth-sampler.ts`,
`src/engine/workers/earth.worker.ts`.

**Likely questions.**
- *Why a worker?* Sampling about 250k candidates would block the page for a moment; the
  worker keeps scrolling smooth. If a sandbox refuses workers it falls back to the main
  thread.
