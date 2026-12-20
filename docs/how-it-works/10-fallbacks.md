# 10. Speed, accessibility and fallbacks

- **Text first.** All content is static HTML generated at build time from typed data in
  `src/content/site.ts`. three.js loads afterwards as a separate chunk.
- **Quality tiers.** The starting tier comes from the device (memory, CPU cores, touch or mouse) and
  is remembered. If frames average over 22 ms, the site steps down: fewer points (drawn
  from the shuffled buffers) and a lower pixel ratio.
- **Reduced motion.** With `prefers-reduced-motion`, smooth scrolling is off and the
  canvas holds a still of the nearest stop, cross-fading between stops instead of zooming.
  Cursor stir and twinkle are off.
- **No WebGL.** The page reads in full; tiles show a quiet dot pattern.
- **Keyboard and screen readers.** Every canvas interaction has a real link: the ruler
  stops, "On the desk" links, case study buttons. Case studies open in a native
  `<dialog>`, so focus is trapped and Esc closes it; each has its own `#work-...` link.
- **Phones.** One column, the zoom anchored low, a soft halo behind text that runs over
  the scene.

Test it: add `?still` to force reduced motion, `?nogl` to force the fallback, or
`?z=0` to freeze the zoom at a level.
