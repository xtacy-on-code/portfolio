/**
 * Text fades up into place the first time it scrolls into view: opacity, a 14 px rise
 * and a little blur, 800 ms with a strong ease-out, 60 ms apart within a batch.
 * Reduced motion keeps only the fade. Nothing is hidden until this script runs.
 */
export function setupReveals({ reducedMotion }: { reducedMotion: boolean }) {
  const els = [...document.querySelectorAll<HTMLElement>('[data-reveal]')]
  if (!('IntersectionObserver' in window) || !els.length) return
  document.documentElement.classList.add('reveal-ready')

  const frames: Keyframe[] = reducedMotion
    ? [{ opacity: 0 }, { opacity: 1 }]
    : [
        { opacity: 0, transform: 'translateY(14px)', filter: 'blur(6px)' },
        { opacity: 1, transform: 'translateY(0)', filter: 'blur(0)' },
      ]

  const io = new IntersectionObserver(
    (entries) => {
      let i = 0
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        const el = entry.target as HTMLElement
        io.unobserve(el)
        const anim = el.animate(frames, {
          duration: reducedMotion ? 300 : 800,
          delay: reducedMotion ? 0 : i++ * 60,
          easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
          fill: 'both',
        })
        anim.finished.then(() => {
          el.style.opacity = '1'
          anim.cancel()
        }, () => {})
      }
    },
    { rootMargin: '0px 0px -8% 0px', threshold: 0.12 },
  )
  for (const el of els) io.observe(el)
}
