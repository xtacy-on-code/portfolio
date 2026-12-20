# 5. The desk

**What it does.** A desk drawn as a LiDAR-style scan: laptop, notebook, phone, coffee mug
and Blue the robot. The laptop, notebook and phone are clickable.

**The idea.** Everything is generated in code from simple shapes (`desk-sampler.ts`):
surfaces are sampled along scan rows with a little jitter, edges densely and brighter.
The desk top has wood grain in the alpha and a soft contact shadow under each object.

The camera arrives straight down (continuing the dive), tilts to a three-quarter view at
the desk stop, then swings round to face the laptop screen square on.

Clicking: the canvas is behind the page, so the page listens for the pointer, projects
each object's box to the screen and checks which one is under the cursor. A hit lights
the object in accent and shows a label; a click follows the matching link. The same three
links exist in the page ("On the desk"), which is what keyboards and screen readers use.

**Files.** `src/engine/scenes/desk.ts`, `src/engine/geometry/desk-sampler.ts`,
`src/ui/desk-hub.ts`.
