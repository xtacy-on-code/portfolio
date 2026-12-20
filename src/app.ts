import Lenis from 'lenis'
import 'lenis/dist/lenis.css'
import type { Engine } from './engine/engine'
import { hasWebGL2, initialTier } from './engine/quality'
import { measureKeyframes, ZoomMap } from './scroll/zoom-map'
import { setupCaseStudies } from './ui/case-study'
import { setupCopyEmail } from './ui/copy-email'
import { setupDeskHub } from './ui/desk-hub'
import { setupReadout } from './ui/readout'
import { setupReveals } from './ui/reveal'
import { setupRuler } from './ui/ruler'
import { PointerTracker } from './ui/pointer'
import { setupSound } from './ui/sound-toggle'
import { smoothstep } from './engine/types'

/**
 * Wires the page together. One requestAnimationFrame loop drives everything in order:
 * smooth scroll -> zoom level -> WebGL frame -> ruler and readout -> sound.
 */
export async function boot() {
  const params = new URLSearchParams(location.search)
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches || params.has('still')
  const forcedZ = params.has('z') ? Number(params.get('z')) : null

  // Smooth scroll (off for reduced motion: native scrolling is kinder there).
  const lenis = reducedMotion
    ? null
    : new Lenis({ autoRaf: false, lerp: 0.09, smoothWheel: true, syncTouch: false, anchors: { duration: 1.6 } })

  let map = new ZoomMap(measureKeyframes(document, window.innerHeight))
  const remeasure = () => {
    map = new ZoomMap(measureKeyframes(document, window.innerHeight, scrollY()))
    ruler.setMap(map)
  }
  const scrollY = () => (lenis ? lenis.scroll : window.scrollY)
  const scrollTo = (y: number, opts: { immediate?: boolean; duration?: number } = {}) => {
    if (lenis) lenis.scrollTo(y, { immediate: opts.immediate, duration: opts.duration, force: true })
    else window.scrollTo({ top: y, behavior: opts.immediate || reducedMotion ? 'instant' : 'smooth' })
  }

  const ruler = setupRuler({ map, scrollTo, getScroll: scrollY, reducedMotion })
  const readout = setupReadout()
  const sound = setupSound()
  ruler.onSnap = () => sound.tick(1)
  setupCaseStudies({ lenis })
  setupReveals({ reducedMotion })
  setupDeskHub(() => engine?.desk ?? null)
  setupCopyEmail()
  // Hovering a project tile lights up its points.
  document.querySelectorAll<HTMLElement>('[data-tile-art]').forEach((el) => {
    const i = Number(el.dataset.tileArt)
    el.addEventListener('pointerenter', () => engine?.screen.setHoveredTile(i))
    el.addEventListener('pointerleave', () => engine?.screen.setHoveredTile(-1))
    el.addEventListener('focus', () => engine?.screen.setHoveredTile(i))
    el.addEventListener('blur', () => engine?.screen.setHoveredTile(-1))
  })

  document.querySelector<HTMLButtonElement>('[data-back-to-orbit]')?.addEventListener('click', () => {
    scrollTo(0, { duration: 2.2 })
  })

  // For screenshots and debugging: jump straight to a zoom level.
  ;(window as unknown as { __orbit: object }).__orbit = {
    scrollToZ: (z: number) => scrollTo(map.yAt(z), { immediate: true }),
  }

  const caption = document.querySelector<HTMLElement>('[data-dive-caption]')
  const pointer = new PointerTracker()

  // WebGL is decoration: without it the page still reads in full.
  let engine: Engine | null = null
  const canvas = document.querySelector<HTMLCanvasElement>('[data-stage]')!
  if (hasWebGL2() && !params.has('nogl')) {
    // three.js is the heaviest part of the page, so it loads after the text is up.
    import('./engine/engine')
      .then(({ Engine }) => {
        engine = new Engine(canvas, { tier: initialTier(), reducedMotion })
        ;(window as unknown as { __engine: Engine }).__engine = engine
        return engine.start()
      })
      .catch((err) => {
        console.warn('[orbit] WebGL scene unavailable', err)
        document.documentElement.classList.add('no-webgl')
      })
  } else {
    document.documentElement.classList.add('no-webgl')
  }

  let resizeQueued = false
  const onResize = () => {
    if (resizeQueued) return
    resizeQueued = true
    requestAnimationFrame(() => {
      resizeQueued = false
      engine?.resize()
      remeasure()
    })
  }
  window.addEventListener('resize', onResize)
  new ResizeObserver(onResize).observe(document.querySelector('main')!)
  document.fonts?.ready.then(onResize)

  let last = performance.now() / 1000
  let stillZ = map.zAt(scrollY())
  const tick = (ms: number) => {
    requestAnimationFrame(tick)
    const now = ms / 1000
    const dt = Math.min(0.1, now - last)
    last = now
    lenis?.raf(now * 1000)

    const y = scrollY()
    let z = forcedZ ?? map.zAt(y)
    if (reducedMotion && forcedZ === null) {
      // No continuous zoom: hold the nearest stop's still and crossfade between stills.
      const target = ruler.nearestStopZ(z)
      stillZ += (target - stillZ) * (1 - Math.exp(-dt * 10))
      z = Math.abs(target - stillZ) < 0.002 ? target : stillZ
    }

    pointer.update(dt)
    engine?.frame({ z, time: now, dt, scrollY: y, pointer: pointer.state })
    ruler.update(z, engine?.lastFrame?.zVel ?? 0)
    readout.update(z)
    sound.update(z, engine?.lastFrame?.zVel ?? 0)

    if (caption) caption.style.opacity = String(smoothstep(5.6, 5.0, z) * (1 - smoothstep(3.0, 2.2, z)))
  }
  requestAnimationFrame(tick)

  // Deep links like #work-aureline open a case study once everything is wired.
  window.dispatchEvent(new HashChangeEvent('hashchange'))
}
