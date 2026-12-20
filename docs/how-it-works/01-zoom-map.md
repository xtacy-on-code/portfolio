# 1. The zoom map: scroll to scale

**What it does.** Turns the scroll position into a zoom level, `z`, and back again.

**The idea.** `z` is the log of the view height in metres: 7 is Earth from orbit (10^7 m),
0 is a desk (1 m), -8 is bits. Working in log space means every power of ten gets the same
amount of scrolling, which is what makes a Powers of Ten zoom feel steady.

Every section in the HTML says which part of the zoom it covers, e.g.
`data-z="0.12 -0.12"` on the desk. When the section's top reaches the middle of the
window, z is the first number; when its bottom does, z is the second. Those pairs become
keyframes `(scrollY, z)`, and a monotone cubic curve joins them.

- *Monotone* means z only ever goes down as you scroll down. That is what lets the ruler
  turn a z back into a scroll position (bisection search on the curve).
- At each keyframe the slope is the gentler of its two neighbours. So a stop (slow) stays
  a straight line and its middle really is its middle; the fast travel between stops
  eases in and out of it.

**Files.** `src/scroll/zoom-map.ts`, tests in `zoom-map.test.ts`.

**Likely questions.**
- *Why not scroll-jack?* The page scrolls normally (Lenis only smooths it). Text is real
  HTML that you read while the zoom moves behind it, so search, links and screen readers
  all work.
- *What happens on resize?* The keyframes are measured again from the layout.
