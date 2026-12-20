# 8. The ruler

**What it does.** The scale bar on the right is both progress bar and menu. It shows
where you are (with the scale readout), and you can click a stop, drag it, or use arrow
keys.

**The idea.** Marks are spaced by log scale. Dragging maps the thumb's position to a z,
and the zoom map (note 1) turns that into a scroll position.

On release, it feels physical:
- The flick's velocity is projected forward with Apple's deceleration formula
  (`v / 1000 * d / (1 - d)`, `d = 0.998`) to find where it is heading.
- It snaps to the stop nearest that projected point, not the release point.
- A critically damped spring carries the page there, starting at the finger's speed.
- Past either end the thumb rubber-bands instead of stopping dead.

The stop labels are plain links, so it works without JavaScript too.

**Files.** `src/ui/ruler.ts`.
