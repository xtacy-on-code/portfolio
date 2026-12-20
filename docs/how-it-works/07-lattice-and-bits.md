# 7. The lattice and the bits

**What it does.** After the tiles, the zoom plunges through a lattice of dots (pixels
inside pixels) down to a grid of 0s and 1s that part around the cursor and gather into
the word "hello".

**The lattice.** Three copies of one dot grid, at spacings ten times apart. Over one
decade of zoom each copy grows ten times, so the copies swap roles and the picture repeats
every decade: an endless zoom from a few thousand points. Each copy fades by its spacing,
so the swap is invisible.

**The bits.** Each cell is a 3x5 block of dots that can show a 0 or a 1; cells flip now
and then (a hash of the cell and time). Some dots are given a target in a 5x7 pixel font
spelling "hello"; at the contact stop they leave the grid and fly there. Each text pixel
takes the nearest free dot, so dots only travel a short way.

The grid comes in from far away packed into a speck; its brightness is scaled by its size
so it doesn't flash.

**Files.** `src/engine/scenes/lattice.ts`, `src/engine/scenes/bits.ts`.
