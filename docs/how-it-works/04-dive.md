# 4. The dot and the iris

**What it does.** One light in central India grows as you dive and opens like an iris to
show the desk inside it.

**The idea.** The dot is drawn by one full-screen triangle whose fragment shader paints
a glow. Its radius follows physics: an 8 m wide light seen in a view `10^z` metres tall
is `8 / 10^z` of the screen. Tiny from orbit, it fills the screen a few decades later.

Once the radius passes a threshold it switches from a solid glow to a thin rim. The desk
scene draws only inside that circle (the iris mask from note 2), so the desk appears
inside the dot. When the rim passes the screen edges the mask turns off.

All scenes share one lens shift: the point the camera looks at lands at the same spot on
screen (right of centre on desktop, low on phones). That is what keeps the nested zoom
anchored as one scene hands over to the next.

**Files.** `src/engine/scenes/beacon.ts`, `src/engine/camera.ts`.
