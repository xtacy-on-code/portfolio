# 6. Laptop screen to project tiles

**What it does.** The laptop shows a tiny version of the work page. As you zoom in, its
picture fills the window, then its points pour out and settle into the four project
tiles, which they then follow as the page scrolls.

**The idea.** Every point has two homes:
- `aUV`: where it sits on the laptop screen (0..1).
- `aTile`: where it sits inside one of the tiles in the page, plus the tile index.

The laptop screen is a flat rectangle seen in perspective, so a 3x3 *homography* maps
screen coordinates to the window. It is computed each frame from the four projected
screen corners (Heckbert's square-to-quad, unit tested in `screen.test.ts`).

Each tile's points morph from the laptop to the tile as that tile rises into the window
(measured with `getBoundingClientRect`). Every point leaves at its own moment (its random
seed), so the picture pours instead of sliding.

**Files.** `src/engine/scenes/screen.ts`, `src/engine/geometry/screen-sampler.ts`.

**Likely questions.**
- *Why not images in the tiles?* The illustrations are points, so they can be the same
  points that were on the laptop. Without WebGL the tiles show a plain dot pattern.
